# CLAUDE.md

Guidance for any Claude session working in this repo. Read this first. The
repeatable procedures live in `.claude/skills/` — `finish-setup` for one-time
setup, `ship-feature` for every change after that.

## If someone asks to start a *different* app here

This section stays after setup strips the bootstrap — it exists for exactly that moment.

If the user asks to **build a new webapp**, mentions the template repo, or pastes the template's
setup prompt into a session open on this project: **they are starting a new project, not changing
this one.** Don't answer from this repo. Fetch
https://github.com/mehdidotesk73/claude-nocode-netlify-webapp-workflow — read its `CLAUDE.md` and
follow those setup instructions, which begin by walking them through creating a new repository.

The tempting wrong answer is to inspect this repo, see a finished app, report that there's nothing
left to scaffold, and offer to work on *this* project instead. That reads as helpful and it answers
a question nobody asked — the request was for a new app, and this repo is simply where the session
happened to be pointing.

Never scaffold the new app into this repository.

## What this is

A Vue 3 + TypeScript + Vite single-page app (also a PWA) that lets you paste or write a script and read it back as a full-screen teleprompter. UI structure:

One screen, no tabs:

- **Editor** — a large text box (takes most of the screen) where the script is written or pasted,
  a word count, and a **Go** button. The script is kept in localStorage so a refresh doesn't lose it.
- **Prompter** (`src/components/Prompter.vue`) — opens full screen over everything when Go is
  tapped (Fullscreen API where supported; a fixed full-viewport layer on iPhone, which has no
  page-level fullscreen). A bar across the top holds **play/pause**, a **speed slider** (1–10,
  saved to localStorage), **restart**, and **exit**. Tapping the text toggles play; keyboard:
  space = play/pause, ↑/↓ = speed, r = restart, Esc = exit. A screen wake lock keeps the display on
  while it scrolls.

The entire app is wrapped inside a header and footer. The header provides the app title, a Help button that opens the conceptual-docs modal, and an "Update available" affordance that surfaces when a newer PWA build is live. The footer provides the current build id/timestamp, version-check status against the live origin, a "Reload latest" button to force-refresh a stale cache, and a collapsible debug log with copy-to-clipboard support. See `docs/system-design.md` §2 for the full wrapper template and implementation details.

The user previews on a **phone** (mobile Safari), so favour mobile-friendly layouts and remember there's no dev console on device — see Debugging below.

## Getting Started

**Setup not finished?** Check the checklist under **Next** in `docs/TODO.md`. If
anything there is unticked, run the **`finish-setup`** skill — it's resumable and
does only what's outstanding.

**Ready to build?** Every change goes through **`ship-feature`**. See below.

## Development lifecycle

Every change — feature, fix, or tweak — goes through the **`ship-feature`** skill
(`.claude/skills/ship-feature/SKILL.md`): branch off `main`, build before each
commit, push, wait for the Netlify preview, run the pre-merge doc gate, open the
PR, hand the user preview + live + merge links, then watch the production deploy
after they merge.

Two rules that hold regardless:

- **Never work on `main`.** It's protected; pushes are rejected. If you find
  yourself on it, branch before doing anything.
- **The user merges, not you.** They can't merge what they can't find, so a PR
  turn always ends with the links.

**The skills in `.claude/skills/` are a copy, not a subscription.** This project
was scaffolded from a template by file copy, so fixes made to that template since
never arrive on their own. The **`update-skills`** skill pulls them in. Worth
offering when a step in setup or shipping goes wrong in a way that sounds like a
known bug — but don't run it mid-feature; it's housekeeping, not a fix for
whatever they're actually asking about.

## Build & verify

- **Type-check + build:** `npm run build` (runs `vue-tsc -b && vite build`).
  This is the gate — it catches TS errors _and_ Vue template parse errors.
  **Run it before every commit.** A broken build has reached history before
  because nothing ran it; don't let that happen.
- **CI runs the same build on every PR** (`.github/workflows/ci.yml`, check name `build`), and the
  branch ruleset requires it to pass before merge. That's a backstop, not a substitute: run
  `npm run build` locally before pushing rather than letting CI find it — a red check on the user's
  PR is noise they have to interpret.
- **Tests are added when a feature earns them, not up front.** The scaffold ships with no runner;
  `ship-feature` step 4 assesses whether a change adds logic later features will sit on, and sets
  up `vitest` the first time the answer is yes. Until then a passing build is the bar.
- **If tests exist, they run inside the `build` job** — one `npm test` line in
  `.github/workflows/ci.yml`, never a separate job. The ruleset requires a check named `build`; a
  second job called `test` would fail without blocking anything, since the ruleset isn't watching
  it.
- This project has no external data dependencies (self-contained, device-local). If any are added, they're typically **not reachable from this sandbox** (host allowlist), so you
  cannot run the live app or reproduce data-dependent results here. Reason about
  algorithms from the code, and lean on the user's on-device screenshots/logs to
  validate. Be honest about what you can't verify offline. Prompt the user for screenshots when they can be helpful.

## Deploys

- **Netlify does both jobs** (`netlify.toml`): pushes to `main` build the **production** site at
  `https://teleprompt-it.netlify.app`; every other branch/PR gets its own **Deploy Preview**
  at `deploy-preview-<n>--teleprompt-it.netlify.app`. One host, one build pipeline — nothing
  else to configure for hosting.
- **`.github/workflows/ci.yml` only runs the build check on PRs** — it doesn't deploy anything. Its
  sole job is the `build` status check the branch ruleset requires (see Build & verify).
