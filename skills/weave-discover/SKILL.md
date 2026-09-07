---
name: weave-discover
description: Use BEFORE weave-author whenever the backend must serve an existing UI prototype — a vibecoded HTML file, a folder of pages, or a hosted URL with static/mock data. Trigger on "discover the prototype", "read the frontend and tell me what the backend needs", "build the backend for this HTML/URL", or when the weaver / weave-author skills are invoked and a prototype exists. Produces the knowledge base under weave/discovery/ that weave-author models from; does not write the .weave.
---

# weave-discover — prototype → knowledge base

The prototype is a **contract with the client**, not a sketch. Every screen,
button, dropdown value, badge, and mock record is a promise the backend must
keep. Your output is `weave/discovery/` — the **only** input `weave-author`
models from — so a feature missing here is a feature missing in production.

**You extract and classify. You never model.** Each row gets a `maps-to`
guess (table / field / enum / flow / guard / integration / crud / config /
implied); the schema is `weave-author`'s job.

## Why this skill exists

The last prototype-driven build modelled 85% of the entities and 50% of the
verbs, then paid for it with a `# PENDING FEATURES` banner and seven patch
migrations. The misses were systematic, not random — this skill exists to make
each one impossible:

| Miss | Cause | Counter here |
|---|---|---|
| Enum values the UI has, the data doesn't (`in_progress`) | modelled from sample rows | UI constants > data (merge rule 2) |
| Org settings, pipeline stages with win %, form mappings | looked "static" | config-as-data rows (`C-`) |
| 21 reports, 15 dashboard tiles, search, CSV export → zero endpoints | "read-only, not a feature" | every read surface is a `Q-` row → `flow GET` |
| void / cancel / reject / supersede-version / activate | buttons skimmed, not enumerated | one row per handler, audited by grep |
| No auth at all | prototype can't show it | implied `M-` rows, user-confirmed |
| `Refund` table with zero UI | speculation | `over-model` issue |

## Inputs

1. The prototype: a `.html` file, a directory of pages, or a URL (multi-page site).
2. Optional: seed/mock JSON (`*seed*.json`), a PRD, screenshots.
3. The target clone dir — the KB is committed at `<clone>/weave/discovery/`.
   Create it with `weaver init <clone-dir>` **before** writing the KB: the
   starter clone needs an empty directory, so a KB written into a bare dir
   first would block it.

## Output layout — `weave/discovery/`

| File | Content |
|---|---|
| `inventory.md` | shape, count baselines, region map, `## Audit` (zero-unmatched proof) |
| `kb.md` | `## Entities` (`E-`), `## Enums & state machines` (`N-`), `## Config` (`C-`), `## Roles` (`R-`), `## Integrations` (`I-`) |
| `features.md` | `## Screens` table, then one row per verb (`F-`), read surface (`Q-`), notification (`X-`), implied need (`M-`) |
| `issues.md` | every conflict / drift / dead / orphan / over-model / missing / ambiguous — each with a `decision:` |
| `raw/<region>.md`, `raw/site/` | per-reader harvest + mirrored pages (committed; the audit traces back to them) |
| `coverage.md` | **written by weave-author**, not here — proves every id above maps to a `.weave` construct |

## Process

### 1. Inventory — shell only, read nothing yet

Decide the shape:
- **file shape**: one or more local `.html` (+ `.js`) files.
- **site shape**: a URL. Run the mirror + crawl recipe (`references/harvest.md` §A)
  first — it fingerprints the host's fake-200 stub, crawls every `.html`/`.js`
  literal transitively (links hidden in JS included), then continue as file
  shape on `raw/site/`.

Run the inventory recipe (`references/harvest.md` §B). Write `inventory.md`:

```
shape: file | site        source: <path or URL>        seed: <path or none>
## Baselines                      # the self-audit checks against these
views/pages: 44   handlers: 296   const-arrays: 71   collections: 37   dialogs: 9   stub-buttons: 23
## Regions                        # every line of the source belongs to exactly one region
| region | lines | kind | reader | label |
| css | 42–5120 | style | skip | design tokens only |
| views-a | 5766–6500 | markup | r1 | dashboard, leads, pipeline, deal, proposals |
| js-data | 7329–7700 | data | r4 | seed(), enums, seq counters |
| registry | 23838–24167 | schema | r7 | embedded API registry (fast path, NOT enum truth) |
```

