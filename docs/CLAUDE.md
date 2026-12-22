# Docs wiki contract

How to keep the pages in `docs/` current. [AGENTS.md](../AGENTS.md) holds the project's rules and takes precedence. Pages are written in **English** by a T1 or T2 model.

## Layout

| Path | Holds |
| --- | --- |
| `index.md` | The page list and reading order |
| `log.md` | One entry per change to the wiki, newest last |
| `*.md` | The pages |
| `adr/` | Decision records: one topic per page, with what the owner decided and why, numbered in order. AGENTS.md says when to write one. They follow the page format below, plus a `status` line; a record with no existing code to describe lists no `sources`. Each rule lives in the record for the feature it governs, and other pages link to it. A record lists cases only when the owner chose each one. Items still open are labeled Proposed or Undecided. |
| `research/` | Dated research records. They are history: keep them as written. The linter skips them. |

`data/` holds the research itself. [[DATA-MODEL]](DATA-MODEL.md) describes those files, so a new or changed data file needs no page of its own.

## Page format

```yaml
---
title: Page title
type: guide                        # guide, reference, or history
created: YYYY-MM-DD
updated: YYYY-MM-DD                # when the text last changed
sources:
  - code: lib/example.ts           # path from the repository root
verified_at: abc1234               # a commit on main the page was checked against
---
```

- List the code a page describes under `sources`. When that code changes, the page is reported as stale. Leave out `data/` files, which change on every research update.
- Move `verified_at` only after reading the page against its code. Use a commit on `main`, because a squash merge discards branch commits.
- Link a page as `[[SCORING]](SCORING.md)` where you want the linter to check the link. Every page needs one such link, and `index.md` provides it.
- Keep each fact on one page and link to it from the others.
- Write a trap as its own paragraph starting with `> ⚠️`: an order that matters, a setting that must stay, or a fix that looks wrong and is right. With the `llm-project-docs` plugin installed, Claude Code shows those paragraphs before it edits a file listed in the page's `sources`.
- Never record secret values. This repository is public.

## Commands

| Command | Use |
| --- | --- |
| `/docs-sync` | Update the pages whose code changed since `verified_at` |
| `/docs-lint` | Check links, sources, frontmatter, and stale pages |
| `/docs-query` | Answer a question from the docs |
| `/docs-status` | Show what is behind |

Other agents can run the linter directly: `python3 .claude/scripts/docs-lint.py --root .`

The linter is a copy from the `llm-project-docs` plugin with one local change: `DEFAULT_EXCLUDE_DIRS` also lists `research`. Make that change again after copying a newer version.

## This wiki grows as you work

docs-mode: grow

When you finish work in an area no page covers, add a short page for it or extend the nearest one. Leave areas you did not work in alone.

release-commands:
