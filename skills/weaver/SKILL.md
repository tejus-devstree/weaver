---
name: weaver
description: Use to build a CRUD-shaped backend (CRM, ERP, internal tool) from a natural-language description or a UI prototype (HTML file / hosted URL). Weaver authors a `.weave` project file, generates a NestJS backend on the nest-crud-starter template (tables, relations, integrations), reviews the schema with the user, then AI-fills the flow bodies. Trigger when the user asks to "build a backend / API / CRM / ERP", "scaffold a NestJS project from a description", "turn these tables/flows into a backend", or names Weaver / `.weave`.
---

# Weaver — build a backend from a description

Weaver turns one `.weave` file into a working NestJS backend. You (the agent)
author the `.weave`, run the deterministic generator (CRUD + integrations),
review the schema with the user, then implement the AI-owned flow bodies via
subagents.

**The `.weave` file is the source of truth. Never hand-edit generated code that
you can express in `.weave` instead — change the `.weave` and re-apply.**

## Prerequisites (check first, once)

1. The **weaver** CLI available (the `weaver/` toolkit repo). Invoke it with
   `pnpm --dir <weaver-dir> weaver <cmd>` or `tsx`.
2. A **nest-crud-starter** clone to build into — **weaver fetches it for you**.
   Do NOT clone it by hand and do NOT scaffold NestJS by hand:

   ```
   pnpm --dir <weaver-dir> weaver init <clone-dir>     # clone + pnpm install
   ```

   `apply` does the same automatically when `<clone-dir>` is missing or empty,
   so `weaver apply weave/project.weave <clone-dir>` is enough on a fresh build.
   Run `init` explicitly first whenever something writes into `<clone-dir>`
   before the apply — a `weave/discovery/` KB, a `weave/project.weave` — since
   the clone needs the directory empty.
   Either way the template's remote is named `starter`, so a project picks up
   later generator fixes with `git pull starter <ref>`.

   The starter branch weaver clones must carry Weaver's features
   (`src/common/integrations/` and the `src/generated/` split); that is the
   CLI's default ref. Override it with `--ref` / `--repo` or
   `WEAVER_STARTER_REF` / `WEAVER_STARTER_REPO`. If the clone fails, the CLI
   names the repo and ref it tried — read it, don't guess another branch.

   If `<clone-dir>` already exists, is non-empty and is not a starter checkout,
   `apply` refuses rather than generating into someone else's project.

Never ship template code inside this skill — weaver pulls the starter.

## The pipeline

```
[prototype? weave-discover ─► weave-decide (studio gate) ─► weave/discovery/] ─► brainstorm / weave-author ─► weave/project.weave ─► weaver apply (writes src/generated/**, pushes weave/**) ─► review in studio (Data canvas + coverage.md) ─► flow subagents (src/modules/**, ≤3 at a time) ─► verify
```

**Two ownership zones — this is the core rule:**
- `src/generated/<table>/` — **machine-owned.** Entity, CRUD controller/service, CRUD DTOs. **`weaver apply` overwrites this every run.** Never hand-edit it; your changes will be wiped. To change it, change the `.weave` and re-apply.
- `src/modules/<table>/` — **yours (AI/human).** The seam `*.module.ts` (generated once, then yours) plus any flow controllers/services/DTOs you add. `apply` never touches this. **All flow code lives here.**

### 1. Discover or brainstorm, then author `weave/project.weave`

**Prototype first.** If the user has a UI prototype (an HTML file, a folder of
pages, or a hosted URL), run the **weave-discover** skill before anything else.
It reads every screen, handler, enum constant, and mock record into
`weave/discovery/` and hard-gates on prototype conflicts — the gate itself runs
through **weave-decide**, in the prompt-studio Discovery Studio. Then run
**weave-author** in KB mode — it models the KB, not your brainstorm, and must
write `weave/discovery/coverage.md`. Brainstorm only when there is no prototype.

