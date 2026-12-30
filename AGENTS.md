# AGENTS.md

Instructions for coding agents (Codex, Claude and others) that work in this repository. People: see [README.md](README.md).

## What this is

SCORCH is a browser game after the original Scorched Earth 1.5: hotseat (a big screen with phones as controllers), online (everyone on a device of their own) and single player (against computer tanks, in the browser alone). Being true to the original is valued: when the original does something in a certain way, do it that way, and write down in `docs/ORIGINAL.md` what was measured and what is a value of our own.

- `client/` – the frontend: React, built with Vite into a static site. The field is drawn on a canvas.
- `site/` – the site around the game at scorch.mobile: static pages made with Astro from Markdown (`site/src/content`), a package of its own. The game is at `/play/` in it. It reads `client/arsenal` and `CHANGELOG.md`; the game does not need it.
- `server/` – the backend: Express and one WebSocket (`ws`). The server is authoritative, the rooms are in memory.
- `shared/` – the protocol, the weapons, the accessories, the economy and the simulation (`shared/sim`).
- `desktop/` – the application for Windows and Mac: the build of the frontend in Electron, with its own `package.json`. What the page asks of it goes through `client/desktop.ts`.
- `godot/` – a trial of a native game in Godot, which nothing builds or releases, with a version and a changelog of its own. It uses the rules of `server/rooms.ts` and has tests of its own, which the CI runs but for the one that needs a graphics card: see `godot/README.md`.
- `docs/` – `PLAN.md` (what the game is and how it is built), `PROTOCOL.md`, `ORIGINAL.md`, `ONLINE.md`, and the screenshots of the README (`docs/screenshots`, taken by `tools/screenshots/take.mjs`).
- `CHANGELOG.md` – what changed in each version of the web game, which shows it on the page "What's new". That of the game in Godot is `godot/CHANGELOG.md`.
- `tools/sections.mjs` – which files are of which section. The version check and the workflows go by it, and a test fails when a game imports something that is not listed there.

## Checks

All four must pass before a change is ready. The pre-commit hook runs them all. The CI runs the lint, the format and the type check for every change, and the tests of the sections that the change concerns; its job `check` tells of them all.

```
npm run lint
npm run format      # fix with: npm run format:fix
npm run typecheck
npm test
```

- A change in behaviour comes with a test. A bug fix comes with a test that fails without the fix.
- Do not change a test only to make it pass: when a test pins a behaviour, decide first whether the behaviour or the test is wrong, and say which in the description of the change.
- Never skip the hook (`--no-verify`), and do not change `.github/workflows` or `.husky` unless that is the task.

When `site/` or what it reads changes, also build it and check what was built (after `npm ci --prefix site`), as the CI does:

```
npm run check --prefix site
npm run build:web && node site/check.mjs
```

## Rules of the code

- **English everywhere**: code, comments, the texts of the user interface, docs, commit messages.
- **`server/rooms.ts` runs in the browser too.** The single player game (`client/solo`) uses it as its rules. It and everything it imports must not use what only Node has (`crypto`, `fs`, `Buffer`, …): use the web APIs that Node also has.
- **The simulation is deterministic.** What is random in `shared/sim` comes from the random generator that is passed in, never from `Math.random`.
- **The protocol has a version** (`PROTOCOL_VERSION` in `shared/protocol.ts`), and `shared/protocol.test.ts` has a fingerprint for each version. When the messages change and the current version is already in `main`, raise the version and add its fingerprint; `docs/PROTOCOL.md` changes with it. The frontend and the backend are deployed separately, and a client and a server of different versions do not play together: say so in the description of the change.
- **Balance is not changed by the way.** How much a weapon damages, costs or reaches changes only when that is the task. A change to how something looks or is timed must not change what it does.
- **The docs follow the code.** A feature that is done is marked in `docs/PLAN.md`, and `README.md` tells how the project is used. Nothing planned is described as done.
- Comments tell why, in the plain style of the comments already there.

## Tasks

What is to be done is in the GitHub issues of the repository, not in a list in the docs. The issues with the label `1.0.0` are what is left for 1.0.0 (see "Versions, and what is left for 1.0.0" in `docs/PLAN.md`).

- A pull request that finishes an issue says so in its description, e.g. `Closes #23`, so that the merge closes the issue.
- Something new to do becomes an issue, with what the original does, what has to be decided and whether the protocol changes. `docs/PLAN.md` is for what the game is and how it is built, and is changed when that changes.

## Several pull requests at once

Pull requests are merged one at a time, by the owner of the project. When several are open, often each from an agent session of its own, they wait in a queue, and only the one whose turn it is follows `main`. Updating them all after each merge is work that the next merge undoes, and each update runs the CI and the preview again.

- **While a pull request waits**, do not merge `main` into it, and do not set its version or its release in the changelog. It can be finished, tried on its preview and corrected all the same. Its CI check of the version fails until its turn, and that is expected.
- **When its turn comes**, that is when the one before it has been merged, do it all once: merge `main`, set the version, run the checks and push. Then it is tried a last time and merged.
- **Update it earlier only when there is a reason**: it conflicts with `main` so that its preview is not deployed and somebody needs the preview, or it needs something that has just come to `main`.
- **A session that coordinates others** decides the order, tells only the next session that its turn has come and which number to take, and tells the others nothing. It also says of each pull request whether it is a trial page to choose from, which is not to be merged, or finished work.

### Small fixes are bundled

Every new version of the web game builds and releases the application for Windows and Mac, so small fixes of it do not go to `main` one by one. This is about the web game only: a change that needs no version of it, such as one of the site, the game in Godot or the docs, builds no application and is merged alone.