Regions: CSS (skip), screens grouped ≤2,500 lines, JS split by IIFE/module and
by clusters of `const` arrays, the seed/data block, every `<script src>` file,
and any embedded registry/schema object (highest-yield read — but it is the
prototype author's *summary*, never the truth for enums; the UI constants are).

If `wc -l` > 3,000 you cannot hold the file. The region map is what makes the
read parallel **and** complete — no region, no reader, no coverage.

### 2. Parallel reads — one subagent per region

Dispatch one reader per region, ≤5 concurrent. **opus** for JS logic, data,
registry, and shared-`.js` regions; **sonnet** for pure screen markup. Each
writes only `raw/<region>.md`. Copy everything between the markers verbatim,
then append the region's file + line range (or page list).

`⌜BRIEF⌟ ─────────────────────────────────────────────────────────────`

You are one reader in a prototype-discovery pass. Read ONLY your region:
`<file>` lines `<start>–<end>` (or the pages listed). **Read every line — do
not sample, do not skim markup by class name, do not stop at the first
example of a pattern.** Write `<clone>/weave/discovery/raw/<region>.md` and
nothing else.

Harvest every item class in `weaver/skills/weave-discover/references/harvest.md`
§C. For each item record: `what | evidence (file:line, handler, const name) |
maps-to guess`. Quote enum values, labels, and handler names **verbatim** as they
appear in code (case, spaces) — normalisation happens at merge, not here.

Non-negotiables:
- A button, menu entry, `onclick`, `alert()` stub, `showToast`, `dispatchEvent`,
  `<dialog>`, or drag-drop handler is a **FEATURE**. One row per handler or
  label. "misc buttons" is not an entry.
- A `const X = [...]`, `<select><option>`, badge/colour map, `data-*` attribute
  with a fixed value set, or a string compared in `if (x.status === '…')` is an
  **ENUM**. List all values.
- A mock record's keys are **FIELDS**; a key holding an array of objects is a
  **SUB-ENTITY** (record its keys too); a key ending in `Id`/`_id` or named like
  another collection is a **RELATION**; an array of ids is many-to-many.
- Tabs on a detail page, cards on a dashboard or report screen, filter/sort
  controls on a list, search boxes, and export buttons are **READ SURFACES** —
  one row each, with the filters/columns/metric named.
- Settings screens, `meta`/config objects, stage lists with attributes, scoring
  rules, form-field mappings, notification defaults are **CONFIG** — not static.
- Data never rendered, functions never called, buttons whose handler does not
  exist → `## Orphans`. These are intended-but-unbuilt features; record them.
- Anything you cannot classify → `## Unclear` with the evidence. Never drop it.
- Do NOT model, rename, merge, or judge. Do NOT touch any other `raw/` file.

`⌞BRIEF⌟ ─────────────────────────────────────────────────────────────`

For site shape add one reader for **all `.js` files together** (route
manifests, auth guards, role gating, runtime-injected DOM, custom events,
localStorage state machines) with this extra line: *"For each function: is it
called anywhere? For each data array: is it rendered anywhere? Uncalled or
unrendered → `## Orphans`."*

### 3. Merge — `raw/*` → `kb.md`, `features.md`, `issues.md`

Read every `raw/*.md` (one subagent per output file if `raw/` exceeds ~3k
lines). Apply these rules in order:

1. **One entity per real collection.** Candidates: seed keys, id-counter dicts
   (`seq`), registry keys, mock arrays. A counter with no collection
   (`propItem`, `menuLine`, `sched`) is a sub-entity stored as JSON → record
   under its parent, `maps-to: field json`, with the item shape. A collection
   with a zero counter and no screen (`refund`) → `issues.md` kind `over-model`.
2. **Enum precedence: UI constants > embedded registry > seed JSON > sample
   rows.** The enum is the union from the UI constant. Every source that
   disagrees is an `issues.md` `conflict`, severity `high` — it changes the schema.
3. **One canonical name per concept.** Every alias seen (Pin/Place/Spot,
   client/customer) is recorded on the row AND as a `drift` issue.
4. **Verbs.** A handler that changes a status, creates a downstream row, sends
   anything, or touches money → `kind: lifecycle|send`, `maps-to: flow`. Plain
   create/edit/delete/list → `crud`. Read-only aggregates (report card,
   dashboard tile, global search, CSV/PDF export, filtered list) → `Q-` row,
   `maps-to: flow GET /...` — **never `ui-only`**.
5. **Roles.** The permission matrix, any `canX = …` expression, any role-gated
   menu item → `R-` rows, `maps-to: table Role + guard`; quote the expression.
6. **Config-as-data** → `C-` rows, `maps-to: table <Setting>` or `field json`
   on an existing table. Never dropped as "static".
7. **Implied `M-` rows** — what the product needs but a static demo cannot show:
   login/logout/session/who-am-I/password reset; file storage behind any
   upload; PDF rendering behind print/download; email/SMS behind "send";
   webhooks behind "sync/test webhook"; scheduled jobs behind
   overdue/expiring/reminder; audit trail behind activity/history tabs;
   org/tenant boundary. Each starts `decision: PENDING`.
8. **Ids are stable.** Never renumber after the gate.
9. **Function index.** `features.md` ends with `## Function index` — one row per
   function / export / handler name in the source (`| name | file:line | serves |`)
   where `serves` is the `F-`/`Q-`/`S-` id it implements or `helper` /
   `dead`. Same for element ids of buttons and panels (`| id | page | serves |`).
   This is what lets the step-4 audit reach zero without padding rows.

**Row formats** (use exactly — `weave-author`'s coverage proof greps the ids):

```
### E-Deal   sources: seed.deals · PIPE screen · deal screen   maps-to: table Deal
| id | field | type | enum / rel | client-set? | evidence | maps-to |
|---|---|---|---|---|---|---|
| E-Deal.stage | stage | enum | N-PipelineStage | no (drag on board) | STAGES L7339; P2.moveDealStage | field managed |
| E-Deal.attendeeIds | attendeeIds | uuid[] | <-> User | yes | deal form L11xxx | rel <-> User[] |
| E-Deal.items | items | sub-entity[] {name, qty, unitPrice, taxable} | — | yes | seq.propItem | field json |
```
```
### N-EventStatus   maps-to: enum EventStatus
values: planning, confirmed, in_progress, completed, cancelled
sources: EV_STATUS L10522 (UI, 5) · registry events.e.status (4, no in_progress) → I-003
transitions: planning→confirmed (P2.confirmEvent) · →completed (P2.completeEventDialog, sets completedAt) · any→cancelled (P2.cancelEventDialog: cancelReason, cancelNote)
```
```
### C-PipelineStages   maps-to: table PipelineStage
rows: 7 stages × {name, order, winProbability %, colour}; editable ("+ Add stage" stub); source settings L6926–6940
```
```
| id | screen | feature | trigger | kind | entities | maps-to | evidence | decision |
| F-041 | invoice | Void invoice with reason | P2.voidInvoiceDialog → P2.voidInvoice | lifecycle | Invoice | flow VoidInvoice POST /invoices/:id/void | L15xxx | — |
| Q-007 | reports | Revenue by event type; date-range; CSV | P2.exportReportCSV | read | Event, Invoice | flow ReportRevenueByType GET /reports/revenue-by-type | L6790 | — |
| M-001 | — | Login / logout / current user | implied by users screen + resetPasswordDialog | implied | User | flow Login POST /auth/login; guard on every flow | L22xxx | PENDING |
```
`kind` ∈ crud · lifecycle · send · read · config · role · notify · integration ·
implied · ui-only. `maps-to` ∈ table · field · rel · enum · flow · guard ·
integration · crud (already generated) · none (only with a justifying issue).

```
## I-003  conflict  severity: high
what: Event status vocab — UI EV_STATUS has "In Progress"; registry and seed have 4 values without it.
evidence: L10522 · L23854 · crm-seed.json events[].status
options: a) enum gets in_progress (UI wins)  b) remove it from the UI
decision: PENDING
```
Kinds: `conflict` (two vocabularies for one thing) · `drift` (naming aliases) ·
`dead` (button/handler with no implementation) · `orphan` (data or renderer
never used) · `over-model` (collection with no UI) · `missing` (linked page or
feature absent) · `ambiguous` (duplicate versions, unclear canonical).
Severity: `high` changes tables/enums/flows · `med` naming/verb shape · `low`
cosmetic. Decisions: `PENDING` | `resolve: <option>` | `waive: <reason>` |
(implied only) `confirm` | `drop`.

### 4. Self-audit — grep-verify to zero

Every baseline item from `inventory.md` must appear in `kb.md` or
`features.md`. Run (file shape; adapt the greps for site shape — see
`references/harvest.md` §D):

```
F=<prototype.html>; K="weave/discovery/kb.md weave/discovery/features.md"
for v in $(grep -oE 'data-view="[^"]*"' $F | cut -d'"' -f2 | sort -u); do grep -qw "$v" $K || echo "UNMATCHED view $v"; done
for h in $(grep -oE 'onclick="[A-Za-z0-9_]+\.[A-Za-z0-9_]+' $F | cut -d'"' -f2 | grep -vE '^(document|event|window|this|this\.)' | sort -u); do grep -q "$h" $K || echo "UNMATCHED handler $h"; done
for c in $(grep -oE '^\s*const [A-Z][A-Z0-9_]+ *= *\[' $F | awk '{print $2}' | sort -u); do grep -q "$c" $K || echo "UNMATCHED const $c"; done
# if the app exposes a module export list (e.g. `const api = { name, name, … }` at the end of an IIFE), that list is the verb baseline — audit every name:
# for e in $(sed -n '<start>,<end>p' $F | grep -oE '\b[a-zA-Z0-9_]+\b' | sort -u); do grep -q "\b$e\b" $K || echo "UNMATCHED export $e"; done
for k in $(jq -r 'keys[]' <seed.json> 2>/dev/null || grep -oE '"[a-zA-Z0-9]+": *[0-9]+' $F | cut -d'"' -f2 | sort -u); do grep -qw "$k" $K || echo "UNMATCHED collection $k"; done   # seed keys, else seq keys
```

Any `UNMATCHED` line → send that item back to its region reader (or read it
yourself) and add it. Repeat until the loop prints nothing. Then append the
zero-counts under `## Audit` in `inventory.md`. **A KB that fails this audit is
not a KB** — do not proceed to the gate with an unmatched item.

### 5. The gate — every issue gets a decision

Run the **weave-decide** skill. It drafts a proposed decision for every `I-` and
`M-` row from a set of standing rules, clusters the genuine product calls into
≤12 questions, pushes the tree to the prompt-studio **Discovery Studio**, waits
while the user answers module by module, and writes the answers back into
`issues.md` / `features.md`.

**The studio is required** — it needs a linked project (`/prompt-studio:link`)
and a signed-in user (`/prompt-studio:login`). There is no chat fallback: a KB
this size (the CRM trial: 138 issues + 40 implied) cannot be gated in
conversation, and a gate walked in chat is a gate answered "yes".

The decision grammar is unchanged — `resolve: <option>` / `waive: <reason>`
(implied: `confirm` / `drop`) — and the answers land in the same row slots.
When weave-decide returns:

```
grep -cE 'decision: PENDING|\| *PENDING *\|' weave/discovery/*.md     # must print 0 for every file (block form AND table column)
```

Never write that marker in prose or headers — only in a decision slot — or the
gate count lies.

Do not call `weave-author`, do not summarise "remaining items", do not proceed
on a partial gate. If the user wants to defer, that IS a decision:
`waive: deferred — <why>`; `weave-author` records it under deferred.

### 6. Commit + handoff

```
git add weave/discovery && git commit -m "discovery: <prototype name>"
```

Report: N entities · N enums · N features (F/Q/X) · N implied confirmed ·
N issues resolved / N waived · the studio run URL
(`<studio-url>/discovery?p=<project-id>`) where the decisions live and the KB
renders. Then: run **weave-author in KB mode** — it must
produce `weave/discovery/coverage.md` proving every id maps to a `.weave`
construct or a recorded deferral.

## Rules

- Never model here — extract and classify only.
- Never drop an item because it "looks static", "is just a report", or "the
  client won't need it". If it is on the screen, it is in the KB.
- UI constants beat data. Sample rows show what happened; constants show what can.
- One row per button. One row per report card. One row per tab.
- Audit to zero. Gate to zero. Ids are stable.

## Red flags — stop, you are about to under-discover

- "I'll read a representative sample of the views."
- "The settings screen is static — nothing to model."
- "Reports are just queries, weave-author can add them later."
- "This `alert()` is a placeholder, skip it."
- "The seed only uses 4 statuses so the enum is 4."
- "I'll merge Pin and Place — they're obviously the same."
- "Two issues are still pending but they're minor; moving on."

All of these produced the last `PENDING FEATURES` banner. Go back to the step.
