# harvest.md — recipes + the extraction checklist

Every recipe here was run against a 25k-line single-file SPA and a 39-page
hosted site before it was written down. Adapt the paths; keep the intent.

## §A Site shape — mirror, crawl, fingerprint stubs

Hosts often answer **HTTP 200** with a login-redirect stub for missing pages.
Never trust status codes; fingerprint by byte size of a deliberately bogus URL.

```
mkdir -p weave/discovery/raw/site && cd weave/discovery/raw/site
B=https://<host>                                   # no trailing slash
STUB=$(curl -s $B/__weave_missing__.html | wc -c)  # size of the "not found" body
curl -s -o <entry>.html $B/<entry>.html
for i in 1 2 3 4 5 6; do n=0
  for u in $(cat *.html *.js 2>/dev/null | sed -E 's#(https?:)?//[^"'"'"' )]+##g' | grep -oE '[A-Za-z0-9_./-]+\.(html|js)' | sort -u); do   # strip CDN/absolute URLs first
    f=$(basename $u); [ -f "$f" ] || [ -f "$f.stub" ] || { curl -s -o "$f" "$B/$u"; n=1; [ $(wc -c <"$f") = "$STUB" ] && mv "$f" "$f.stub"; }
  done; [ $n = 0 ] && break; done
echo "pages: $(ls *.html | wc -l)  js: $(ls *.js | wc -l)  stubs: $(ls *.stub 2>/dev/null | wc -l)"; ls *.stub
# pages referenced ONLY from JS (hidden routes — auth screens, redirects, manifests):
comm -13 <(grep -ohE 'href="[^"]*\.html' *.html | cut -d'"' -f2 | xargs -n1 basename | sort -u) <(grep -ohE '[A-Za-z0-9_-]+\.html' *.js | sort -u)
```

Then in `inventory.md`:
- every `*.stub` → a `missing` issue (someone linked it, nobody built it);
- every JS-only page → flag as hidden route; it still gets a reader;
- near-duplicate pages (same `<title>`, e.g. `home.html` vs `home-tailwind.html`)
  → an `ambiguous` issue: which is canonical?
- query-param variants (`?mode=select&return=add-pin`, `?method=manual`) are
  distinct screen modes — list them under the page.

Continue with §B on `raw/site/*.html` + `*.js` (one region per page, one for
all JS together).

## §B File shape — inventory recipe (read-only)

```
F=<file.html>; wc -lc $F
grep -nE '^\s*</?(script|style)' $F                                        # block boundaries; the <style> block is skipped
grep -nE '<section[^>]*data-view="' $F | sed -E 's/^([0-9]+):.*data-view="([^"]*)".*/\1 \2/'   # screens + lines
grep -oE 'data-view="[^"]*"' $F | sort -u | wc -l                          # BASELINE views
grep -oE 'onclick="[A-Za-z0-9_]+\.[A-Za-z0-9_]+' $F | cut -d'"' -f2 | grep -vE '^(document|event|window|this)\.' | sort -u | wc -l   # BASELINE handlers (drop DOM-API calls)
grep -nE '^\s*const [A-Z][A-Z0-9_]+ *= *\[' $F                             # BASELINE const arrays = enums (+ their lines = region hints)
grep -nE '(const|let|var) +[A-Za-z_]+ *= *\(\(\) *=>' $F                   # IIFE modules → JS region boundaries
grep -nE '\bseq *[:=] *\{' $F                                              # id-counter dict = collection + sub-entity list
grep -nE '"[a-zA-Z]+":\{"p":' $F | cut -c1-80                              # embedded API registry (fast path; NOT enum truth)
grep -nE 'role="dialog"|<dialog|data-drawer|id="modal' $F                  # overlays
grep -cE 'alert\(|showToast\(|toast\('  $F                                 # stub / simulated actions = unbuilt features
grep -nE 'fetch\(|localStorage|sessionStorage|dispatchEvent' $F            # client state machines, cross-file events
grep -cE '<select|<option' $F                                              # enum sources in markup
grep -nE 'TABS *= *\[|const tabs *= *\[' $F                                # detail-page tabs = sub-features
grep -nE 'href="[^"]*\.html|<script src' $F                                # site-shape hints inside a file
grep -nE 'SCORE|RULES|PERM_|NOTIF_|_TIMING|DEFAULTS' $F                     # config-as-data hot spots
[ -f <seed.json> ] && jq -r 'keys[]' <seed.json>                           # BASELINE collections (or the seq keys above)
```

Write the baselines into `inventory.md ## Baselines` verbatim — the self-audit
(SKILL.md step 4) is a diff against them.

## §C The extraction checklist — what every reader harvests

