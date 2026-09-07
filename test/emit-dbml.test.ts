import { describe, it, expect } from 'vitest';
import { emitDbml } from '../src/emit-dbml.ts';
import { parse } from '../src/parse.ts';
import { readFileSync } from 'node:fs';

const crm = readFileSync(new URL('./fixtures/crm.weave', import.meta.url), 'utf8');

describe('emitDbml', () => {
  const dbml = emitDbml(parse(crm));
  it('emits a named enum', () => {
    expect(dbml).toContain('Enum deal_stage {');
    expect(dbml).toContain('  lead');
  });
  it('emits a table with a pk', () => {
    expect(dbml).toMatch(/Table deal \{[\s\S]*id uuid \[pk\]/);
  });
  it('emits an FK ref for a relation', () => {
    expect(dbml).toContain('owner_id uuid [ref: > user.id]');
  });
  it('emits a unique column', () => {
    expect(dbml).toContain('email varchar [unique, not null]');
  });
});
