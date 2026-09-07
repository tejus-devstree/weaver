import type { Project, Table, Relation, Field } from './ast.ts';
import { fieldToken, tableTokens } from './fields.ts';

export type Op =
  | { kind: 'add-service'; table: string; tokens: string[] }
  | { kind: 'relation'; table: string; rel: Relation; nullable: boolean };

export interface BuildPlan { ops: Op[]; }

function resolveEnumValues(p: Project): void {
  const byName = new Map(p.enums.map((e) => [e.name, e.values]));
  for (const t of p.tables)
    for (const f of t.fields)
      if (f.enumRef && byName.has(f.enumRef)) f.enumValues = byName.get(f.enumRef);
}

// Kahn's algorithm over many-to-one edges; non-nullable edges are hard constraints.
function order(tables: Table[]): string[] {
  const names = tables.map((t) => t.name);
  const hardDeps = new Map<string, Set<string>>(names.map((n) => [n, new Set()]));
  // Include self-edges: a non-nullable self many-to-one leaves the table
  // depending on itself, so Kahn never marks it ready -> rejected as a cycle.
  for (const t of tables)
    for (const r of t.relations)
      if (r.kind === 'many-to-one' && !r.nullable && names.includes(r.target))
        hardDeps.get(t.name)!.add(r.target);

  const result: string[] = [];
  const remaining = new Set(names);
  while (remaining.size) {
    const ready = [...remaining].filter((n) => [...hardDeps.get(n)!].every((d) => !remaining.has(d)));
    if (!ready.length) {
      const cyc = [...remaining].join(', ');
      throw new Error(`cycle: unbreakable non-nullable relation cycle among [${cyc}] — mark one relation nullable with '?'`);
    }
    for (const n of ready) { result.push(n); remaining.delete(n); }
  }
  return result;
}

export function buildPlan(p: Project): BuildPlan {
  resolveEnumValues(p);
  const ordered = order(p.tables);
  const byName = new Map(p.tables.map((t) => [t.name, t]));
  const ops: Op[] = [];
  for (const name of ordered) {
    const t = byName.get(name)!;
    ops.push({ kind: 'add-service', table: name, tokens: tableTokens(t) });
  }
  for (const name of ordered) {
    const t = byName.get(name)!;
    for (const r of t.relations)
      ops.push({ kind: 'relation', table: name, rel: r, nullable: r.nullable });
  }
  return { ops };
}
