export type RelationKind = 'many-to-one' | 'one-to-many' | 'many-to-many';

export interface Field {
  name: string;
  type: string;            // 'string' | ... | 'enum' (inline) | a named-enum name
  enumValues?: string[];   // set when type === 'enum' (inline enum:a,b)
  enumRef?: string;        // set when type references a named enum (e.g. DealStage)
  nullable: boolean;
  unique: boolean;
  index: boolean;
  default?: string;
  // provenance — who owns the value (excludes the field from client DTOs)
  generated?: boolean;  // server generates on create (excluded from Create DTO)
  computed?: boolean;   // derived, never client-set
  managed?: boolean;    // only flows/service change it (e.g. status)
  immutable?: boolean;  // create-only (excluded from Update DTO)
}

export interface Relation {
  name: string;            // property name, e.g. 'owner'
  target: string;          // target table, e.g. 'User'
  kind: RelationKind;
  nullable: boolean;
}

export interface Table {
  name: string;            // PascalCase
  fields: Field[];
  relations: Relation[];
}

export interface EnumDef { name: string; values: string[]; }

export interface Integration {
  capability: string;      // email | sms | push | storage | webhook
  provider: string;
  opts: Record<string, string>;
}

export interface Flow {
  name: string;
  on?: { method: string; path: string };
  lines: string[];         // raw step lines, unparsed in this plan
}

export interface Project {
  name: string;
  db: string;
  uses: string[];
  enums: EnumDef[];
  tables: Table[];
  integrations: Integration[];
  flows: Flow[];
}
