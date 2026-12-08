// Tool definitions exposed to the assistant model.
// The schemas below are sent with every chat request.

export const TOOL_NAMES = [
  'bash',
  'read_file',
  'write_file',
  'edit_file',
  'grep',
  'glob',
  'ls',
  'search_docs',
  'web_fetch',
] as const;

export type ToolName = (typeof TOOL_NAMES)[number];

export interface ToolSchema {
  name: ToolName;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, { type: string; description?: string }>;
    required: string[];
  };
}

const MAX_OUTPUT_BYTES = 50 * 1024;
const DEFAULT_READ_LINES = 500;

export function capOutput(s: string): string {
  if (s.length <= MAX_OUTPUT_BYTES) return s;
  return s.slice(0, MAX_OUTPUT_BYTES) + '\n... [output truncated]';
}

export const TOOLS: ToolSchema[] = [
  {
    name: 'bash',
    description: 'Run a shell command. Returns stdout, stderr and exit code.',
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'Command to run' },
        cwd: { type: 'string', description: 'Working directory' },
        timeout: { type: 'number', description: 'Timeout in seconds' },
      },
      required: ['command'],
    },
  },
  {
    name: 'read_file',
    description: `Read a file. Default ${DEFAULT_READ_LINES} lines; use offset and limit for large files.`,
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Repo-relative path' },
        offset: { type: 'number', description: 'First line (0-based)' },
        limit: { type: 'number', description: 'Number of lines' },
      },
      required: ['path'],
    },
  },
  {
    name: 'write_file',
    description: 'Write a new file. Protected paths require approval.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string' },
        content: { type: 'string' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'edit_file',
    description: 'Replace an exact string in a file. Protected paths require approval.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string' },
        old_string: { type: 'string' },
        new_string: { type: 'string' },
        replace_all: { type: 'boolean' },
      },
      required: ['path', 'old_string', 'new_string'],
    },
  },
  {
    name: 'grep',
    description: 'Search file contents with a regular expression.',
    parameters: {
      type: 'object',
      properties: {
        pattern: { type: 'string' },
        path: { type: 'string' },
        case_insensitive: { type: 'boolean' },
      },
      required: ['pattern'],
    },
  },
  {
    name: 'glob',
    description: 'Find files by glob pattern.',
    parameters: {
      type: 'object',
      properties: {
        pattern: { type: 'string' },
        path: { type: 'string' },
      },
      required: ['pattern'],
    },
  },
  {
    name: 'ls',
    description: 'List directory contents.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string' },
      },
      required: ['path'],
    },
  },
  {
    name: 'search_docs',
    description: 'Search the project documentation.',
    parameters: {
      type: 'object',
      properties: {
        keyword: { type: 'string' },
      },
      required: ['keyword'],
    },
  },
  {
    name: 'web_fetch',
    description: 'Fetch a URL from the allowlist (package registries, docs sites).',
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string' },
      },
      required: ['url'],
    },
  },
];

export function getSchema(name: ToolName): ToolSchema | undefined {
  return TOOLS.find((t) => t.name === name);
}