Without a prototype, use the **superpowers:brainstorming** skill (and the `weave-author` skill, which
runs a **product-depth pass** across the schema plus a 7-question field pass per
table) to turn the description into a
concrete list of: tables + fields + relations, third-party integrations, and
flows. Mark field provenance so the API is production-grade — `generated`
(server issues it, e.g. invoice numbers), `computed` (derived), `managed`
(status/flags), `immutable` (create-only). These keep server-owned data out of
client DTOs; the template's `ValidationPipe` (`whitelist + forbidNonWhitelisted`)
rejects any stray field a client sends. Then write `weave/project.weave`:

```
project <name> { db postgres }

enum <Name> { a, b, c }

table <Name> {
  <field>  <type>  <modifiers>        # types: string text int float decimal boolean uuid date timestamp json, enum:a,b,c, or a named enum
  <rel>    -> <Target>                # many-to-one (FK). "<rel>? -> <Target>" = nullable (? on the name). -> Target[] one-to-many. <-> Target[] many-to-many.
}

integrations {                        # optional — declare only what's used
  email    provider=sendgrid          # providers: email=sendgrid|nodemailer, sms=twilio, push=firebase, storage=s3, webhook
}

flow <Name> {
  on <METHOD> /<path>                 # omit for an internal (no-HTTP) service method
  guard <role:x>                      # optional
  input { a:type!, b:type }           # ! = required
  <verb> <rest>                       # steps: create/update/find/delete <Entity>, validate…, notify/email/sms/push/store…, return <Entity>
  return <Entity>
}
```

Field modifiers: `required` (default — non-null), `unique`, `index`,
`default=<v>`; `?` suffix or `nullable` = nullable. Implicit on every table:
`id, createdAt, updatedAt, deletedAt` — never declare them. Make the first
version **complete** — every entity, enum value, and flow the description or
prototype carries; the user reviews before anything is built, and reviewing a
full schema is cheaper than re-migrating a thin one.

Commit `weave/project.weave` to the clone — the structure lives as code.

### 2. Apply — the deterministic part only (CRUD + integrations + docs)

Run the Weaver CLI against the clone:

```
pnpm --dir <weaver-dir> weaver apply weave/project.weave <clone-dir>
```

This does **only the deterministic work**:
- runs the starter's `add:service` generator per table (dependency order, relation
  cycle handling) → entities, CRUD controllers/services/DTOs; wires relations;
- activates declared integrations by writing provider env into `.env` (the
  email/sms/push/storage adapters already ship in the template — Weaver just
  selects the provider);
