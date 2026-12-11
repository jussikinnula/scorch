---
name: scorch-workspace
description: Set up a tested working copy of Jussi's scorch game, run its checks, and deliver changed files back to his computer. Use at the start of any scorch coding session and before every delivery.
---

# SCORCH workspace: setup, checks, delivery

The repo is `jussikinnula/scorch` (single npm package, TypeScript, Node 22; `client/`, `server/`, `shared/`, `test/`, `docs/`, `tools/`). On Jussi's computer it is the connected folder `scorch` (`/Users/jussikinnula/dev/scorch`, `$HOME/mnt/scorch` in the device shell).

Read `AGENTS.md` in the repo first: it holds the rules of the code (checks, protocol version, browser-safe `server/rooms.ts`, versions and changelog). This skill covers what is specific to working from the cloud workspace.

## Ground rules

- Jussi does all git operations himself (branches, commits, PRs, deploys). Only read-only git commands are run on his computer (`status`, `log`, `diff`, `branch`). Never commit, stash, switch or push. Give him a branch name and a commit message when a batch is ready; uncommitted changes follow him to a new branch with `git switch -c`.
- Never write to `.github/workflows` or `.husky`, and never bypass the pre-commit hook.
- Project language is English: code, UI texts, docs, commit messages. Talk to Jussi in Finnish.
- He also works on the repo with Codex. Never assume an older copy is current, and review what changed since the last session before building on it.

## 1. Set up the cloud working copy

The tested copy lives in the cloud workspace, because the checks and the browser run there.

1. On the device: `git branch --show-current`, `git status --short`, `git log --oneline -8`. Note the branch and whether the tree is clean.
2. Pack the tracked files on the device, without the music:
   `git ls-files | grep -v '\.mp3$' | tar -czf "Claude outputs/scorch-src.tgz" -T -`
   (`Claude outputs` is git-ignored.) Stage that one archive and unpack it in the cloud into a fresh directory. Keep `node_modules` from an earlier copy if there is one.
3. `npm ci` in the cloud copy.
4. Run the four checks once before changing anything, so that a failure found later is known to be new.

If a cloud copy already exists in the session, compare md5 sums of the files about to be edited with the device first, and refresh the copy when they differ.

## 2. Checks (the same four the pre-commit hook and CI run)

```
npm run lint
npm run format      # prettier -c . ; fix with: npx prettier -w <files>
npm run typecheck
npm test
```

All four must pass before a delivery. Say plainly when a check was skipped and why.

When reviewing someone else's change to game behaviour, do not trust a passing test alone: a test can pin a wrong behaviour. Probe the behaviour with a small throwaway test (e.g. damage at several positions) and compare old and new code side by side.

### Protocol version

`PROTOCOL_VERSION` is in `shared/protocol.ts`; `shared/protocol.test.ts` holds a fingerprint per version.

- If the protocol changes and the current version is already in `main`: bump the version and add a new fingerprint.
- If the current version is still uncommitted: keep the number and replace its fingerprint.
- Tell Jussi when the version changed: server and client must then be deployed together, and PR previews use the production backend.

## 3. Deliver to the device

For each batch of changed files:

1. On the device: `git branch --show-current` and `git status --short`, to see the tree is what the cloud copy was based on.
2. `device_stage_files` for every file that already exists there, and keep each `mtimeMs`.
3. Copy the cloud files to `/mnt/user-data/outputs/scorch/<same relative path>`.
4. **Wait about 20 seconds.** A commit made right after the copy has written a stale file before.
5. `device_commit_files` with `expectedMtimeMs` for existing files (none for new files). Never force over an mtime mismatch: re-stage and merge instead.
6. On the device: md5 of each delivered file must equal the cloud copy's, and `git status --short` must list exactly the files of the batch.

Deleting files on the device needs Jussi's permission; list files that should go instead.

## 4. Report

In Finnish, short: what changed, what was measured or tested, and what was not. Give a branch name and a commit message. Mention anything he has to do himself (deploy both sides, environment variables in Render).
