import peggy from 'peggy';
import { readFileSync } from 'node:fs';
import type { Project } from './ast.ts';

const grammarSrc = readFileSync(new URL('./grammar.peggy', import.meta.url), 'utf8');
const parser = peggy.generate(grammarSrc);

export function parse(text: string): Project {
  const raw = parser.parse(text) as any;
  // IntegrationsBlock yields an array of rows per `integrations{}` block, so
  // `raw.integrations` is an array-of-arrays; flatten to Integration[].
  const integrations = (raw.integrations as any[]).flat();
  const enumNames = new Set(raw.enums.map((e: any) => e.name));
  for (const t of raw.tables) {
    for (const f of t.fields) {
      if (enumNames.has(f.type)) f.enumRef = f.type; // field typed as a named enum
    }
  }
  return { ...raw, integrations } as Project;
}
