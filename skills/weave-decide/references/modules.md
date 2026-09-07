# modules.md — entity → module map

`modules[]` groups the question tree in the studio's rail. It is a **tag set,
not a taxonomy**: a row that touches two areas carries both, and the only cost
of a wrong tag is the user scrolling.

## Derivation, in order

1. Take the `E-` / `N-` / `C-` ids named on the row's `evidence:` line. For an
   `M-` row take the `entities` column instead (`Proposal, Invoice, Payment`).
2. Normalise enum ids to their entity: strip the trailing role word —
   `N-EventStatus` → `Event`, `N-DealType` → `Deal`, `N-CancelReason` → `Cancel`
   → no entity → drop and continue. `C-PipelineStages` → `PipelineStage`.
3. Map each entity through the table below. Dedupe.
4. Nothing matched → scan the block's `what:` prose for any entity name in the
   map and use the first two hits.
5. Still empty → `["Auth/Platform"]`. That is where the cross-cutting rows live
   (identity, tenancy, numbering, audit, concurrency, sync, ids).

Rules are always `["Rules"]`; questions carry the union of their members'
modules.

## CRM map (the trial's 10 modules)

| module | entities |
|---|---|
| Sales/Leads | Lead, Customer, Contact, Note, Task, Activity, Call, FollowUp, Comment |
| Deals/Pipeline | Deal, Discussion, PipelineStage |
| Proposals/Contracts | Proposal, Contract, CatalogItem, Menu, MenuItem, Allergen, DietaryRequirement, Document |
| Events/Calendar | Event, Venue, Hold, Beo |
| Operations | StaffPlan, StaffAssignment, Checklist, AllergenReview |
| Finance | Invoice, Payment, Reminder, Refund |
| Comms | Email, EmailTemplate, Notification |
| Reports | report / dashboard `Q-` surfaces, Period, ReportSegment, ReportChannel, AgeBucket |
| Admin/Settings | Role, Master, User, every `C-` settings row |
| Auth/Platform | User (identity side), Session, tenancy, numbering, audit, concurrency, sync |

`User` deliberately appears twice — an account-management row is
`Admin/Settings`, a login/session row is `Auth/Platform`. Tag both when the row
is about neither in particular.

## Another domain

Rebuild the table from the KB's own `## Entities` section: group the `E-` ids by
the screen region they came from (`inventory.md` `## Regions` already did most
of this work), name each group after the screen group, and keep
`Auth/Platform` + `Admin/Settings` as the two fixed cross-cutting buckets.
8–12 modules is the useful range: fewer and the rail stops helping, more and
every module is a handful of rows.
