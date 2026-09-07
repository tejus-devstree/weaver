{{
  function fieldFromParts(name, type, enumValues, mods) {
    const f = { name, type, nullable: false, unique: false, index: false };
    if (enumValues) { f.type = 'enum'; f.enumValues = enumValues; }
    for (const m of mods || []) {
      if (m.startsWith('default=')) f.default = m.slice(8);
      else if (m === 'nullable') f.nullable = true;
      else if (m === 'required') { /* default: already non-null */ }
      else if (m === 'unique') f.unique = true;
      else if (m === 'index') f.index = true;
      else if (m === 'generated') f.generated = true;
      else if (m === 'computed') f.computed = true;
      else if (m === 'managed') f.managed = true;
      else if (m === 'immutable') f.immutable = true;
    }
    return f;
  }
}}

Start = __ p:Project __ blocks:TopBlock* __ {
  return {
    name: p.name, db: p.db, uses: p.uses,
    enums: blocks.filter(b => b.kind === 'enum').map(b => b.value),
    tables: blocks.filter(b => b.kind === 'table').map(b => b.value),
    integrations: blocks.filter(b => b.kind === 'integration').map(b => b.value),
    flows: blocks.filter(b => b.kind === 'flow').map(b => b.value),
  };
}

Project = "project" _ name:Ident _ "{" __ body:ProjectLine* __ "}" {
  const db = (body.find(l => l.k === 'db') || {}).v || 'postgres';
  const uses = body.filter(l => l.k === 'use').map(l => l.v);
  return { name, db, uses };
}
ProjectLine = "db" _ v:Ident LineEnd { return { k: 'db', v }; }
            / "use" _ v:Ident LineEnd { return { k: 'use', v }; }

// each alternative eats leading blank lines/comments so multiple top-level
// blocks in a row are separated correctly (Start's outer __ only covers the
// very first gap, not between repeated TopBlock matches)
TopBlock = __ e:EnumBlock { return { kind: 'enum', value: e }; }
         / __ t:TableBlock { return { kind: 'table', value: t }; }
         / __ i:IntegrationsBlock { return { kind: 'integration', value: i }; }
         / __ f:FlowBlock { return { kind: 'flow', value: f }; }

EnumBlock = "enum" _ name:Ident _ "{" _ vals:IdentList _ "}" {
  return { name, values: vals };
}
IdentList = head:Ident tail:(_ "," _ Ident)* { return [head, ...tail.map(t => t[3])]; }

TableBlock = "table" _ name:Ident _ "{" __ rows:TableRow* __ "}" {
  const fields = [], relations = [];
  for (const r of rows) { if (r.rel) relations.push(r.rel); else if (r.field) fields.push(r.field); }
  return { name, fields, relations };
}
TableRow = __ r:(RelationRow / FieldRow) LineEnd { return r; }
RelationRow = name:Ident q:"?"? _ arrow:Arrow _ target:Ident array:"[]"? {
  const kind = arrow === '<->' ? 'many-to-many' : (array ? 'one-to-many' : 'many-to-one');
  return { rel: { name, target, kind, nullable: !!q } };
}
Arrow = "<->" / "->"
FieldRow = name:Ident _ type:FieldType q:"?"? mods:(_ ModList)? {
  const f = fieldFromParts(name, type.type, type.enumValues, mods ? mods[1] : []);
  if (q) f.nullable = true;
  return { field: f };
}
FieldType = "enum:" vals:IdentList { return { type: 'enum', enumValues: vals }; }
          / t:Ident { return { type: t, enumValues: null }; }
ModList = head:Mod tail:(_ Mod)* { return [head, ...tail.map(t => t[1])]; }
Mod = "default=" v:DefaultVal { return "default=" + v; }
    / m:Ident { return m; }
DefaultVal = chars:[^ \t\r\n]+ { return chars.join(''); }

IntegrationsBlock = "integrations" _ "{" __ rows:IntegrationRow* __ "}" {
  return rows;  // array; flattened in parse.ts
}
IntegrationRow = __ cap:Ident _ "provider=" prov:Ident opts:(_ OptPair)* LineEnd {
  const o = {}; for (const p of opts) o[p[1].k] = p[1].v;
  return { capability: cap, provider: prov, opts: o };
}
OptPair = k:Ident "=" v:DefaultVal { return { k, v }; }

FlowBlock = "flow" _ name:Ident _ "{" body:$(([^{}] / "{" [^}]* "}")*) "}" {
  const rawLines = body.split('\n').map(s => s.trim()).filter(Boolean).filter(s => !s.startsWith('#'));
  let on;
  const lines = [];
  for (const l of rawLines) {
    const m = l.match(/^on\s+(\w+)\s+(\S+)$/);
    if (m) on = { method: m[1], path: m[2] }; else lines.push(l);
  }
  return { name, on, lines };
}

Ident = $([A-Za-z_][A-Za-z0-9_]*)
_  = [ \t]*
__ = ([ \t\r\n] / Comment)*
Comment = "#" [^\n]*
LineEnd = _ Comment? (nl / !. / &"}")
nl = [\r\n]+ __