- emits review docs: `weave/schema.flow` (the schema as a `.flow` `data { table …
  rel … }` block — this is what the studio's Data canvas renders),
  `weave/schema.dbml`, `weave/flow-*.mmd` (medium+ flows),
  `weave/integrations.mmd`, `weave/docs.json`;
- **pushes `weave/**` to prompt-studio** when `STUDIO_URL` / `STUDIO_TOKEN`
  resolve (env, or a linked `.prompt-studio.json`). Push by hand any time with
  `pnpm --dir <weaver-dir> weaver push <clone-dir>`, or with
  `discovery_push_docs { dir: "<clone-dir>" }` — the MCP tool additionally
  merges `schema.flow` into the project doc, which is what makes the schema
  appear on the Data canvas. prompt-studio is the source of truth; `weave/` is
  the cache.

**Weaver does NOT generate flow code.** The `flow` blocks are the *spec* you (the
AI) implement in step 4, and they drive the review diagrams. The CLI prints the
list of flows to implement.

### 3. Review the schema with the user

Review in prompt-studio, not in a local viewer. After the push in step 2:

- **the schema** → the project's **Data canvas** (`<studio-url>/data?p=<project-id>`),
  fed by the `schema.flow` merge — tables, columns and relations as the user
  already reads them. (`weave/schema.dbml` stays on disk for anyone who wants a
  DBML viewer.)
- **the diagrams** → the **Discovery tab → Flows**, which renders
  `weave/flow-*.mmd` and `weave/integrations.mmd`.
- **the decisions** → the same Discovery tab, alongside the KB.

Summarize the
tables, relations, integrations, and the flows you're about to implement, and get
the user's go-ahead. If `weave/discovery/coverage.md` exists, show it too: its
`deferred:` rows are the agreed gaps; anything else the prototype has and the
schema lacks is a bug in the `.weave` — fix it before applying. If they want changes, edit `weave/project.weave` and
re-apply (step 2). **Re-apply is destructive on `src/generated/**` and safe on
`src/modules/**`:** it regenerates every table's entity/CRUD/DTOs from scratch,
so adding, renaming, or retyping a field just flows through — no hand-patching.
Your flow code under `src/modules/**` is untouched. (If you *remove* a table
from the `.weave`, its stale `src/generated/<table>/` and seam module are left
behind — delete them yourself.)

### 4. Implement the flows — dispatch subagents, one per owner module

Weaver generated CRUD but no flow code. Implementing each `flow` block from
`weave/project.weave` is the judgment work Weaver leaves to you. Don't grind all
of them inline in one context — **dispatch subagents**. Flows partition cleanly
by owner module (disjoint files under `src/modules/<resource>/`), so they
parallelize safely and each agent stays focused on one module's logic.

**Orchestration:**
- **Group flows by owner module** (the route `<resource>`) and give **one subagent
  the whole group** — e.g. all three `proposal` flows go to a single agent, so
  they never race on that seam module. Different modules touch disjoint files.
- **Run at most 3 subagents concurrently** (or the number the user specified).
  Queue the rest and launch as slots free up.
- **Pick the model per complexity** — pass it explicitly when dispatching:
  - **opus** for a group whose hardest flow does money / multi-entity /
    transactional work (`RecordPayment`, `VoidPayment`, `Convert*`/`Book*` that
    create a downstream row) or intricate validation.
  - **sonnet** for simple single-entity state transitions (`ApproveMenu`,
    `MarkNotificationRead`, a plain send-and-flag).
  Match the model to the hardest flow in the group and to the project's overall
  complexity; when unsure, prefer opus.
- **Implement ONE reference module yourself first** (the richest — usually the
  money path), and type-check it. Point every subagent at that file to mirror, so
  conventions don't drift across agents.
- **Subagents WRITE FILES ONLY — they must NOT run `tsc`/build/tests** (parallel
  builds race) and must NOT touch `src/generated/**` or any module but their own.
- **You type-check + build once, centrally, after all subagents finish** (step 5),
  and fix the handful of errors that slip through (an optional-field assignment,
  an enum cast).

**The brief each subagent gets** — copy everything between the `⌜BRIEF⌟` markers
below verbatim into each agent, then append that group's flow spec(s) and the
exact entity fields each flow touches (relations, enums, which columns exist), so
the agent never guesses a column name.

`⌜BRIEF⌟ ─────────────────────────────────────────────────────────────`

**NEVER touch `src/generated/**`** — it's overwritten on the next apply. All flow
code goes in the flow's owner module under `src/modules/<resource>/`, in NEW files
beside the seam module.

**Where each flow goes:**
- A flow `on <METHOD> /<resource>/<rest>` goes in a **flow controller** for that
  resource: `src/modules/<resource>/<resource>.flow.controller.ts`, a class
  `@Controller('<resource-plural>')` (same base as the generated CRUD controller —
  Nest merges the routes) holding just the flow routes, e.g. `@Post(':id/send')`
  → URL `/invoices/:id/send`. Its logic lives in
  `<resource>.flow.service.ts`. **Register both in the seam `*.module.ts`**
  (add to `controllers` / `providers`).
- Never collide with a CRUD route: the resource's bare routes (`POST /invoices`,
  `GET /invoices/:id`, …) already exist on the generated controller. Flows use
  distinct sub-paths.
