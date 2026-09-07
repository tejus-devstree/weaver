# Weaver

Weaver turns one `.weave` file into a working NestJS backend: the `.weave` is the
source of truth, and Weaver generates the deterministic part from it — CRUD
entities/controllers/services/DTOs, relations, integration wiring, and review
docs. The parts that need judgment — the bodies of your business flows — are left
for an AI agent (or you) to implement in a separate, never-overwritten zone.

Weaver is two things in one repo: a small CLI (`src/`) and four Claude Code
skills (`skills/`) that drive it end to end.

## Requirements

- Node ≥ 20
- pnpm
- git (Weaver clones the starter template for you)
- Docker — only for the generated app's Postgres

## Install

```bash
git clone https://github.com/tejus-devstree/weaver.git
cd weaver
pnpm install
pnpm weaver parse test/fixtures/crm.weave   # smoke test: prints the AST as JSON
```

If that prints JSON, the CLI works.

## Commands

Run them as `pnpm weaver <cmd>` from this repo, or as
`pnpm --dir <weaver-dir> weaver <cmd>` from anywhere.

| Command | What it does |
|---|---|
| `parse <file.weave>` | Parses and prints the AST as JSON. The validity check for a `.weave`. |
| `dbml <file.weave>` | Prints the schema as DBML, for a DBML viewer. |
| `init [dir]` | Clones the nest-crud-starter into `dir` and runs `pnpm install`. |
| `apply <file.weave> <targetDir>` | Generates the backend into `targetDir` (auto-inits it when missing/empty). |
| `push <cloneDir>` | Uploads `<cloneDir>/weave/**` to Prompt Studio. |

```bash
pnpm weaver parse test/fixtures/crm.weave
pnpm weaver dbml  test/fixtures/crm.weave

pnpm weaver init ./my-backend                        # clone + install
pnpm weaver init ./my-backend --ref dev --no-install # another ref, no install
                                                     # (dev predates Weaver — clone check only)

pnpm weaver apply ./my-backend/weave/project.weave ./my-backend
pnpm weaver push  ./my-backend
```

### `init` and the starter template

`weaver apply` shells out to the starter's own `pnpm add:service` generator, so it
needs a **nest-crud-starter** checkout with dependencies installed. You never
clone it by hand:

- `weaver init [dir]` clones it (`dir` defaults to `.`), renames the remote from
  `origin` to **`starter`**, then runs `pnpm install` (skip with `--no-install`).
  The rename is the point: `git pull starter <ref>` is how an existing project
  picks up later generator fixes.
- `weaver apply <file> <targetDir>` does the same automatically when `targetDir`
  is missing or empty, and says so.
- If `targetDir` exists, is non-empty and is **not** a starter checkout, both
  commands refuse and name what they expected (a `package.json` named
  `nest-crud-starter` with an `add:service` script) rather than generating into
  someone else's project.

Defaults, overridable per run or by environment:

| | flag | env | default |
|---|---|---|---|
| repo | `--repo <url>` | `WEAVER_STARTER_REPO` | `https://github.com/tejus-devstree/nest-crud-starter.git` |
| ref | `--ref <ref>` | `WEAVER_STARTER_REF` | `weaver-integrations` |

The default ref is the starter branch that carries Weaver's features —
`src/common/integrations/` and the `src/generated/` split. The starter's `dev`
branch predates both, so it is not a usable target for `apply`.

If a clone fails, Weaver says which repo and ref it tried, that the ref may not
exist on that remote, and how to override it. It never silently falls back to
another branch:

```
$ weaver init ./x --ref no-such-branch
git clone --branch no-such-branch https://github.com/tejus-devstree/nest-crud-starter.git failed.
The ref "no-such-branch" may not exist on that remote yet — weaver does not fall back to another branch.
Choose one with --ref <ref> (or WEAVER_STARTER_REF), or a different template with --repo <url> (or WEAVER_STARTER_REPO).
git said: Cloning into './x'...
fatal: Remote branch no-such-branch not found in upstream origin
```

## The generated project — two ownership zones

This is the rule everything else depends on:

- **`src/generated/**` is machine-owned.** Entities, CRUD controllers/services and
  CRUD DTOs. **Every `weaver apply` overwrites it.** Never hand-edit it — change
  the `.weave` and re-apply.
- **`src/modules/**` is yours.** The seam `*.module.ts` (generated once, then
  yours) plus every flow controller/service/DTO you or an agent writes. `apply`
  never touches it.

So re-applying after a schema change is safe: adding, renaming or retyping a
field flows straight through, and your flow code survives. (Removing a table from
the `.weave` leaves its stale `src/generated/<table>/` behind — delete it
yourself.) `apply` also writes review docs to `<targetDir>/weave/`:
`schema.dbml`, `schema.flow`, `flow-*.mmd` for the more involved flows,
`integrations.mmd`, `docs.json`.

Weaver does **not** generate flow bodies. `flow` blocks are a spec: they drive the
review diagrams and tell the agent what to implement.

## The skills

Four Claude Code skills, each firing at a different point:

