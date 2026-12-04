---
name: scorch-release
description: Choose the next version number of Jussi's scorch game and write its CHANGELOG.md entry. Use whenever a scorch change is ready to commit, or when he asks for a version, a release or a changelog entry.
---

# SCORCH: version and changelog

Every change that reaches `main` and that a player can notice gets an entry in `CHANGELOG.md` and a new version. The game shows the changelog on the page "What's new" (`#/changelog`), the version under the ways to play on the front page, and in the top corner beside the connection light (a PR preview shows its commit hash there instead).

The versions are counted from 0.1.0, which is everything made before 4 December 2026. Older work is not split into versions afterwards.

## 1. Find out what changed

- On the device (read-only git): `git log --oneline <last release commit>..HEAD` and `git diff --stat`, plus the uncommitted changes of the batch in hand.
- Did the protocol change? Compare `PROTOCOL_VERSION` in `shared/protocol.ts` with `main`, and look at the diff of `shared/protocol.ts`.
- Sort the changes into what a player can notice and what they cannot (refactoring, tests, docs, tools, AGENTS.md). Only the first kind is released.

## 2. Choose the number (Jussi's rules)

| Bump            | When                                                                                                      |
| --------------- | --------------------------------------------------------------------------------------------------------- |
| **Major** x.0.0 | A feature that changes the game fundamentally, or the protocol becomes completely incompatible backwards. |
| **Minor** 1.x.0 | The protocol grows, so the game needs an updated client; or small new features and changes.               |
| **Patch** 1.0.x | Small fixes, and the protocol does not change.                                                            |

- **Before 1.0.0 the first number stays 0.** Version 1.0.0 is the game with the core of the original Scorched Earth done (see "Versions, and what is left for 1.0.0" in `docs/PLAN.md`), and only Jussi decides when that is. Until then what would be a major change is a minor one. Never propose 1.0.0 unasked; when the list in the plan looks done, say so and ask.
- Any change of `PROTOCOL_VERSION` is at least a minor.
- One pull request is one release: several changes merged together share it, and the biggest decides the number.
- Nothing a player can notice: no entry, no new version.
- After 1.0.0, when it is unclear whether a feature is "fundamental", propose minor and ask Jussi; do not choose major alone.

## 3. Write the entry

Add the release at the top of the list in `CHANGELOG.md` (under the introduction), in exactly this form. `client/changelog.ts` parses it, so the form matters:

```
## 0.2.0 – 2026-12-24

### Added

- One line for each thing.

### Changed

### Fixed
```

- Heading: `## <version> – <date>`, with an en dash (–) and the date of the merge as YYYY-MM-DD (use today's date; check it with `date`).
- Groups: `Added`, `Changed`, `Fixed`, `Removed`, in that order, and only those with something in them.
- An entry is one line of plain text in English: no links, no nested lists, no bold. Backticks are stripped on the page.
- Write for a player: what can be seen or done, not how it was made. "A Nuke that lands below a tank damages it with its full blast again", not "Remove the at.y > tank.y clause".
- Use the game's own names with their capitals (Baby Nuke, Mag Deflector, Hot Napalm), and the plain, short sentences of the entries already there.
- Say when a release needs the server and the client deployed together only in the report to Jussi, not in the entry.
- When the change finishes something in "What is left for 1.0.0" or "To do next" of `docs/PLAN.md`, update the plan in the same batch.

## 4. Set the version

The same number goes in three places:

- `package.json` → `"version"`
- `package-lock.json` → `"version"` at the top, and `packages[""].version` just below it

Edit them by hand, and replace only the first two matches at the top of the lock file: a dependency further down can have the same version number. Do not run `npm version`, which would also try to commit and tag.

## 5. Check

`client/changelog.test.ts` fails when the newest release of the changelog, `package.json` and `package-lock.json` differ, when the releases are not from the newest to the oldest, or when a group is empty or has an unknown name. Run the four checks (`npm run lint`, `npm run format`, `npm run typecheck`, `npm test`), then deliver with the `scorch-workspace` skill.

## 6. Report

Tell Jussi in Finnish the number chosen and why (which rule), and give the commit message. Jussi makes the commit, and any git tag, himself.