Each item class below is a section in `raw/<region>.md`. Empty section =
write "none in this region", never omit the heading.

```
1. Screens & routes — every data-view / page / hash route / ?query-param mode
   (`?mode=select&return=…` is a distinct mode). Title, tabs, drawers, modals,
   `hidden` blocks (hidden ≠ absent — it is a state the UI reaches).
2. Navigation — sidebar/navbar arrays (the route manifest often lives ONLY in
   navbar.js), badge counts (record the number AND what data it should count —
   a mismatch is an issue), "Soon"/disabled items, role-gated entries.
3. Entities & fields — from mock arrays, registry objects, form inputs
   (`name=`/`id=` on inputs are fields), table columns. Type from the value
   (ISO string = date, number, bool, array-of-objects = sub-entity). Note which
   fields a form lets the user set vs which only appear in display —
   display-only = generated / computed / managed candidate.
4. Enums — `const X = [...]`, `<option>`s, badge/colour maps, `data-status`
   attrs, string literals compared in `if (x.status === '…')`. Verbatim values,
   in source order, with the const/line they came from.
5. Verbs — every onclick / handler / button / menu item / context-menu entry /
   drag-drop / custom event. Classify: crud | lifecycle (status change,
   version-supersede, void, cancel, reject, complete, approve, activate /
   deactivate, reset, duplicate, convert-to) | send (email / sms / print / pdf /
   export) | navigate-only. `alert()` / toast-only handlers = stub of an intended
   feature — record as `stub`.
6. Relations — `*Id` keys, nested arrays, cross-screen opens
   (`openCustomer(deal.customerId)`), selects populated from another
   collection, id arrays (= many-to-many), translation tables between two
   vocabularies (`DEAL_TO_EVENT_TYPE`) — those are conflicts, too.
7. Roles & permissions — permission-matrix screens (module × action grid),
   `canEdit = isOwner || role==='…'` expressions, `if (user.role…)`, gated
   buttons, auth guards / redirects. Role names + every gating expression verbatim.
8. State machines — for every status enum: which handler moves which value to
   which; timestamps set on transition (`sentAt`, `voidedAt`); version chains
   (v1 → superseded → v2, and whether numbers are per-version or global).
   Include localStorage-driven ones (FREE → TRIAL_ACTIVE → TRIAL_EXPIRED → PRO).
9. Config / settings — settings screens (each field), `meta` objects, stage
   lists with attributes (probability %, colour, order), scoring rules, form →
   field mappings, brand/theme tokens, notification defaults + per-user
   overrides, default terms / payment-instruction text, sequence formats.
10. Integrations — email, SMS, push, file upload/download, PDF/print, maps
    (mapbox / google), calendar, payment, webhook, analytics, every external
    `<script src>` and any hard-coded API key (flag it; never reuse it).
11. Read surfaces — every list (filters, sorts, columns, pagination, search
    box), every report card (name, metric, grouping, date range), every
    dashboard tile, global search (which entities), CSV/PDF export. One row each.
12. Notifications — event × channel × timing matrices, in-app bell items,
    reminder rules, mention handling, unread state.
13. Orphans & dead code — data arrays never rendered, functions never called,
    buttons whose handler doesn't exist, `<option>`s no code reads, pages linked
    but missing. These are intended-but-unbuilt features: record, don't discard.
14. Implied — what the product needs that a static demo cannot show: login /
    session / password reset / who-am-I, file storage behind uploads, PDF
    rendering behind print/download, scheduled jobs behind "overdue / expiring /
    reminder", audit trail behind activity/history tabs, multi-tenant boundary.
```

## §D Self-audit greps — site shape

```
S=weave/discovery/raw/site; K="weave/discovery/kb.md weave/discovery/features.md"
for p in $S/*.html; do grep -q "$(basename $p)" $K || echo "UNMATCHED page $(basename $p)"; done
for p in $S/*.stub; do grep -q "$(basename $p .stub)" weave/discovery/issues.md || echo "UNMATCHED stub $p"; done
for f in $(grep -ohE 'function +[A-Za-z0-9_]+|const +[A-Za-z0-9_]+ *= *(async *)?\(' $S/*.js | awk '{print $2}' | tr -d '=(' | sort -u); do grep -q "$f" $K weave/discovery/issues.md || echo "UNMATCHED fn $f"; done
for i in $(grep -ohE 'id="[A-Za-z0-9_-]+(Modal|Panel|Menu|Dialog|Btn|Button)"' $S/*.html | cut -d'"' -f2 | sort -u); do grep -q "$i" $K weave/discovery/issues.md || echo "UNMATCHED element $i"; done
```
