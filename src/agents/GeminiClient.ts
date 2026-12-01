import { GoogleGenAI } from '@google/genai';
import { AgentRole, LlmCallMetric } from '../types/agent.types';
import { logInfo, logFail } from '../utils/testLogger';

export interface GeminiGenerateOptions {
  agentName: string;
  role: AgentRole;
  systemInstruction?: string;
  prompt: string;
  temperature?: number;
  timeoutMs?: number;
}

const TRANSIENT_ERROR_PATTERN = /\b(429|503|504)\b|UNAVAILABLE|RESOURCE_EXHAUSTED|DEADLINE_EXCEEDED|high demand|overloaded|timed out/i;

/**
 * Reusable Gemini LLM client wrapping `@google/genai`.
 * Reads `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODELS`, and `GEMINI_MIN_GAP_MS` from `.env`.
 * Handles free-tier demand spikes via request pacing, transient retry with backoff, and model fallback.
 */
export class GeminiClient {
  private readonly ai: GoogleGenAI;
  private readonly modelChain: string[];
  private readonly minGapMs: number;
  private readonly maxTransientRetriesPerModel: number;
  private readonly metrics: LlmCallMetric[] = [];
  private lastCallCompletedAt = 0;

  constructor(options?: {
    apiKey?: string;
    primaryModel?: string;
    fallbackModels?: string[];
    timeoutMs?: number;
    minGapMs?: number;
    maxTransientRetriesPerModel?: number;
  }) {
    const apiKey = options?.apiKey || process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is missing in environment (.env). Add GEMINI_API_KEY before running agents.');
    }

    const primary = (options?.primaryModel || process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
    const envFallbacks = (process.env.GEMINI_FALLBACK_MODELS || 'gemini-3.1-flash-lite,gemini-3.8-flash')
      .split(',')
      .map(m => m.trim())
      .filter(Boolean);

    const rawChain = [primary, ...(options?.fallbackModels || envFallbacks)];
    // Deduplicate while preserving order
    this.modelChain = Array.from(new Set(rawChain));
    this.minGapMs = options?.minGapMs ?? Number(process.env.GEMINI_MIN_GAP_MS ?? '1500');
    this.maxTransientRetriesPerModel = options?.maxTransientRetriesPerModel ?? 2;

    this.ai = new GoogleGenAI({
      apiKey,
      httpOptions: { timeout: options?.timeoutMs ?? 30_000 },
    });
  }

  private async sleep(ms: number): Promise<void> {
    await new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Generates text from Gemini, applying pacing, transient backoff retries, and fallback across `modelChain`.
   */
  async generateText(options: GeminiGenerateOptions): Promise<{ text: string; metric: LlmCallMetric }> {
    const errors: string[] = [];

    // Pace consecutive LLM calls to avoid bursting free-tier RPM/TPM limits
    if (this.lastCallCompletedAt > 0 && this.minGapMs > 0) {
      const elapsed = Date.now() - this.lastCallCompletedAt;
      if (elapsed < this.minGapMs) {
        await this.sleep(this.minGapMs - elapsed);
      }
    }

    for (const model of this.modelChain) {
      for (let attempt = 1; attempt <= this.maxTransientRetriesPerModel; attempt++) {
        const start = Date.now();
        try {
          logInfo(`[${options.agentName}] Calling model "${model}" (attempt ${attempt}/${this.maxTransientRetriesPerModel})...`);
          const response = await this.ai.models.generateContent({
            model,
            contents: options.prompt,
            config: {
              ...(options.systemInstruction ? { systemInstruction: options.systemInstruction } : {}),
              ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
            },
          });

          const text = (response.text || '').trim();
          if (!text) {
            throw new Error(`Empty response received from model "${model}"`);
          }

          this.lastCallCompletedAt = Date.now();
          const metric: LlmCallMetric = {
            agentName: options.agentName,
            role: options.role,
            modelUsed: model,
            durationMs: this.lastCallCompletedAt - start,
            promptChars: options.prompt.length + (options.systemInstruction?.length || 0),
            responseChars: text.length,
            timestamp: new Date().toISOString(),
          };
          this.metrics.push(metric);
          return { text, metric };
        } catch (err) {
          this.lastCallCompletedAt = Date.now();
          const message = err instanceof Error ? err.message : String(err);
          errors.push(`${model}#${attempt}: ${message.slice(0, 200)}`);
          logFail(`[${options.agentName}] Model "${model}" attempt ${attempt} failed (${Date.now() - start}ms): ${message.slice(0, 160)}`);

          const isTransient = TRANSIENT_ERROR_PATTERN.test(message);
          if (!isTransient || attempt === this.maxTransientRetriesPerModel) {
            break;
          }

          const backoffMs = 1500 * attempt + Math.floor(Math.random() * 500);
          logInfo(`[${options.agentName}] Spike/rate-limit detected — backing off ${backoffMs}ms before retry...`);
          await this.sleep(backoffMs);
        }
      }
    }

    throw new Error(`All Gemini models failed for ${options.agentName}:\n- ${errors.join('\n- ')}`);
  }

  /**
   * Strips optional markdown code fences (e.g. ```typescript ... ``` or ```json ... ```).
   */
  static stripCodeFences(raw: string): string {
    const trimmed = raw.trim();
    const fenceMatch = trimmed.match(/^```[a-zA-Z0-9_-]*\r?\n([\s\S]*?)\r?\n```$/);
    if (fenceMatch && fenceMatch[1] !== undefined) {
      return fenceMatch[1].trim();
    }
    return trimmed
      .replace(/^```[a-zA-Z0-9_-]*\r?\n/, '')
      .replace(/\r?\n```$/, '')
      .trim();
  }

  /**
   * Extracts and parses a JSON object from an LLM response (handles optional markdown fences or surrounding prose).
   */
  static parseJsonResponse<T>(raw: string, contextLabel: string): T {
    const cleaned = GeminiClient.stripCodeFences(raw);
    try {
      return JSON.parse(cleaned) as T;
    } catch {
      const firstBrace = cleaned.indexOf('{');
      const lastBrace = cleaned.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace > firstBrace) {
        const slice = cleaned.slice(firstBrace, lastBrace + 1);
        return JSON.parse(slice) as T;
      }
      throw new Error(`Failed to parse JSON response for ${contextLabel}. Raw output starts with: ${cleaned.slice(0, 200)}`);
    }
  }

  /**
   * Returns all recorded LLM call metrics for the current session.
   */
  getMetrics(): LlmCallMetric[] {
    return [...this.metrics];
  }
}
