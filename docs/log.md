# Wiki log

One entry per change to the wiki, newest last. Correct an earlier entry by adding a new one.

## 2026-12-21: started in grow mode

- Added `index.md`, `CLAUDE.md`, this log, the `/docs-*` commands, and the linter.
- Added frontmatter to the 13 existing pages in place. Their names, headings, and links are unchanged.
- Turned one existing warning each in `ARCHITECTURE.md` and `IMAGERY.md` into a trap paragraph.
- Left `docs/research/` out of the wiki as dated history.

## 2026-12-21: data typing and stocking species

- [[DATA-MODEL]](DATA-MODEL.md): stocking species are stored in lowercase in the spelling the filter shows. Legacy fields are now typed, and a test rejects untyped keys. `waterSpeedBasis` also allows `unknown`.
- [[SCORING]](SCORING.md): the two retired-score archives are described as not kept, with no file names.
- [[ARCHITECTURE]](ARCHITECTURE.md): read against the sign-in page change in #11. The text still holds, so only `verified_at` moved.
