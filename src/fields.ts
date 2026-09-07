import type { Field, Table, Relation } from './ast.ts';

export function snake(s: string): string {
  return s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[-\s]+/g, '_').toLowerCase();
}

export function fkColumn(rel: Relation): string {
  return snake(rel.name) + '_id';
}

export function fieldToken(f: Field): string {
  const mods: string[] = [];
  if (f.unique) mods.push('unique');
  if (f.index) mods.push('index');
  if (f.nullable) mods.push('nullable');
  if (f.generated) mods.push('generated');
  if (f.computed) mods.push('computed');
  if (f.managed) mods.push('managed');
  if (f.immutable) mods.push('immutable');
  if (f.default !== undefined) mods.push(`default=${f.default}`);
  // the starter parses modifiers COMMA-joined within one colon segment
  const modStr = mods.join(',');

  if (f.type === 'enum' || f.enumRef) {
    const vals = (f.enumValues ?? []).join(',');
    return modStr ? [f.name, 'enum', vals, modStr].join(':') : [f.name, 'enum', vals].join(':');
  }
  return modStr ? [f.name, f.type, modStr].join(':') : [f.name, f.type].join(':');
}

export function tableTokens(t: Table): string[] {
  return t.fields.map(fieldToken);
}
