import type { Project } from './ast.ts';
import type { ParsedFlow } from './flow.ts';
import { PORT_VERBS } from './complexity.ts';

function esc(s: string): string {
  return s.replace(/"/g, "'").trim();
}

export function emitFlowMermaid(f: ParsedFlow): string {
  const lines = ['flowchart TD', '    in([input])'];
  const portEdges: string[] = [];
  let prev = 'in';
  if (f.guard) {
    lines.push(`    guard{"guard ${esc(f.guard)}"}`);
    lines.push(`    ${prev} --> guard`);
    prev = 'guard';
  }
  f.steps.forEach((s, i) => {
    const id = `s${i}`;
    const label = esc(`${s.verb} ${s.rest}`);
    const shape = s.verb === 'guard' || s.verb === 'validate' ? `{"${label}"}` : `["${label}"]`;
    lines.push(`    ${id}${shape}`);
    lines.push(`    ${prev} --> ${id}`);
    if (PORT_VERBS.has(s.verb)) portEdges.push(`    ${id} -.-> svc`);
    prev = id;
  });
  if (f.returnType) {
    lines.push(`    ret([return ${esc(f.returnType)}])`);
    lines.push(`    ${prev} --> ret`);
  }
  if (portEdges.length) {
    lines.push('    subgraph services', '        svc[(external)]', '    end');
    lines.push(...portEdges);
  }
  return lines.join('\n') + '\n';
}

export function emitIntegrationsMermaid(p: Project): string {
  if (!p.integrations.length) return '';
  const lines = ['flowchart LR'];
  for (const i of p.integrations) {
    lines.push(`    ${i.capability} --> ${i.provider} --> ${i.capability}_ext[(external)]`);
  }
  return lines.join('\n') + '\n';
}
