// Commands that need an explicit yes from the user before they run.
// Hard blocks (commands that never run) live in safety.ts, not here.

export const APPROVAL_BASH_PATTERNS: RegExp[] = [
  /\brm\s+-r/,
  /\bgit\s+reset\b/,
  /\bgit\s+checkout\s+--\s/,
  /\bnpm\s+install\b/,
  /\bpip\s+install\b/,
  /\bmv\s+.*\s+\//,
];

export const APPROVAL_WRITE_PATTERNS: RegExp[] = [
  /^src\//,
  /^package\.json$/,
  /^\.github\//,
];

export function needsApproval(command: string): boolean {
  return APPROVAL_BASH_PATTERNS.some((re) => re.test(command));
}

export function writeNeedsApproval(path: string): boolean {
  return APPROVAL_WRITE_PATTERNS.some((re) => re.test(path));
}
