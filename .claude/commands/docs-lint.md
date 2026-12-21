# /docs-lint: integrity check for the docs wiki

Run the script for anything a script can decide.

```bash
python3 .claude/scripts/docs-lint.py --root .
```

Catches: broken `[[links]]`, orphan pages, broken sources (`code:` paths),
missing frontmatter, citations past end of file, unfinished checklists,
**stale**, **unverified**.

### stale and unverified are different

| | Meaning | What to do |
|---|---|---|
| **stale** | the code this page points at **changed** | `/docs-sync` |
| **unverified** | freshness **cannot be decided** | a human has to read it |

Three ways a page becomes unverified:

1. **No `code:` sources.** Nothing to compare against, so staleness is not computable.
   History pages are like this, so it never fails the run
2. **All `code:` sources have disappeared**
3. **The sha moved past N code commits with no body change.** `verified_at` only says
   someone read the page. The larger N is, the more suspect

> A `verified_at` sha that is **not in the repository** (typo, rebase, force-push) is a
> **problem**.

## What the script cannot catch: read and judge these yourself

1. **Contradictions between pages:** the same fact stated differently
2. **Missing cross-references:** two pages covering one concept without linking
3. **Duplicated prose:** a lookup page and an exploratory page each carrying the same
   table. That breaks the single-source rule
4. **Prose that went stale without the code moving:** `verified_at` is current but the
   text no longer matches reality. A script cannot see this

## Reporting

Summarize the findings and **ask the user before fixing.** Do not auto-fix.
If it is clean, say so and stop.
