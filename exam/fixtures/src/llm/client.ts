export interface LlmClientOptions {
  baseUrl: string;
  model: string;
  timeoutMs?: number;
  maxRetries?: number;
}

export class LlmClient {
  private readonly opts: Required<LlmClientOptions>;

  constructor(opts: LlmClientOptions) {
    this.opts = { timeoutMs: 120_000, maxRetries: 2, ...opts };
  }

  async chat(messages: { role: string; content: string }[]): Promise<string> {
    let lastErr: unknown;
    for (let attempt = 0; attempt <= this.opts.maxRetries; attempt++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), this.opts.timeoutMs);
      try {
        const res = await fetch(`${this.opts.baseUrl}/v1/chat/completions`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ model: this.opts.model, messages }),
          signal: ctrl.signal,
        });
        const json = await res.json();
        return json.choices[0].message.content;
      } catch (e) {
        lastErr = e;
      } finally {
        clearTimeout(timer);
      }
    }
    throw lastErr;
  }
}