| Skill | Fires when |
|---|---|
| **weave-discover** | A UI prototype exists (an HTML file, a folder of pages, a hosted URL). Reads every screen, handler, enum constant and mock record into a knowledge base at `weave/discovery/`. Does not write the `.weave`. |
| **weave-decide** | That knowledge base carries more open decisions than a chat can hold. Turns them into a question tree in the Prompt Studio Discovery Studio, waits for answers, writes them back. Requires Prompt Studio; there is no chat fallback. |
| **weave-author** | A knowledge base or a plain description needs to become a valid `.weave` (tables, relations, enums, integrations, flow endpoints). Produces only the `.weave`. |
| **weaver** | Build the backend: run the generator, review the schema with the user, then AI-fill the flow bodies. |

The pipeline:

```
discover ─► decide ─► author ─► apply ─► AI fills the flows ─► verify
```

Skip `discover`/`decide` when there is no prototype; author straight from a
description.

### Installing the skills

**As a Claude Code plugin:**

```
/plugin marketplace add tejus-devstree/weaver
/plugin install weaver@weaver
```

The plugin ships skills only — no MCP server. The loader picks up `skills/` at the
repo root, which is where they live.

**Or by symlink**, if you want them from a local checkout:

```bash
pnpm skills:install   # symlinks skills/* into ~/.claude/skills/
```

## The DSL

```
project <name> { db postgres }        # single-line or multi-line, both parse

enum <PascalName> { a, b, c }         # values are bare identifiers

table <PascalName> {
  <field>     <type>  <modifiers…>
  <relField>  <arrow> <TargetTable>
}

integrations {                        # omit the block entirely if none
  <capability>  provider=<provider>
}

flow <PascalName> {
  on <METHOD> /<path>                 # omit the line ⇒ internal service method, no HTTP
  guard <expr>                        # optional, e.g. guard role:sales
  input { a:type!, b:type }           # ! = required; omit the block if no input
  <step>                              # ordered
  return <Table>                      # optional
}
```

**Types:** `string text int float decimal boolean uuid date timestamp json`, an
inline `enum:a,b,c`, or a named enum (`DealStage`).

**Modifiers:** `required` (the default — non-null), `unique`, `index`,
`default=<value>`. Nullable via a `?` suffix on the type (`phone string?`) or the
word `nullable`.

**Provenance modifiers — who owns the value.** These keep server-owned data out of
client DTOs (the starter's `ValidationPipe` rejects any stray field a client
sends):

| | Meaning |
|---|---|
| `generated` | The server issues it on create — invoice numbers, reference codes. Excluded from the Create DTO. |
| `computed` | Derived, never client-set — totals, balances. Excluded from DTOs. |
| `managed` | Only flows/services change it — status machines, flags. Pair with `default=`. |
| `immutable` | Set on create, not editable after. Excluded from the Update DTO. |

**Never declare** `id`, `createdAt`, `updatedAt`, `deletedAt` — every table gets
them (uuid pk, timestamps, soft delete).

**Relations** (the right-hand side is a PascalCase table name):

| | |
|---|---|
| `owner -> User` | many-to-one, emits FK `owner_id` |
| `owner? -> User` | nullable many-to-one (`?` on the field name, before the arrow) |
| `deals -> Deal[]` | one-to-many (inverse side, no column) |
| `tags <-> Tag[]` | many-to-many (join table) |

Table order does not matter — Weaver sorts by dependency. An all-`required`
relation cycle is rejected; make one side nullable to break it.

**Integrations:** `email` = `sendgrid` \| `nodemailer`, `sms` = `twilio`,
`push` = `firebase`, `storage` = `s3`, `webhook` = `generic`. Declare only what is
used. Payments are out of scope.

**Flow steps:** data verbs `create <Table> from input`, `update <Table>`,
`find <Table>`, `delete <Table>`, `validate <phrase>`, `return <Table>`;
integration verbs `notify … / email … / sms … / push … / store …` (only for a
capability declared in `integrations{}`). Any other line becomes an AI-filled TODO
step.

**Route collisions:** every table `X` auto-gets REST at `/<x-plural>`, so a flow
`on POST /deals` clashes with Deal's CRUD create. Give flows a distinct path
(`/deals/assign`, `/deals/:id/close`).

### Example

```
project crm { db postgres }

enum DealStage { lead, qualified, won, lost }

table User {
  name   string  required
  email  string  unique required
  role   enum:sales,admin  default=sales
}
table Contact {
  name   string  required
  email  string  unique
  phone  string?
  owner  -> User
}
table Deal {
  title    string    required
  amount   decimal   default=0
  stage    DealStage default=lead
  contact  -> Contact
  owner    -> User
}

integrations {
  email    provider=sendgrid
  storage  provider=s3
}

flow AssignDeal {
  on POST /deals/assign
  input { title:string!, amount:decimal, contactId:uuid, ownerId:uuid }
  validate contact exists
  create Deal from input
  email Deal.owner "new deal assigned"
  return Deal
}
```

## Prompt Studio is optional

`parse`, `dbml` and `apply` work without it. Prompt Studio is needed for exactly
two things: **weave-decide**'s decision gate (which has no chat fallback), and
`weaver push`. When `STUDIO_URL` / `STUDIO_TOKEN` / `STUDIO_PROJECT` resolve —
from the environment or a linked `.prompt-studio.json` — `apply` pushes
`weave/**` for you; if that push fails, the apply still succeeds and tells you to
re-run `weaver push`.

## Development

```bash
pnpm test    # vitest
```

The grammar lives in `src/grammar.peggy` and `src/parse.ts` compiles it with
peggy at startup, so a grammar edit needs no build step. (`pnpm build:grammar`
precompiles it to `src/grammar.js`; nothing imports that yet.)