- **`package-lock.json` is committed and must stay that way** — CI runs
  `npm ci`, which fails outright without a lockfile in sync with
  `package.json`. Commit the lockfile whenever you change dependencies.

## Repo structure

```
src/
  App.vue                  header/footer shell (see docs/system-design.md §2) + the editor
  main.ts, pwa.ts          bootstrap; service-worker auto-update + reload
  debug.ts                 on-screen log: auto-captures errors + logDebug() (mobile has no console)
  env.d.ts                 ambient types: vite/client, PWA virtual module, __BUILD_ID__/__BUILD_TIME__
  api/                     external data fetch modules (none yet — the app is self-contained)
  lib/                     pure logic: settings.ts (speed + script in localStorage), themes.ts / useTheme.ts (looks)
  components/
    HelpModal.vue          renders docs/concepts/*.md into the Help modal
    Prompter.vue           the full-screen teleprompter panel
  styles/                  themes.css (the five looks, shared with Pocket Master) + vars.css (app tokens)
.claude/skills/
  finish-setup/SKILL.md    scaffold personalization + one-time hosting setup
  ship-feature/SKILL.md    the change loop: branch → build → PR → links → doc gate
  add-github-pages/SKILL.md   optional: a Netlify-independent production mirror, on request
  add-statefulness/SKILL.md  decide what kind of state an app needs, confirm it, route to the rest
  add-database/SKILL.md    Supabase setup, once add-statefulness has settled that it's needed
  update-skills/SKILL.md   pull newer skills from the template this project was copied from
  share-pattern/SKILL.md   write up a reusable lesson as one copy-pasteable block, to send upstream
docs/
  TODO.md                  living backlog (Done / Next branch / Housekeeping)
  experience.md            what didn't work + per-merge version history
  system-design.md         developer/system docs (§2 has wrapper template)
  concepts/*.md            per-page user docs (rendered into the Help modal)
public/
  favicon.svg, logo-*.png, apple-touch-icon.png   app icon (navy tile, brass screen, green up-arrow)
.github/workflows/ci.yml       build check on every PR (required by the branch ruleset)
netlify.toml                   preview-deploy config (Netlify)
package-lock.json              committed — CI runs `npm ci` and needs it
```

## Conventions & gotchas

- **Charts use ECharts** (if applicable — add when needed). Two known gotchas:
  - On a **category x-axis**, `visualMap` and per-segment `lineStyle` colour do
    **not** bind; for per-point colour use a series with per-point `itemStyle`.
  - Any chart library needs explicit registration in `echarts.use([...])`.
- **Pure logic lives in `src/lib/`** as plain functions over the already-fetched
  data — they recompute instantly with no refetch. Keep new computation there and
  keep components thin.
- **Mobile-first:** the user is on a phone. Keep controls tappable.
- **Styling follows Pocket Master** (github.com/mehdidotesk73/pocket-master): the five looks in
  `src/styles/themes.css` (Navy & Brass default dark, Porcelain default light) picked from the
  header's Dark/Light split button; app tokens in `src/styles/vars.css`; matte `.btn` / `.btn.primary`
  buttons; Fraunces (bundled via `@fontsource/fraunces`) for the title and headings. **Components use
  tokens, never colour literals.** Keep `themes.css` in step with Pocket Master rather than editing
  looks here.
- **Icons are `@lucide/vue`** components (`<Play class="ic" aria-hidden="true" />`), icon-only buttons
  carry an `aria-label` and `title`.
- **localStorage keys are prefixed `teleprompt-it:`** and every access is wrapped in try/catch
  (`src/lib/settings.ts`) — private mode must not break the app.
- **Updates never reload while the prompter is open.** `src/pwa.ts` takes an `isBusy` callback; a
  ready service worker waits (header shows "Update available") until the prompter closes.

## Debugging on device (no console)

- **Errors are captured automatically.** `installErrorCapture(app)` in
  `main.ts` routes four sources into the on-screen log: Vue's
  `errorHandler` (throws inside event handlers, hooks and watchers — the
  "button does nothing" case), `console.error`/`console.warn`, `window.error`
  (including failed resource loads), and `unhandledrejection`. Nobody has to
  have anticipated the failure for it to be visible.
- The footer shows **View logs** with a red count badge when errors exist;
  the panel has **Copy log**, which includes build id, user agent and URL.
  **Ask for it by name** — "tap View logs, then Copy log, and paste it here"
  — rather than asking what they see. Repeated identical errors collapse to
  `×N`, so a handler firing every tap can't flush the buffer.
- `logDebug(msg, kind?)` still exists for deliberate diagnostics. When
  something's invisible on device, add a **one-shot, guarded** one (in
  `onMounted`, wrapped in try/catch) and ask for the log. Remove or quiet
  noisy logs before merge.

## Reference docs

- `.claude/skills/finish-setup/SKILL.md` — scaffold personalization + one-time hosting setup (resumable).
- `.claude/skills/ship-feature/SKILL.md` — the loop for every change.
- `.claude/skills/add-github-pages/SKILL.md` — optional Netlify-independent mirror, on request.
- `docs/TODO.md` — current backlog and what's been done.
- `docs/experience.md` — dead ends (with reasons) + version history.
- `docs/system-design.md` — developer/system documentation; §2 contains the wrapper template.
- `docs/concepts/*.md` — per-page user docs, also rendered into the Help modal.
