import { describe, it, expect } from 'vitest';
import { addRelationToEntity } from '../src/apply.ts';

const ENTITY = `import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../common/entities/base.entity';

@Entity('deals')
export class Deal extends BaseEntity {
    @Column({ type: 'varchar' })
    title: string;
}
`;

describe('addRelationToEntity', () => {
  const out = addRelationToEntity(ENTITY, { name: 'owner', target: 'User', kind: 'many-to-one', nullable: false });

  it('adds typeorm relation imports', () => {
    expect(out).toMatch(/import \{[^}]*ManyToOne[^}]*\} from 'typeorm'/);
    expect(out).toMatch(/import \{[^}]*JoinColumn[^}]*\} from 'typeorm'/);
  });
  it('imports the target entity', () => {
    expect(out).toContain("import { User } from './user.entity';");
  });
  it('inserts a ManyToOne property with a named FK join column', () => {
    expect(out).toContain('@ManyToOne(() => User, { nullable: false })');
    expect(out).toContain("@JoinColumn({ name: 'owner_id' })");
    expect(out).toContain('owner: User;');
  });
  it('keeps the class syntactically balanced (one trailing brace)', () => {
    expect(out.trimEnd().endsWith('}')).toBe(true);
  });
});

describe('addRelationToEntity (self-referential relation)', () => {
  const NODE_ENTITY = `import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../common/entities/base.entity';

@Entity('nodes')
export class Node extends BaseEntity {
    @Column({ type: 'varchar' })
    label: string;
}
`;
  const out = addRelationToEntity(NODE_ENTITY, { name: 'parent', target: 'Node', kind: 'many-to-one', nullable: true });

  it('does not self-import the entity', () => {
    expect(out).not.toContain("import { Node } from './node.entity';");
  });
  it('still inserts the ManyToOne property with a named FK join column', () => {
    expect(out).toContain('@ManyToOne(() => Node, { nullable: true })');
    expect(out).toContain("@JoinColumn({ name: 'parent_id' })");
    expect(out).toContain('parent: Node;');
  });
  it('still merges the typeorm relation imports', () => {
    expect(out).toMatch(/import \{[^}]*ManyToOne[^}]*\} from 'typeorm'/);
    expect(out).toMatch(/import \{[^}]*JoinColumn[^}]*\} from 'typeorm'/);
  });
});
