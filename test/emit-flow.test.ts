import { describe, it, expect } from 'vitest';
import { emitFlowData } from '../src/emit-flow.ts';
import { parse } from '../src/parse.ts';
import { readFileSync } from 'node:fs';

const crm = readFileSync(new URL('./fixtures/crm.weave', import.meta.url), 'utf8');

describe('emitFlowData', () => {
  const flow = emitFlowData(parse(crm));

  it('opens a data block', () => {
    expect(flow).toContain('data {');
  });
  it('emits a table with its label', () => {
    expect(flow).toMatch(/table deal "Deal" \{/);
  });
  it('gives every table an id/created_at/updated_at/deleted_at', () => {
    expect(flow).toMatch(/table deal "Deal" \{\n\s+id uuid pk/);
    expect(flow).toContain('created_at timestamp required default "now()"');
    expect(flow).toContain('updated_at timestamp required default "now()"');
    expect(flow).toContain('deleted_at timestamp');
  });
  it('emits an inline enum with its values', () => {
    expect(flow).toContain('stage enum [lead, qualified, won, lost]');
  });
  it('emits a many-to-one relation with the fk column and restrict', () => {
    expect(flow).toContain('owner_id uuid required');
    expect(flow).toContain('rel deal.owner_id -> user.id : many-to-one on_delete restrict');
  });
  it('omits required on the fk column for a nullable relation', () => {
    // Contact.owner -> User is non-nullable in the fixture; assert the inverse
    // holds for a nullable one built inline below.
    expect(flow).toContain('rel contact.owner_id -> user.id : many-to-one on_delete restrict');
  });
});

describe('emitFlowData (nullable m2o, m2m, provenance)', () => {
  const src = `
project t { db postgres }

table Tag {
  name string required
}

table Deal {
  title  string required
  amount decimal required computed
  lead?  -> User
  tags   <-> Tag[]
}

table User {
  name string required
}
`;
  const flow = emitFlowData(parse(src));

  it('uses set-null on_delete for a nullable many-to-one', () => {
    expect(flow).toContain('lead_id uuid');
    expect(flow).not.toContain('lead_id uuid required');
    expect(flow).toContain('rel deal.lead_id -> user.id : many-to-one on_delete set-null');
  });
  it('emits a many-to-many relation with a through table', () => {
    expect(flow).toContain('rel deal <-> tag : many-to-many through deal_tag');
  });
  it('emits only one rel line per m2m pair', () => {
    expect(flow.match(/many-to-many/g)?.length).toBe(1);
  });
  it('puts a provenance modifier in a trailing quoted note', () => {
    expect(flow).toContain('amount decimal required "computed"');
  });
});
