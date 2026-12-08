import { EventEmitter } from 'node:events';
import { performance } from 'node:perf_hooks';
import { getTool, toApiTool, allTools } from './registry';
import { loadConfig } from './config';
import { LlmClient } from './llm/client';
import type { RunResult } from './types';

export interface ToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export interface ToolOutcome {
  id: string;
  ok: boolean;
  output: string;
}

type Handler = (input: Record<string, unknown>) => Promise<string>;

const handlers = new Map<string, Handler>();

export function registerHandler(name: string, fn: Handler): void {
  handlers.set(name, fn);
}

export class AgentService extends EventEmitter {
  private client: LlmClient | null = null;

  async init(): Promise<void> {
    const cfg = await loadConfig();
    this.client = new LlmClient({ baseUrl: cfg.llmUrl, model: cfg.llmModel });
  }

  describeTools() {
    return allTools().map(toApiTool);
  }

  async dispatch(call: ToolCall): Promise<ToolOutcome> {
    const meta = getTool(call.name);
    if (!meta) {
      return { id: call.id, ok: false, output: `unknown tool: ${call.name}` };
    }
    const fn = handlers.get(call.name);
    if (!fn) {
      return { id: call.id, ok: false, output: `no handler for: ${call.name}` };
    }
    const t0 = performance.now();
    try {
      const output = await fn(call.input);
      this.emit('tool', { name: call.name, ms: performance.now() - t0 });
      return { id: call.id, ok: true, output };
    } catch (e) {
      return { id: call.id, ok: false, output: String(e) };
    }
  }

  async dispatchAll(calls: ToolCall[]): Promise<ToolOutcome[]> {
    const out: ToolOutcome[] = [];
    for (const c of calls) {
      out.push(await this.dispatch(c));
    }
    return out;
  }

  summarize(results: RunResult[]): string {
    const ok = results.filter((r) => r.ok).length;
    return `${ok}/${results.length} runs passed`;
  }

  async ask(prompt: string): Promise<string> {
    if (!this.client) throw new Error('service not initialised');
    return this.client.chat([{ role: 'user', content: prompt }]);
  }
}
