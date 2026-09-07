# rest.md — the same nine steps without MCP

For CI, for a shell without the MCP server, and for `weaver push`. Same backend
routes the MCP tools call; the MCP path is preferred interactively because it
resolves the project from the link file and prints friendlier errors.

## Environment

```
export STUDIO_URL=https://studio.example.com      # no trailing slash
export STUDIO_PROJECT=<project-id>                # or let weaver read .prompt-studio.json
export STUDIO_TOKEN=pst_...                       # personal API token
API="$STUDIO_URL/api/v1/projects/$STUDIO_PROJECT/discovery"
AUTH="Authorization: Bearer $STUDIO_TOKEN"
```

Every response is wrapped: `{success, status_code, message, data, errors}`. The
payload is always under `.data` — so `jq .data.id`, `jq '.data[]'`, never `jq .id`.

Mint the token once, in the studio's account menu → **API tokens**, or:

```
curl -sX POST "$STUDIO_URL/api/v1/users/me/tokens" -H "$AUTH" \
  -H 'content-type: application/json' -d '{"name":"ci"}' | jq -r .data.token   # shown once
```

MCP equivalents: `create_api_token` / `list_api_tokens` / `revoke_api_token`,
CLI `prompt-studio-mcp token create <name>`.

## 7. Push the run and the docs

```
RUN=$(curl -sX POST "$API/runs" -H "$AUTH" -H 'content-type: application/json' \
  --data-binary @weave/discovery/questions.json | jq -r .data.id)
echo "$RUN" > weave/discovery/.run-id
echo "$STUDIO_URL/discovery?p=$STUDIO_PROJECT"
```

Docs (one PUT per file, `kind` ∈ `md|dbml|mermaid|weave|json|flow`, ≤4 MB):

```
jq -n --arg b "$(cat weave/discovery/issues.md)" '{kind:"md", body:$b}' \
  | curl -sX PUT "$API/artifacts/discovery/issues.md" -H "$AUTH" -H 'content-type: application/json' --data-binary @-
```

In practice don't hand-roll the loop — `weaver push <clone-dir>` walks
`weave/**`, skips `discovery/raw/**`, `questions.json` and `.run-id`, maps the
extension to `kind`, and PUTs each file. `weaver apply` pushes automatically
when `STUDIO_URL`/`STUDIO_TOKEN` resolve. Neither does the `schema.flow` → Data
canvas merge; that is `discovery_push_docs` only.

## 8. Wait

```
until curl -s "$API/runs/$RUN" -H "$AUTH" | jq -e '.data.done == true' >/dev/null; do
  curl -s "$API/runs/$RUN" -H "$AUTH" | jq -c '.data.progress | {answered, total, needs_user_answered, needs_user}'
  sleep 15
done
```

What is still open:

```
curl -s "$API/runs/$RUN/items?unanswered=true&needs_user=true" -H "$AUTH" | jq -r '.data[] | "\(.key)  \(.title)"'
```

Filters: `module`, `family`, `needs_user`, `unanswered`. Unpaginated.

## 8b. Answering from the shell

The answer route takes the **item id**, not the KB key — look it up first:

```
ID=$(curl -s "$API/runs/$RUN/items" -H "$AUTH" | jq -r '.data[] | select(.key=="I-018") | .id')
curl -sX POST "$API/runs/$RUN/items/$ID/answer" -H "$AUTH" -H 'content-type: application/json' \
  -d '{"decision":"resolve: b) keep both as DealDiscussion and Comment","choice_key":"b","note":"per Q3"}'
```

Bulk-accept the proposed defaults (skips items with no `proposed`):

```
IDS=$(curl -s "$API/runs/$RUN/items?family=RULE" -H "$AUTH" | jq -c '[.data[].id]')
curl -sX POST "$API/runs/$RUN/answers/bulk" -H "$AUTH" -H 'content-type: application/json' \
  -d "{\"item_ids\":$IDS}"        # -> .data = {accepted, skipped[]}
```

Answers are append-only; the latest one for an item wins.

## 9. Write back

There is no writeback route — it is a local edit. Pull the answers, splice each
`decision` into its KB row by `key`, then push the two files back:

```
curl -s "$API/runs/$RUN/answers" -H "$AUTH" | jq -r '.data[] | [.key, .decision] | @tsv'
# ... edit weave/discovery/issues.md + features.md ...
grep -cE 'decision: PENDING|\| *PENDING *\|' weave/discovery/*.md     # 0 for every file
weaver push <clone-dir>
```

`|` in a decision must be written `¦` before it enters a markdown table cell.

## Errors

`401` — token missing, wrong or revoked. `404` on every route — you are not a
member of that project (membership is checked before existence). `403` on a
POST/PUT — you have Viewer, not Editor. `422`/`ARTIFACT_TOO_LARGE` — the file
is over 4 MB (it is a ValidationError, not a transport limit); it does not
belong in `weave/`.
