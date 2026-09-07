import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, cpSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const STARTER = join(process.env.HOME ?? '', 'Desktop/Projects/nest-crud-starter');
const run = existsSync(STARTER) ? describe : describe.skip;

run('e2e: crm.weave -> backend', () => {
  it('generates modules, wires relations, and type-checks', () => {
    const work = mkdtempSync(join(tmpdir(), 'weaver-e2e-'));
    const target = join(work, 'app');
    // copy the starter without node_modules, then install
    cpSync(STARTER, target, { recursive: true, filter: (s) => !s.includes('node_modules') && !s.includes('/.git') });
    execFileSync('pnpm', ['install'], { cwd: target, stdio: 'inherit' });

    const fixture = new URL('./fixtures/crm.weave', import.meta.url).pathname;
    execFileSync('pnpm', ['weaver', 'apply', fixture, target], { cwd: process.cwd(), stdio: 'inherit' });

    // CRUD code is machine-owned (regenerated); the seam module is authored-once
    expect(existsSync(join(target, 'src/generated/user/user.service.ts'))).toBe(true);
    expect(existsSync(join(target, 'src/generated/deal/deal.controller.ts'))).toBe(true);
    expect(existsSync(join(target, 'src/modules/deal/deal.module.ts'))).toBe(true);
    expect(existsSync(join(target, 'weave/schema.dbml'))).toBe(true);

    // FK reaches the create DTO so rows can actually be linked
    const dealCreate = readFileSync(join(target, 'src/generated/deal/dto/create-deal.dto.ts'), 'utf8');
    expect(dealCreate).toContain('ownerId');

    const dealEntity = readFileSync(join(target, 'src/database/entities/deal.entity.ts'), 'utf8');
    expect(dealEntity).toContain('@ManyToOne(() => User');
    expect(dealEntity).toContain("@JoinColumn({ name: 'owner_id' })");

    // the generated project must type-check
    execFileSync('pnpm', ['exec', 'tsc', '--noEmit'], { cwd: target, stdio: 'inherit' });
  }, 300_000);
});
