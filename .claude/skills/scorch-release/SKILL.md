---
name: scorch-release
description: Choose the next version number of Jussi's scorch game and write its changelog entry, for the web game (CHANGELOG.md) and the game in Godot (godot/CHANGELOG.md). Use whenever a scorch change is ready to commit, or when he asks for a version, a release or a changelog entry.
---

# SCORCH: version and changelog

There are two games, each with a version and a changelog of its own (see "Versions and the changelogs" in `AGENTS.md`): the web game, with the application that packs it (`package.json`, `CHANGELOG.md`), and the game in Godot (`godot/project.godot`, `godot/CHANGELOG.md`). A pull request to `main` raises the version of each game that it changes. A change of `shared/` or `server/rooms.ts` raises both; one of only the site, the rest of the backend, tests, docs, tools or workflows raises neither, and has no release.

**Ask which ones first:** `npm run check:version` (after `git fetch origin main`, on committed changes) tells what the branch has to raise. When it is nothing, stop here.

The versions of `main` are those in its files; no tag stores them. The web game shows the changelog on the page "What's new" (`#/changelog`), the version under the ways to play on the front page, and in the top corner beside the connection light (a PR preview shows the version and its commit hash).

The versions of the web game are counted from 0.1.0, which is everything made before 4 December 2026, and those of the game in Godot from 0.1.0 of 26 December 2026. Older work is not split into versions afterwards.

## When to do this

Last, when the turn of the branch to be merged has come. When several pull requests are open, only the next one to be merged is brought up to date and gets a version (see "Several pull requests at once" in `AGENTS.md`). While a branch is worked on, leave the version and the changelog alone: the number depends on everything the branch ends up changing, and another branch may take the next number in between.

1. Bring the branch up to date with `main` first (Jussi does the git part; ask him if it is not).
2. Read the version of `main`: `git show origin/main:package.json | grep '"version"'`, and for the game in Godot `git show origin/main:godot/project.godot | grep config/version`. The new version is counted from that, not from what the branch has.

### A small fix: ask about a bundle first

Every new version of the web game releases the application for Windows and Mac, so a small fix of it (a patch) does not get a version right away. This does not concern a change that raises only the version of the game in Godot. See "Small fixes are bundled" in `AGENTS.md`.

1. Look for an open bundle: `gh pr list --base main --json number,title,headRefName`, a branch named `release/<version>`.
2. **There is one:** the fix goes into it. Make `release/<version>` the base of its pull request (`gh pr edit <number> --base release/<version>`), leave the version and the changelog alone, put the line for the changelog in the description, and stop here.
3. **There is none:** ask Jussi, in Finnish, whether to make a target branch and a pull request for the next version, where the fixes are collected, or to release this fix alone. The choice is Jussi's.
4. **Jussi wants a bundle:** make `release/<next version>` from `origin/main`, open its pull request to `main`, and point the fix at it.

The rest of this skill is for a change that is released alone, and for the bundle itself when Jussi says that it is full. Then the bundle gets one release with the lines of all its fixes, and its description the `Closes #…` lines of them.

## 1. Find out what changed

- On the device (read-only git): `git log --oneline origin/main..HEAD` and `git diff --stat origin/main`, plus the uncommitted changes of the batch in hand.
- Did the protocol change? Compare `PROTOCOL_VERSION` in `shared/protocol.ts` with `main`, and look at the diff of `shared/protocol.ts`.
- Sort the changes into what a player can notice and what they cannot (refactoring, tests, docs, tools, AGENTS.md). Only the first kind gets entries of its own.

## 2. Choose the number (Jussi's rules)

| Bump            | When                                                                                                      |
| --------------- | --------------------------------------------------------------------------------------------------------- |
| **Major** x.0.0 | A feature that changes the game fundamentally, or the protocol becomes completely incompatible backwards. |
| **Minor** 1.x.0 | The protocol grows, so the game needs an updated client; or small new features and changes.               |
| **Patch** 1.0.x | Small fixes, and the protocol does not change.                                                            |

- **Before 1.0.0 the first number stays 0.** Version 1.0.0 is the first release for everyone: the core of the original Scorched Earth done, and what a public release needs around it (see "Versions, and what is left for 1.0.0" in `docs/PLAN.md`), and only Jussi decides when that is. Until then what would be a major change is a minor one. Never propose 1.0.0 unasked; when no issue with the label `1.0.0` is open, say so and ask.
- Any change of `PROTOCOL_VERSION` is at least a minor.
- One pull request is at most one release of each game: several changes merged together share it, and the biggest decides the number.
- Nothing a player can notice, but the code of the game changes: still a release, as a patch, with one entry under `Changed` that says so in plain words, e.g. "Work under the hood: nothing new to see."
- After 1.0.0, when it is unclear whether a feature is "fundamental", propose minor and ask Jussi; do not choose major alone.

## 3. Write the entry

Add the release at the top of the list in the changelog of the game (under the introduction), in exactly this form. `client/releases.ts` parses it, so the form matters:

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

For the game in Godot it is one place, `config/version` in `godot/project.godot`. For the web game the same number goes in three:

- `package.json` → `"version"`
- `package-lock.json` → `"version"` at the top, and `packages[""].version` just below it

Edit them by hand, and replace only the first two matches at the top of the lock file: a dependency further down can have the same version number. Do not run `npm version`, which would also try to commit and tag.

## 5. Check

`npm run check:version` fails when the version of a game that changes is not newer than that of `origin/main` (the CI runs it for every pull request to `main`; locally it needs `git fetch origin main` first, which is Jussi's to run). `client/changelog.test.ts` fails when the newest release of the changelog, `package.json` and `package-lock.json` differ, when the releases are not from the newest to the oldest, or when a group is empty or has an unknown name; `tools/sections.test.mjs` compares the version and the changelog of the game in Godot. Run the four checks (`npm run lint`, `npm run format`, `npm run typecheck`, `npm test`), then deliver with the `scorch-workspace` skill.

## 6. Report

Tell Jussi in Finnish the number chosen and why (which rule), and give the commit message. Jussi makes the commit, and any git tag, himself.
