import type { Flow } from './ast.ts';

export interface InputField { name: string; type: string; required: boolean; }
export interface FlowStep { verb: string; rest: string; entity?: string; }
export interface ParsedFlow {
  name: string;
  on?: { method: string; path: string };
  guard?: string;
  input: InputField[];
  steps: FlowStep[];
  returnType?: string;
  entities: string[];
}

const MUTATION_VERBS = new Set(['create', 'update', 'find', 'delete', 'return']);

function parseInput(line: string): InputField[] {
  const inner = line.replace(/^input\s*\{/, '').replace(/\}\s*$/, '');
  return inner
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((pair) => {
      const [name, rawType] = pair.split(':').map((x) => x.trim());
      const required = rawType.endsWith('!');
      return { name, type: rawType.replace(/!$/, ''), required };
    });
}

export function parseFlow(flow: Flow): ParsedFlow {
  const out: ParsedFlow = { name: flow.name, on: flow.on, input: [], steps: [], entities: [] };
  const entities = new Set<string>();
  for (const line of flow.lines) {
    const [verb, ...restParts] = line.split(/\s+/);
    const rest = restParts.join(' ');
    if (verb === 'guard') { out.guard = rest; continue; }
    if (verb === 'input') { out.input = parseInput(line); continue; }
    if (verb === 'return') { out.returnType = restParts[0]; }
    // capitalized token right after a mutation/return verb = an entity reference
    let entity: string | undefined;
    if (MUTATION_VERBS.has(verb) && /^[A-Z]/.test(restParts[0] ?? '')) {
      entity = restParts[0];
      entities.add(entity);
    }
    if (verb === 'return') { out.entities = [...entities]; continue; } // return isn't an executable step
    out.steps.push({ verb, rest, entity });
  }
  out.entities = [...entities];
  return out;
}
