import * as fs from 'fs';
import * as path from 'path';
import { AgentRole } from '../types/agent.types';
import { GeminiClient } from './GeminiClient';
import { logInfo } from '../utils/testLogger';

/**
 * Base class for customizable, maintainable AI Agents.
 * Each agent loads its own editable instructions from `agents/<promptFileName>`
 * so QA engineers can customize agent rules without changing TypeScript logic.
 */
export abstract class BaseAgent {
  readonly name: string;
  readonly role: AgentRole;
  readonly promptFilePath: string;
  protected readonly gemini: GeminiClient;
  protected readonly projectRoot: string;

  constructor(params: {
    name: string;
    role: AgentRole;
    promptFileName: string;
    gemini: GeminiClient;
    projectRoot?: string;
  }) {
    this.name = params.name;
    this.role = params.role;
    this.gemini = params.gemini;
    this.projectRoot = params.projectRoot || path.resolve(__dirname, '../..');
    this.promptFilePath = path.join(this.projectRoot, 'agents', params.promptFileName);
  }

  /**
   * Loads the agent's customizable system instructions from `agents/<role>.agent.md`.
   */
  protected loadSystemInstructions(fallbackInstruction: string): string {
    if (fs.existsSync(this.promptFilePath)) {
      const content = fs.readFileSync(this.promptFilePath, 'utf-8').trim();
      if (content.length > 0) {
        return content;
      }
    }
    return fallbackInstruction;
  }

  /**
   * Executes a single Gemini reasoning step under this agent's identity and instructions.
   */
  protected async askModel(prompt: string, fallbackSystemInstruction: string, temperature = 0.2): Promise<string> {
    const systemInstruction = this.loadSystemInstructions(fallbackSystemInstruction);
    logInfo(`[${this.name}] Running LLM step (prompt=${prompt.length} chars)...`);
    const result = await this.gemini.generateText({
      agentName: this.name,
      role: this.role,
      systemInstruction,
      prompt,
      temperature,
    });
    return result.text;
  }
}
