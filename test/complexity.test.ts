import { describe, it, expect } from 'vitest';
import { classifyFlow } from '../src/complexity.ts';
import { parseFlow } from '../src/flow.ts';
import { parse } from '../src/parse.ts';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('./fixtures/crm-flows.weave', import.meta.url), 'utf8');
const flow = (n: string) => parseFlow(parse(src).flows.find((f) => f.name === n)!);

describe('classifyFlow', () => {
  it('CreateDeal is medium (has guard + notify port verb)', () => {
    expect(classifyFlow(flow('CreateDeal'))).toBe('medium');
  });
  it('ArchiveDeal is simple (1 entity, no guard/port)', () => {
    expect(classifyFlow(flow('ArchiveDeal'))).toBe('simple');
  });
  it('two-entity flow is medium', () => {
    const f = { name: 'X', input: [], steps: [{ verb: 'create', rest: 'A', entity: 'A' }], entities: ['A', 'B'] } as any;
    expect(classifyFlow(f)).toBe('medium');
  });
});
