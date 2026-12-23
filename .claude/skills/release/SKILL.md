---
name: release
description: Release a change to Tim's Timetable. Checks main for new commits, bumps the app version in all four places and the ?v= cache-busting numbers, runs the tests, commits in the house format and, when asked, pushes and confirms the GitHub Pages deploy. Use when asked to "commit this and bump the version", "release", "ship it", or "commit and push".
---

# Release

Follow the steps in order. Stop and ask when a step says so. Don't guess on anything that would publish to the live site.

## 1. Check where we are

- Run `git status` and `git branch --show-current`. If there's nothing to commit, say so and stop.
- Run `git fetch origin`. If `origin/<current branch>` or `origin/main` has commits you don't have, bring them in first:
  - on `main`: `git pull --ff-only`;
  - on a branch: merge `origin/main`.
- If that conflicts, stop and show the user which files conflict and what each side changed. Don't pick a side yourself.
- Tim (`gunpowderstudios`) pushes to `main` often, so always do this, even if you fetched a few minutes ago.

## 2. Bump the version

```sh
python3 .claude/skills/release/bump.py --check   # shows current version, next version, files whose ?v= will change
python3 .claude/skills/release/bump.py           # next patch version; or pass one: bump.py 1.16.0
```

The script:
- takes the higher of the local version and `origin/main`'s, so the numbers never collide;
- updates `index.html` (two places), `trip.html` and the `CACHE` name in `sw.js`;
- updates the `?v=` number of every changed CSS or JS file, in all pages and in `sw.js`'s `STATIC` list.

If it reports that the version places disagree, or that it couldn't find one, fix that by hand and rerun.

For a new CSS or JS file, check that it's linked with a `?v=` number and is in the `STATIC` list in `sw.js`. If a file was deleted, remove it from `STATIC`.

## 3. Test

Run these with Node 18 or later (the browser test needs Node 20 or later). Some machines have an old default `node`; check `node --version`. The repo's `.tool-versions` asks asdf for Node 24.

```sh
node tests/transport.cjs && node tests/rail-map.cjs && node tests/map-gestures.cjs
for f in transport-engine.js global-board.js bus-times.js rail-map.js sw.js; do node --check "$f"; done
node tests/ui-smoke.cjs
```

- `ui-smoke.cjs` needs Playwright. If it says Playwright isn't found, tell the user, don't skip silently. Suggest `npm i -g playwright`, or set `PLAYWRIGHT_PATH`.
- If a test fails, stop and report the output. Don't commit around a failure.
- **Network errors:** the smoke test ignores script errors from live-data requests that fail offline, but reports every other script error. One that appears only once and doesn't come back on a rerun is usually a race in the live-data code. Rerun once, and mention it if it doesn't clear.

For UI changes, also look at the pages yourself:
- check the widths in CLAUDE.md;
- check display mode, the Readable text setting, and any popup you touched.

## 4. Commit

Stage only the files that belong to this change. Check `git status` for stray files, such as screenshots or scratch scripts.

Message format:

```
v1.15.34: short summary of what users will notice

- What changed, in plain English, one bullet per change.
- Mention anything left alone on purpose, or anything Tim should know.

<attribution line from the session's instructions, if any>
```

## 5. Push (only when asked)

- "Commit and bump" means commit only. Push only when the user says push, release, ship or deploy.
- Pushing `main` publishes to https://timstimetable.com.
- On a branch, push the branch. Offer a PR to `main` with `gunpowderstudios` as reviewer.

After pushing `main`, confirm the deploy:

```sh
gh api repos/gunpowderstudios/departures/pages/builds/latest -q '.status+" "+.commit[0:7]'
```

Wait about a minute and expect `built <your commit>`. If it says `errored`, report it.

## 6. Report

Tell the user:
- the version number and what went out;
- the test results;
- whether it's pushed and live;
- anything Tim should hear about, for example a change to something he built on purpose.