- A flow with no `on` is an internal service method — put it on the flow service
  of its return type (or the entity it mutates), no controller route.
- Pick the module by the **route resource**, even when the flow returns a different
  entity (`ConvertLead` returns `Deal` but routes `/leads/:id/...` → lives in
  `src/modules/lead/`, returning `Deal`).

**How to write it (idiomatic, following the starter's conventions):**
- Add the flow `input{}` DTO in `src/modules/<resource>/dto/` (class-validator,
  like the generated `create-*.dto.ts` — but this one is yours).
- The flow service injects the generated CRUD service (exported by the seam
  module) and/or repositories. For another entity's repository, add it to the
  seam module's `TypeOrmModule.forFeature([...])` and inject it.
- `writes <Entity>, <Entity>` on a flow means it mutates multiple rows — wrap the
  body in a transaction (`DataSource`/`QueryRunner` or `repo.manager.transaction`).
- For a port verb (`email/sms/push/store/notify`), inject the matching port token
  from `src/common/integrations/ports.ts` (`EMAIL_PORT`, `SMS_PORT`, `PUSH_PORT`,
  `STORAGE_PORT`). Only capabilities declared in `integrations{}` are configured.
- Match the generated controller's response envelope + `@ApiTags` style.

**Before editing, read the seam module and any existing flow files** — if a human
already implemented a flow, preserve their version (ask before overwriting).
Implement only what the flow describes; ask when a step is ambiguous. Add a
`// weave-flow: <Name>` comment above each flow endpoint for traceability. Do NOT
run `tsc`/build/tests and do NOT touch any module but your own.

`⌞BRIEF⌟ ─────────────────────────────────────────────────────────────`

### 5. Verify and report

This is the **central verification** after all flow subagents finish — run it once
in the clone, and fix anything that fails (the subagents didn't build):

```
pnpm exec tsc --noEmit          # whole project type-checks (generated + flows)
pnpm exec nest build            # stronger gate: catches decorator/DI-metadata issues tsc misses
```

Neither proves runtime boot (that needs Postgres + integration keys). If the
user's DB is up, `pnpm migration:generate src/database/migrations/Init` then
`pnpm migration:run`; otherwise tell them to run it when the DB is ready.
Report: endpoints created (CRUD per table + the flow endpoints implemented),
tables + relations, integrations wired, and every `// TODO(weave):` a subagent
left (missing column, unmodeled rule) pending the user's input.

## Rules

- The `.weave` file is canonical. Regenerate from it; don't drift the code away
  from it. Never hand-edit `src/generated/**` — change the `.weave` and re-apply.
- Review the schema (`weave/` docs) with the user before implementing flows —
  don't skip the review gate.
- A prototype is discovered before it is modelled — never author a `.weave`
  from a prototype without `weave/discovery/`.
- Pull the starter template and any feature templates on demand; never bundle
  them here.
- Prefer the starter's generators (`add:service`) over hand-writing entities,
  modules, controllers, or DTOs.
- Payments integration is out of scope for now.

## Reference

- Design spec: `docs/superpowers/specs/2026-08-16-weaver-design.md` in the
  backend-maker repo (full DSL and design history). Note: the Studio/mailbox
  review UI it describes was removed — schema review is now step 3, and
  regeneration is destructive on `src/generated/**` (not the older drift model).
- Weaver CLI commands: `weaver init [dir]` (clone the starter into `dir`, rename
  its remote to `starter`, `pnpm install`; `--ref`/`--repo`/`--no-install`),
  `weaver parse <file>` (AST JSON), `weaver dbml <file>`
  (DBML), `weaver apply <file> <targetDir>` (full generation; auto-inits an
  empty or missing `targetDir`),
  `weaver push <cloneDir>` (upload `weave/**` to prompt-studio — needs
  `STUDIO_URL`/`STUDIO_TOKEN`/`STUDIO_PROJECT` in env or a linked
  `.prompt-studio.json`; `apply` runs it for you when they resolve).
