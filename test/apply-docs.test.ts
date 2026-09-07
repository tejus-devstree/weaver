import { describe, it, expect } from 'vitest';
import { applyDocs } from '../src/apply.ts';
import { parse } from '../src/parse.ts';
import { readFileSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const src = readFileSync(new URL('./fixtures/crm-flows.weave', import.meta.url), 'utf8');

describe('applyDocs', () => {
  it('writes schema, a diagram for the medium flow but not the simple one, and an index', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'weave-docs-'));
    const res = await applyDocs(dir, parse(src));
    expect(existsSync(join(dir, 'weave/schema.dbml'))).toBe(true);
    expect(existsSync(join(dir, 'weave/schema.flow'))).toBe(true);
    expect(existsSync(join(dir, 'weave/flow-create-deal.mmd'))).toBe(true);
    expect(existsSync(join(dir, 'weave/flow-archive-deal.mmd'))).toBe(false);
    const idx = JSON.parse(readFileSync(join(dir, 'weave/docs.json'), 'utf8'));
    expect(idx.flows.find((f: any) => f.name === 'CreateDeal')).toMatchObject({ complexity: 'medium', file: 'flow-create-deal.mmd' });
    expect(idx.flows.find((f: any) => f.name === 'ArchiveDeal')).toMatchObject({ complexity: 'simple', file: null });
    expect(res.docs.schema).toBe('schema.dbml');
    expect(res.docs.schemaFlow).toBe('schema.flow');
    expect(idx.schemaFlow).toBe('schema.flow');
    const flowSrc = readFileSync(join(dir, 'weave/schema.flow'), 'utf8');
    expect(flowSrc).toContain('data {');
    expect(flowSrc).toContain('table deal "Deal"');
  });
});