- **Before a small fix of the web game gets a version or a pull request of its own**, look for an open bundle: a pull request from a branch `release/<version>` to `main` (`gh pr list --base main`). When there is one, the fix goes into it. When there is none, ask the owner whether to make one, or to release the fix alone.
- **A bundle** is the branch `release/<version>`, made from `main` and named after the next version, with a pull request to `main`. If what is collected needs a bigger number in the end, the version changes and the branch keeps its name.
- **A fix of the bundle** has a branch and a pull request of its own, with `release/<version>` as the base. It leaves the version and the changelog alone, and its description has the line for the changelog. The CI checks the versions only in a pull request to `main`.
- **The pull request of the bundle** has the `Closes #…` lines of all its fixes: GitHub closes an issue only from what is merged to `main`. The version and the one release in the changelog are set last, when the owner says that the bundle is full: until then its CI check of the version fails, and that is expected.

### The packages for Windows and Mac

A pull request does not build them by itself, and the CI is not asked to when a computer at hand can do it. The packages of a release are always made by the CI, from `main`. Nothing is released when that build fails, so what is tried before the merge depends on what the pull request, or the bundle, changes:

- **`desktop/`**: make the package on your own computer, when the branch is otherwise ready, and start the application from `desktop/out`. The commands are in "The application for Windows and Mac" in `README.md`.
- **Something of the Mac alone** (its part of `desktop/builder.mjs`, for example): the same on a Mac. Without one, start the build of the CI by hand.
- **`.github/workflows/release-desktop.yml`**: only the CI can try it. Start the build once by hand, when the branch is otherwise ready: `gh workflow run release-desktop.yml --ref <branch>`. It must pass.

Say in the description of the pull request what was tried, and on which system.

## Versions and the changelogs

Each game has a version and a changelog of its own. A pull request to `main` raises the version of each game that it changes, and adds a release to its changelog, so that two builds of a game that differ never have the same version.

| Section                              | Its version                                                                                     | Its changelog        | Raised by a change of                                                                                                                                |
| ------------------------------------ | ----------------------------------------------------------------------------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| The web game (`client/`, `desktop/`) | `package.json`, and two places at the top of `package-lock.json`                                | `CHANGELOG.md`       | `client/`, `desktop/`, `shared/`, `server/rooms.ts`, `vite.config.mts` and the dependencies                                                          |
| The game in Godot (`godot/`)         | `config/version` in `godot/project.godot`                                                       | `godot/CHANGELOG.md` | `godot/`, `shared/`, `server/rooms.ts`, and what it takes from `client/` (`client/solo/`, `client/tutorial/`, `client/assets/` and a few files more) |
| The backend (`server/`)              | None of its own: `PROTOCOL_VERSION` is that of the protocol, and a deploy is told by its commit | None                 | –                                                                                                                                                    |
| The site (`site/`)                   | None                                                                                            | None                 | –                                                                                                                                                    |

- **`shared/` and `server/rooms.ts` are in both games**, so a change of them raises both versions, each with a release that tells what it changes in that game.
- **Tests, docs, tools and workflows raise nothing**, nor does the site or the rest of the backend. A fix of the backend that a player can notice may still have a release of the web game, as its changelog is what the players read.
- **`npm run check:version`** (run by the CI for a pull request to `main`) tells which versions the branch has to raise, and fails when one is not newer than in `main`. The exact files are in `tools/sections.mjs`. The versions of `main` are those in its files: nothing else, such as a tag, stores them. `client/changelog.test.ts` and `tools/sections.test.mjs` fail when a version and the newest release of its changelog differ.
- **The tags `v<version>` are those of the web game**, and its newest release is the one marked as the latest in GitHub: the installed applications and the links of the site find the newest files by it. When the game in Godot is one day released, its tags are `godot-v<version>` and its releases are made with `--latest=false`.

**Set the version last.** While a branch is worked on, leave the versions and the changelogs alone. When the turn of the branch to be merged has come, bring it up to date with `main` first, then choose the number from what the whole branch changes, and add the release with the date of that day. Another branch may have taken the next number in between: then the check fails, and the number is chosen again.

The number is chosen for each game by what changes in it:

- **Major** (x.0.0): something that changes the game fundamentally (a new way to play, for example), or a protocol that an older client or server cannot be used with at all.
- **Minor** (1.x.0): the protocol grows, so that the game needs an updated client, or small new features and changes.
- **Patch** (1.0.x): small fixes, with no change to the protocol.

Version 1.0.0 of the web game is its first release for everyone: the core of the original done, and what a public release needs around it (see "Versions, and what is left for 1.0.0" in `docs/PLAN.md`), and the owner of the project decides when that is. Until then the first number stays 0: what would be a major change is a minor one.

The form of a release, the newest at the top:

```
## 0.2.0 – 2026-12-24

### Added

- One line for each thing, written for a player: what can be seen or done, not how it was made.

### Changed

### Fixed
```

- The heading is exactly `## <version> – <date>`, with an en dash and the date as YYYY-MM-DD. The groups are `Added`, `Changed`, `Fixed` and `Removed`, and only those that have something in them.
- An entry is one line of plain text: no links, no nested lists.
- A change of a game that a player cannot notice (refactoring, for example) is a patch, with one entry under `Changed` that says so in plain words, e.g. "Work under the hood: nothing new to see."
- One pull request is at most one release of each game. When several changes are merged together, they share the release, and the biggest of them decides the number.

## Commits

Commit messages are in the form `feat: …`, `fix: …`, `refactor: …`, `docs: …`, in English, with what changed for the player or the developer in the first line.
