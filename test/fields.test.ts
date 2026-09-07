import { describe, it, expect } from 'vitest';
import { fieldToken, fkColumn, snake } from '../src/fields.ts';
import type { Field } from '../src/ast.ts';

const f = (o: Partial<Field> & { name: string; type: string }): Field =>
  ({ nullable: false, unique: false, index: false, ...o });

describe('fieldToken', () => {
  it('required scalar emits no modifier', () => {
    expect(fieldToken(f({ name: 'name', type: 'string' }))).toBe('name:string');
  });
  it('unique', () => {
    expect(fieldToken(f({ name: 'email', type: 'string', unique: true }))).toBe('email:string:unique');
  });
  it('nullable', () => {
    expect(fieldToken(f({ name: 'phone', type: 'string', nullable: true }))).toBe('phone:string:nullable');
  });
  it('inline enum with default', () => {
    expect(fieldToken(f({ name: 'role', type: 'enum', enumValues: ['sales', 'admin'], default: 'sales' })))
      .toBe('role:enum:sales,admin:default=sales');
  });
  it('named-enum field maps to inline enum tokens via enumRef values', () => {
    expect(fieldToken(f({ name: 'stage', type: 'DealStage', enumRef: 'DealStage', enumValues: ['lead', 'won'], default: 'lead' })))
      .toBe('stage:enum:lead,won:default=lead');
  });
});

describe('naming', () => {
  it('snake', () => { expect(snake('createdBy')).toBe('created_by'); });
  it('fkColumn', () => { expect(fkColumn({ name: 'owner', target: 'User', kind: 'many-to-one', nullable: false })).toBe('owner_id'); });

  it('emits provenance modifiers comma-joined', () => {
    expect(fieldToken(f({ name: 'invoiceNumber', type: 'string', unique: true, generated: true })))
      .toBe('invoiceNumber:string:unique,generated');
    expect(fieldToken(f({ name: 'status', type: 'enum', enumValues: ['draft', 'paid'], managed: true, default: 'draft' })))
      .toBe('status:enum:draft,paid:managed,default=draft');
  });
});
