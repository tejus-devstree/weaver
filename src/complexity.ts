import type { ParsedFlow } from './flow.ts';

export type Complexity = 'simple' | 'medium';
export const PORT_VERBS = new Set(['notify', 'email', 'sms', 'push', 'store']);

export function classifyFlow(f: ParsedFlow): Complexity {
  if (f.entities.length >= 2) return 'medium';
  if (f.guard) return 'medium';
  if (f.steps.some((s) => PORT_VERBS.has(s.verb))) return 'medium';
  return 'simple';
}
