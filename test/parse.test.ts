import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from '../src/parse.ts';

const crm = readFileSync(new URL('./fixtures/crm.weave', import.meta.url), 'utf8');

describe('parse', () => {
  it('parses project header', () => {
    const p = parse(crm);
    expect(p.name).toBe('crm');
    expect(p.db).toBe('postgres');
  });

  it('parses a single-line project block', () => {
    const p = parse('project crm { db postgres }\ntable X {\n  name string required\n}');
    expect(p.name).toBe('crm');
    expect(p.db).toBe('postgres');
    expect(p.tables[0].name).toBe('X');
  });

  it('parses a named enum', () => {
    const p = parse(crm);
    expect(p.enums).toEqual([{ name: 'DealStage', values: ['lead', 'qualified', 'won', 'lost'] }]);
  });

  it('parses fields with modifiers, ? nullable, and inline enum', () => {
    const p = parse(crm);
    const user = p.tables.find((t) => t.name === 'User')!;
    expect(user.fields.find((f) => f.name === 'email')).toMatchObject({ type: 'string', unique: true, nullable: false });
    expect(user.fields.find((f) => f.name === 'role')).toMatchObject({ type: 'enum', enumValues: ['sales', 'admin'], default: 'sales' });
    const contact = p.tables.find((t) => t.name === 'Contact')!;
    expect(contact.fields.find((f) => f.name === 'phone')).toMatchObject({ nullable: true });
  });

  it('parses relations', () => {
    const p = parse(crm);
    const deal = p.tables.find((t) => t.name === 'Deal')!;
    expect(deal.relations).toEqual([
      { name: 'contact', target: 'Contact', kind: 'many-to-one', nullable: false },
      { name: 'owner', target: 'User', kind: 'many-to-one', nullable: false },
    ]);
  });

  it('resolves a field typed as a named enum to enumRef', () => {
    const p = parse(crm);
    const deal = p.tables.find((t) => t.name === 'Deal')!;
    expect(deal.fields.find((f) => f.name === 'stage')).toMatchObject({ type: 'DealStage', enumRef: 'DealStage', default: 'lead' });
  });
});
