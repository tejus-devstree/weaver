import { describe, it, expect } from 'vitest';
import { emitFlowMermaid, emitIntegrationsMermaid } from '../src/emit-mermaid.ts';
import { parseFlow } from '../src/flow.ts';
import { parse } from '../src/parse.ts';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('./fixtures/crm-flows.weave', import.meta.url), 'utf8');
const project = parse(src);
const flow = (n: string) => parseFlow(project.flows.find((f) => f.name === n)!);

describe('emitFlowMermaid', () => {
  const m = emitFlowMermaid(flow('CreateDeal'));
  it('is a flowchart with input and steps', () => {
    expect(m).toMatch(/^flowchart TD/);
    expect(m).toContain('in([input])');
    expect(m).toContain('validate owner exists');
  });
  it('draws port-verb steps to a services lane', () => {
    expect(m).toContain('subgraph services');
    expect(m).toMatch(/notify/);
  });
  it('has a return node', () => {
    expect(m).toContain('ret([return Deal])');
  });
  it('renders the guard as a gate node', () => {
    expect(m).toContain('guard{"guard role:sales"}');
  });
});

describe('emitIntegrationsMermaid', () => {
  it('renders capability -> provider -> external', () => {
    const withInt = parse(readFileSync(new URL('./fixtures/crm-integrations.weave', import.meta.url), 'utf8'));
    const m = emitIntegrationsMermaid(withInt);
    expect(m).toMatch(/^flowchart LR/);
    expect(m).toContain('email --> sendgrid');
    expect(m).toContain('storage --> s3');
  });
  it('is empty when no integrations', () => {
    expect(emitIntegrationsMermaid(project)).toBe('');
  });
});
