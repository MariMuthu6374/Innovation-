import { chromium } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import * as fs from 'fs';

/**
 * Renders HTML → PDF using headless Chromium.
 * Includes Chunking & Merging for large reports.
 */
export async function htmlToPdf(html: string, outPath: string): Promise<void> {
    if (html.length > 5_000_000) {
        console.warn(`  ⚠️  Skipping PDF generation: The report is excessively massive (${(html.length / 1024 / 1024).toFixed(2)} MB).`);
        console.warn(`      The HTML report is safely saved in the artifacts folder. Please view that instead.`);
        return;
    }

    const attempt = async () => {
        const browser = await chromium.launch({
            args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
        });
        try {
            const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
            page.setDefaultTimeout(300_000);

            await page.setContent(html, { waitUntil: 'load' });

            await page.evaluate(() => {
                if ((window as any).tablePaginationInstances) {
                    setTimeout(() => window.dispatchEvent(new Event("resize")), 500);
                    (window as any).tablePaginationInstances.forEach((inst: any) => {
                        if (inst.setPageSize) inst.setPageSize(999999);
                        else if (inst.showAll) inst.showAll();
                    });
                }
            }).catch(() => { });
            await page.waitForTimeout(3000);

            await page.emulateMedia({ media: 'print' });

            const totalRows = await page.evaluate(() => document.querySelectorAll('tbody tr, .row, .grid-row').length).catch(() => 0);

            if (totalRows > 2000) {
                console.warn(`  ⚠️  Skipping PDF generation: The report is excessively massive (${totalRows} rows).`);
                console.warn(`      The HTML report is safely saved in the artifacts folder. Please view that instead.`);
                return;
            }

            if (totalRows <= 2000) {
                await page.pdf({
                    path: outPath,
                    format: 'A4',
                    landscape: true,
                    printBackground: true,
                    margin: { top: '14mm', bottom: '14mm', left: '10mm', right: '10mm' },
                });
                return;
            }

            console.log(`  ℹ️  Medium report detected (${totalRows} rows). Chunking PDF to prevent Chromium OOM...`);
            const CHUNK_SIZE = 1500;
            const pdfChunks: Buffer[] = [];
            const chunksCount = Math.max(1, Math.ceil(totalRows / CHUNK_SIZE));

            for (let chunkIdx = 0; chunkIdx < chunksCount; chunkIdx++) {
                const start = chunkIdx * CHUNK_SIZE;
                const end = start + CHUNK_SIZE;

                await page.evaluate(({ start, end }) => {
                    const allRows = document.querySelectorAll('tbody tr, .row, .grid-row');
                    allRows.forEach((r, idx) => {
                        (r as HTMLElement).style.display = (idx >= start && idx < end) ? '' : 'none';
                    });
                }, { start, end });

                await page.waitForTimeout(500);

                const chunkBuffer = await page.pdf({
                    format: 'A4',
                    landscape: true,
                    printBackground: true,
                    margin: { top: '14mm', bottom: '14mm', left: '10mm', right: '10mm' },
                });

                pdfChunks.push(chunkBuffer);
            }

            console.log(`  ℹ️  Merging ${pdfChunks.length} chunks into final PDF...`);
            const mergedPdf = await PDFDocument.create();
            for (const chunkBytes of pdfChunks) {
                const pdf = await PDFDocument.load(chunkBytes);
                const copiedPages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
                copiedPages.forEach((p) => mergedPdf.addPage(p));
            }

            const finalPdfBytes = await mergedPdf.save();
            fs.writeFileSync(outPath, finalPdfBytes);
            console.log(`  ✅  Successfully merged PDF!`);

        } finally {
            await browser.close();
        }
    };

    try {
        await attempt();
    } catch (firstErr) {
        console.warn('  ⚠️  PDF render failed on first attempt, retrying once…', (firstErr as Error).message);
        try {
            await attempt();
        } catch (secondErr) {
            console.error('  ❌  PDF render permanently failed:', (secondErr as Error).message);
        }
    }
}

