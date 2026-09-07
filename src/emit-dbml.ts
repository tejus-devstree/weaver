import type { Project, Field } from './ast.ts';
import { snake, fkColumn } from './fields.ts';

const DBML_TYPE: Record<string, string> = {
  string: 'varchar', text: 'text', int: 'int', float: 'double', decimal: 'decimal',
  boolean: 'boolean', uuid: 'uuid', date: 'date', timestamp: 'timestamp', json: 'jsonb',
};

function colType(f: Field): string {
  if (f.type === 'enum' || f.enumRef) return f.enumRef ? snake(f.enumRef) : 'varchar';
  return DBML_TYPE[f.type] ?? 'varchar';
}

function colAttrs(f: Field): string {
  const a: string[] = [];
  if (f.unique) a.push('unique');
  if (!f.nullable) a.push('not null');
  if (f.default !== undefined) a.push(`default: ${/^\d+(\.\d+)?$/.test(f.default) ? f.default : `'${f.default}'`}`);
  return a.length ? ` [${a.join(', ')}]` : '';
}

export function emitDbml(p: Project): string {
  const out: string[] = [];
  for (const e of p.enums) {
    out.push(`Enum ${snake(e.name)} {`);
    for (const v of e.values) out.push(`  ${v}`);
    out.push('}', '');
  }
  for (const t of p.tables) {
    out.push(`Table ${snake(t.name)} {`);
    out.push('  id uuid [pk]');
    for (const f of t.fields) out.push(`  ${f.name} ${colType(f)}${colAttrs(f)}`);
    for (const r of t.relations)
      if (r.kind === 'many-to-one')
        out.push(`  ${fkColumn(r)} uuid [ref: > ${snake(r.target)}.id]`);
    out.push('}', '');
  }
  return out.join('\n').trimEnd() + '\n';
}
