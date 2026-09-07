---
name: weave-decide
description: Use when a weave-discover knowledge base carries more decisions than a chat gate can hold — dozens of `I-` issue blocks and `M-` implied rows still unanswered — and the user must answer them in the prompt-studio Discovery Studio instead. Trigger on "gate the discovery", "send the decisions to the studio", "open the discovery studio", or automatically when weave-discover reaches step 5. Requires a linked prompt-studio project; there is no chat fallback.
---

# weave-decide — knowledge base → answered question tree

`weave-discover` step 4 leaves a KB with one unanswered slot per issue and per
implied row (the CRM trial: 138 `I-` + 40 `M-` = 178). Walking 178 rows in chat
does not work — the user loses the thread by row 20 and answers the rest "yes".

This skill turns those rows into a **question tree organised by module, roots
first**, pushes it to the Discovery Studio, waits while the user answers, and
writes the answers back into the KB. **You propose; the user decides** — every
row gets a confident engineering default derived from a standing rule, and only
genuine product/scope calls are marked for the user.

**Studio required.** No chat fallback, no partial gate, no "I'll assume the
defaults". The gate closes when `discovery_writeback` reports zero remaining.

## Inputs / outputs

| | |
|---|---|
| in | `weave/discovery/{issues.md,features.md,kb.md}` — audited, gate open |
| scratch | `weave/discovery/raw/_decisions-proposed.md` — the draft you reason in (never pushed) |
| out | `weave/discovery/questions.json` — the run payload |
| out | `weave/discovery/.run-id` — local run state (resume marker) |
| out | the same `issues.md` / `features.md`, every decision slot filled |

## Process

### 0. Preflight — linked, signed in, or resume

```
mcp: sync_status
```

- not linked → tell the user to run `/prompt-studio:link` and stop.
- not signed in → tell the user to run `/prompt-studio:login` and stop.
- `weave/discovery/.run-id` exists → a run is already open: **skip to step 8**.

Never continue in chat because the studio is unreachable. Fix the link.

### 1. Standing rules → `RULE` items

Write the batch rules you are about to apply to every row into
`raw/_decisions-proposed.md` as `R1…Rn` (the CRM trial used 13). A rule is a
one-sentence statement a reader can disagree with:

```
| rule | statement |
| **R1** | **Enum conflicts: the UI constant set wins** (merge rule 2), over the registry and over the seed. A registry value the UI never shows is dropped; a UI value the registry lacks is added. |
| **R2** | **Derived vs stored.** A status no handler writes is `computed`; a status a handler writes is `managed`. |
```

Each `Rn` becomes one item: `family: "RULE"`, `key: "R1"`, `modules: ["Rules"]`,
`severity: null`, two options `accept` / `reject`, `proposed_key: "accept"`,
`needs_user: false`, `depends_on: []`. Rules are roots — the user accepting all
rules in one click is what makes the other 170 rows cheap.

### 2. Per `I-` / `M-` row → a proposed decision

For every `I-` block in `issues.md` and every `M-` row in `features.md`, write
one draft line: the proposed decision **in gate grammar**, the rule it came
from, and whether it is a product call.

```
| id | kind | sev | proposed decision | rationale (≤1 line) | needs-user? |
| I-001 | conflict | high | `resolve: a) UI wins — 5 values plus a real Start event transition` | R1; adds `flow StartEvent POST /events/:id/start` so `in_progress` has a writer | no |
| I-013 | conflict | high | `resolve: a) three related enums joined by an editable mapping table` | product call: one shared vocabulary or three related ones — see Q2 | **yes** |
| M-001 | implied | high | `confirm` | R13: `flow Login` + `flow Me` + JWT guard; no Session table | no |
| M-016 | implied | high | `drop` | scope call: single-org deployment, no `orgId` on every table — see Q6 | **yes** |
```

Gate grammar — the decision string written back into the KB row:

| family | allowed | notes |
|---|---|---|
| `ISSUE` (`I-`) | `resolve: <option>` · `waive: <reason>` | the option text must match one from the block's `options:` line |
| `M` (`M-`) | `confirm` · `drop` | plus `waive: deferred — <why>` when the user defers |
| `RULE` | `accept` · `reject` | |
| `QUESTION` | the chosen option's `decision` text | step 9 re-checks its members against it |

`needs_user: true` **only** for a product or scope call — a decision no rule can
settle because it changes what the product is (build refunds or not, one comment
system or two, multi-tenant or single-org). An engineering call with a rule
behind it is `needs_user: false` with a proposed default, however high its
severity. Roughly 1 in 10 rows earns `needs_user`.

