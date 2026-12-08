// Central list of tools the app can dispatch.

export interface ToolMeta {
  name: string;
  description: string;
  group: 'files' | 'search' | 'shell';
  properties: Record<string, { type: string; description?: string }>;
  required: string[];
}

const registry: ToolMeta[] = [];

function reg(meta: ToolMeta): void {
  registry.push(meta);
}

reg({
  name: 'read_file',
  description: 'Read a file by path',
  group: 'files',
  properties: { path: { type: 'string' } },
  required: ['path'],
});

reg({
  name: 'grep',
  description: 'Search file contents',
  group: 'search',
  properties: { pattern: { type: 'string' }, path: { type: 'string' } },
  required: ['pattern'],
});

reg({
  name: 'bash',
  description: 'Run a shell command',
  group: 'shell',
  properties: { command: { type: 'string' } },
  required: ['command'],
});

export function getTool(name: string): ToolMeta | undefined {
  return registry.find((t) => t.name === name);
}

export function allTools(): ToolMeta[] {
  return [...registry];
}

export function toApiTool(t: ToolMeta) {
  return {
    name: t.name,
    description: t.description,
    input_schema: { type: 'object', properties: t.properties, required: t.required },
  };
}
