import { describe, it, expect } from 'vitest';
import { parseFlow } from '../src/flow.ts';
import { parse } from '../src/parse.ts';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('./fixtures/crm-flows.weave', import.meta.url), 'utf8');
const project = parse(src);
const flow = (name: string) => parseFlow(project.flows.find((f) => f.name === name)!);

describe('parseFlow', () => {
  it('parses the route', () => {
    expect(flow('CreateDeal').on).toEqual({ method: 'POST', path: '/deals/create' });
    expect(flow('ArchiveDeal').on).toBeUndefined();
  });
  it('parses the guard', () => {
    expect(flow('CreateDeal').guard).toBe('role:sales');
  });
  it('parses input fields with required flag', () => {
    expect(flow('CreateDeal').input).toEqual([
      { name: 'title', type: 'string', required: true },
      { name: 'amount', type: 'decimal', required: false },
      { name: 'ownerId', type: 'uuid', required: false },
    ]);
  });
  it('parses steps and captures the return type', () => {
    const f = flow('CreateDeal');
    expect(f.steps.map((s) => s.verb)).toEqual(['validate', 'create', 'notify']);
    expect(f.returnType).toBe('Deal');
  });
  it('collects entities referenced by mutation/return verbs', () => {
    expect(flow('CreateDeal').entities).toEqual(['Deal']);
    expect(flow('ArchiveDeal').entities).toEqual(['Deal']);
  });
});