### 3. Cluster the `needs_user` rows into `Q1…Qn`

Group every `needs_user` row under the question it actually asks. **≤12
questions** — if you have more, you are asking about rows, not about the
product. Each question carries options, a **recommended default marked ✅**, and
the member ids it decides:

```
**Q6 — Multi-tenant or single-org** *(I-108, M-016)*
No tenant key exists anywhere; roles and settings are global singletons.
- **a) Single-org: one `Organisation` settings row. No `orgId` column, no tenant guard.** ✅
- b) Multi-tenant now: `orgId` on every table + a tenant guard on every flow — it cannot be retrofitted cheaply later.
```

The question becomes a `QUESTION` item (`key: "Q6"`, `needs_user: true`,
`depends_on: []`). Its members keep their own items, stay `needs_user: true`,
gain `depends_on: ["Q6"]`, and carry the proposed decision that matches the
question's **recommended** option. Step 9 flags them for re-check if the user
answers the question another way — it never overwrites them.

### 4. Modules — the tag set

`modules[]` is how the studio groups the tree. Derive it, don't invent it:

1. Collect the `E-` / `N-` / `C-` ids named on the row's `evidence:` line (for
   `M-` rows: the `entities` column).
2. `N-<X>Status` / `N-<X>Type` / `N-<X>Reason` → entity `X`.
3. Map each entity through the fixed map in
   `references/modules.md` (CRM: Sales/Leads · Deals/Pipeline ·
   Proposals/Contracts · Events/Calendar · Operations · Finance · Comms ·
   Reports · Admin/Settings · Auth/Platform).
4. No ids on the evidence line → scan the `what:` text for entity names.
5. Still empty → `["Auth/Platform"]` (cross-cutting: auth, tenancy, numbering,
   audit, concurrency).

A row may carry more than one module. Rules are always `["Rules"]`.

### 5. Roots and `depends_on`

**Roots** (`depends_on: []`, answered first, pinned in the studio rail):

- every `RULE` and every `QUESTION`;
- the designated foundational topics, whatever their ids: tenancy, the
  event-type vocabulary, the pipeline-stage table, auth, derived-vs-stored,
  deposits, the polymorphic target set, versioning. These decide the shape of
  everything downstream — a row that contradicts one of them is unanswerable
  until it is settled.

**`depends_on`** for every other item = its owning `Q` (if it has one) + the
ids its proposed decision or rationale references (`R1`, `I-020`, `M-009`).
Then:

```
topo-sort the graph; drop any edge that points backwards (a cycle or a
forward reference) — a dropped edge is never an error, it just un-blocks a row.
position = topo order, then severity (high, med, low), then id.
```

`position` is a dense integer sequence over the run; the studio orders by it inside each module.

### 6. Write `weave/discovery/questions.json`

Exact shape (the studio validates it; ≤5000 items):

```json
{
  "label": "my-crm discovery — 138 issues + 40 implied",
  "source": "weave/discovery",
  "items": [
    {
      "key": "I-013",
      "family": "ISSUE",
      "kind": "conflict",
      "severity": "high",
      "title": "Event-type / deal-type / customer-segment vocabulary",
      "body": "what: three 8-value event-type lists disagree…\nevidence: js-b L10522 · REG L23854\noptions: a) three related enums  b) one 9-value union",
      "modules": ["Events/Calendar", "Deals/Pipeline"],
      "options": [
        { "key": "a", "label": "Three related enums joined by a mapping table",
          "consequence": "an unmapped value fails loudly",
          "decision": "resolve: a) three related enums joined by an editable mapping table" },
        { "key": "b", "label": "One 9-value union enum",
          "consequence": "a deal can be typed with a value no event uses",
          "decision": "resolve: b) one 9-value union enum" }
      ],
      "proposed": "resolve: a) three related enums joined by an editable mapping table",
      "proposed_key": "a",
      "needs_user": true,
      "depends_on": ["Q2", "R1"],
      "position": 41
    }
  ]
}
```

- `key` — the KB id verbatim (`R1`, `Q6`, `I-108`, `M-016`), unique per run.
  This is what `discovery_writeback` greps for; never renumber.
- `family` — `RULE` · `QUESTION` · `ISSUE` · `M`.
- `kind` / `severity` — copied from the KB block (`severity: null` for rules and
  questions).
- `title` ≤300 chars, no newlines. `body` is markdown — the block's `what:`,
  `evidence:` and `options:` lines, or the `M-` row's feature cell.
- `options[].decision` is the **exact gate-grammar string** written into the KB
  when that option wins. `proposed` must equal the `decision` of
  `proposed_key`'s option; `proposed: null` is allowed only when no default is
  defensible (rare — it forces the user to type one).
