import { FullConfig } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

async function globalTeardown(config: FullConfig) {
  console.log('\n📦 [Global Teardown] Packaging reports into structured folders...');

  const srcReportsDir = path.resolve(__dirname, '../src/reports');
  const failuresDir = path.join(srcReportsDir, 'failures');
  const publishBaseDir = path.join(srcReportsDir, 'Publish');

  let screenName = 'AutomationReport';
  let latestHtmlFile: string | null = null;
  let latestHtmlMtime = 0;

  if (fs.existsSync(failuresDir)) {
    const files = fs.readdirSync(failuresDir);
    for (const file of files) {
      if (!file.endsWith('.html')) continue;
      const fullPath = path.join(failuresDir, file);
      const stat = fs.statSync(fullPath);
      if (stat.mtimeMs > latestHtmlMtime) {
        latestHtmlMtime = stat.mtimeMs;
        latestHtmlFile = file;
      }
    }
    if (latestHtmlFile) {
      screenName = latestHtmlFile.replace('.html', '');
    }
  }

  const publishDir = path.join(publishBaseDir, screenName);

  if (fs.existsSync(publishBaseDir)) {
    fs.rmSync(publishBaseDir, { recursive: true, force: true });
  }
  fs.mkdirSync(publishDir, { recursive: true });

  if (latestHtmlFile) {
    fs.copyFileSync(path.join(failuresDir, latestHtmlFile), path.join(publishDir, 'index.html'));
    console.log(`✅ Copied HTML report → Publish/${screenName}/index.html`);
  }

  // Generate Allure Report locally if allure-results exist
  try {
    if (fs.existsSync('allure-results') && fs.readdirSync('allure-results').length > 0) {
      console.log('📊 Generating Allure Report...');
      const { execSync } = require('child_process');
      const allureOut = path.join(publishDir, 'allure-report');
      execSync(`npx allure generate allure-results --clean -o "${allureOut}"`, { stdio: 'inherit' });
      console.log(`✅ Allure report generated → Publish/${screenName}/allure-report/`);
    } else {
      console.log('ℹ️ Skipping Allure report generation (no allure-results found).');
    }
  } catch (e) {
    console.error('⚠️ Failed to generate Allure report locally:', (e as Error).message);
  }

  console.log('✅ [Global Teardown] Teardown completed.\n');
}

export default globalTeardown;

