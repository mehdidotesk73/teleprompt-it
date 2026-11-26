# Teleprompt It

A dead-simple teleprompter. Write or paste your script into the big text box, hit **Go**, and read
it full screen as it scrolls.

- **Editor** — one large text box and a **Go** button. Your script stays put if you refresh.
- **Prompter** — full screen, with **play/pause**, a **speed slider**, **restart** and **exit**
  across the top. Your speed is remembered on this device. Tap the text to pause/resume; on a
  keyboard, space = play/pause, ↑/↓ = speed, r = restart, Esc = exit.

Everything stays on your device — no account, no server. Installable as an app (Add to Home Screen)
and works offline.

Built with Vue 3 + TypeScript + Vite (PWA). Styling, themes and icons follow
[Pocket Master](https://github.com/mehdidotesk73/pocket-master).

## Live site

- Production: https://teleprompt-it.netlify.app (once Netlify is connected)
- Previews: every pull request gets its own `deploy-preview-<n>--teleprompt-it.netlify.app` link

## Local development

```bash
npm install
npm run dev     # local dev server
npm run build   # type-check + production build (run before every commit)
```

## Docs

- [`docs/TODO.md`](docs/TODO.md) — backlog and setup checklist
- [`docs/system-design.md`](docs/system-design.md) — how the app is built
- [`docs/experience.md`](docs/experience.md) — lessons learned and version history
- [`docs/concepts/`](docs/concepts/) — user help, shown in the app's Help (?) button
- [`CLAUDE.md`](CLAUDE.md) — guidance for Claude Code sessions working on this repo
