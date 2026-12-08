export interface User {
  id: string;
  email: string;
  displayName: string;
  createdAt: number;
}

export interface Session {
  id: string;
  userId: string;
  startedAt: number;
  expiresAt: number;
}

export type StepKind = 'navigate' | 'click' | 'type' | 'wait' | 'assert';

export interface Step {
  kind: StepKind;
  target?: string;
  value?: string;
  timeoutMs?: number;
}

export interface Workflow {
  id: string;
  name: string;
  steps: Step[];
  createdAt: number;
  updatedAt: number;
  tags: string[];
}

export interface RunResult {
  workflowId: string;
  ok: boolean;
  failedStep?: number;
  durationMs: number;
}

export interface Settings {
  theme: 'light' | 'dark';
  concurrency: number;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
}
