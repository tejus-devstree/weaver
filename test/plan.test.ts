import { describe, it, expect } from 'vitest';
import { buildPlan } from '../src/plan.ts';
import { parse } from '../src/parse.ts';
import { readFileSync } from 'node:fs';

const crm = readFileSync(new URL('./fixtures/crm.weave', import.meta.url), 'utf8');

describe('buildPlan', () => {
  it('orders targets before dependents (User before Contact before Deal)', () => {
    const plan = buildPlan(parse(crm));
    const order = plan.ops.filter((o) => o.kind === 'add-service').map((o: any) => o.table);
    expect(order.indexOf('User')).toBeLessThan(order.indexOf('Contact'));
    expect(order.indexOf('Contact')).toBeLessThan(order.indexOf('Deal'));
  });

  it('populates named-enum values into the field token', () => {
    const plan = buildPlan(parse(crm));
    const deal = plan.ops.find((o: any) => o.kind === 'add-service' && o.table === 'Deal') as any;
    expect(deal.tokens).toContain('stage:enum:lead,qualified,won,lost:default=lead');
  });

  it('emits a relation op per relation', () => {
    const plan = buildPlan(parse(crm));
    const rels = plan.ops.filter((o) => o.kind === 'relation').map((o: any) => `${o.table}.${o.rel.name}->${o.rel.target}`);
    expect(rels).toEqual(expect.arrayContaining(['Contact.owner->User', 'Deal.contact->Contact', 'Deal.owner->User']));
  });

  it('allows a self-referential nullable cycle', () => {
    const src = 'project x {}\ntable Node {\n  name string required\n  parent? -> Node\n}';
    expect(() => buildPlan(parse(src))).not.toThrow();
  });

  it('rejects an all-required self cycle', () => {
    const src = 'project x {}\ntable Node {\n  name string required\n  parent -> Node\n}';
    expect(() => buildPlan(parse(src))).toThrow(/cycle:/);
  });

  it('rejects an all-required mutual cycle but allows it when one edge is nullable', () => {
    const bad = 'project x {}\ntable A {\n  b -> B\n}\ntable B {\n  a -> A\n}';
    expect(() => buildPlan(parse(bad))).toThrow(/cycle:/);
    const ok = 'project x {}\ntable A {\n  b? -> B\n}\ntable B {\n  a -> A\n}';
    expect(() => buildPlan(parse(ok))).not.toThrow();
  });
});