- **Escape every `|` as `¦`** in `title`, `body`, `label`, `consequence` and
  `decision`. Decisions land back inside markdown table cells; a raw pipe
  breaks the row and the gate grep with it.

### 7. Push the run and the docs

```
mcp: discovery_push_run   { questions_path: "weave/discovery/questions.json" }
mcp: discovery_push_docs  { dir: "<clone-dir>" }
```

`discovery_push_run` writes `weave/discovery/.run-id` and returns the run id and
the studio URL. `discovery_push_docs` uploads `weave/**` (inventory, kb,
features, issues, `flow-*.mmd`, `integrations.mmd`, `project.weave`) so the
studio's right-hand tabs have something to render, and merges `weave/schema.flow`
into the project doc if it exists — that is what puts the schema on the Data
canvas.

Then tell the user, in one line, where to go:

```
Answer the decisions here: <studio-url>/discovery?p=<project-id>
Roots first (the standing rules take one click), then per module. I'll wait.
```

### 8. Wait — poll, report progress, don't nag

```
mcp: discovery_wait { timeout_seconds: 300 }
```

`run_id` defaults to `weave/discovery/.run-id` on every `discovery_*` tool
(`wait`, `status`, `list_items`, `answer`, `accept_defaults`, `answers`,
`writeback`) — pass it only to address an older run.

Loop until the status comes back `done: true`, at most 24 times (2 hours). After
each call report one line: roots still unanswered, then module counts —
`Roots 3/11 · Finance 12/19 · Comms 8/8 · needs-user 4/18`. Use
`discovery_status` if you need the table on its own, `discovery_list_items`
(`module` / `unanswered` filters) to see what is holding it up.

Still not `done` after 2 hours: report where it stands and stop. Do not
writeback a partial run.

If the user would rather dictate an answer in chat than click, that is fine —
`discovery_answer { key, decision, choice_key?, note? }` for one,
`discovery_accept_defaults { all_rules: true }` or `{ module: "Comms" }` for a
batch. What is not fine is you deciding a `needs_user` row on their behalf.

### 9. Check, write back, gate, commit

1. **Flag the stale dependents — report only, never re-answer.**
   `discovery_answers` → find every item whose root (its `depends_on` `Q`) was
   answered against a **non-recommended** option while the item's own answer
   still equals its `proposed` default. Print them:

```
re-check in the studio: I-018, I-020, M-038   (Q3, Q4 answered off-default)
```

   Do **not** call `discovery_answer` to "fix" them. These are answered
   `needs_user` items; the user may have meant it. The studio already warns on
   the same condition, and the gate already requires every item answered — this
   line just makes sure the user sees it before the KB is written.
2. **Write back.**

```
mcp: discovery_writeback { dir: "<clone-dir>" }
```

   It fills every decision slot in `issues.md` / `features.md` and re-pushes
   both. It reports the remaining unanswered count — it must be 0.

3. **Gate.** Prove it locally too; this is the same grep `weave-author` runs:

```
grep -cE 'decision: PENDING|\| *PENDING *\|' weave/discovery/*.md     # 0 for every file
```

4. **Commit.**

```
git add weave/discovery && git commit -m "discovery: decisions"
```

Report: N rules accepted · N questions answered · N issues resolved / waived ·
N implied confirmed / dropped · the run URL. Then hand back to `weave-discover`
step 6, which hands off to `weave-author` in KB mode.

## Rules

- Ids are stable. `key` is the KB id; never renumber, never re-key between runs.
- Every non-`needs_user` row carries a proposed default and the rule that
  produced it. A default with no rule behind it is a guess wearing a suit.
- `needs_user` is for product and scope calls only — never for "this one is
  high severity so the user should look".
- ≤12 questions. Cluster harder; don't split a question per row.
- Answers come from the studio (or the user's own words). You never answer a
  `needs_user` item yourself.
- Escape `|` as `¦` everywhere. Never write the literal decision-slot text in
  prose or a header — the gate count is a grep, and it will believe you.

## Red flags — stop

- "The studio isn't linked, I'll gate this in chat."
- "178 rows is a lot; I'll ask about the 46 high ones and default the rest
  silently."
- "This is a big schema call, I'll mark it `needs_user`" — for the twentieth row.
- "The user picked option b on Q4; I'll re-answer its member rows for them."
- "`discovery_writeback` says 3 remaining, but they're minor."

## References

- `references/modules.md` — the entity→module map and the derivation examples.
- `references/rest.md` — the same steps as plain `curl` + `STUDIO_TOKEN`, for CI.
