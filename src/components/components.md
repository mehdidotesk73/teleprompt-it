# Components

Vue components for your app's features.

- `HelpModal.vue` — renders markdown docs from `docs/concepts/` (overview, prompter)
- `Prompter.vue` — the full-screen teleprompter: play/pause, speed slider, restart, exit

## Naming Convention

- Use PascalCase for file names: `MyComponent.vue`
- Keep components focused — logic lives in `src/lib/`
- Thin components = easier to maintain + reuse

## Example Structure

```
components/
  HelpModal.vue
  Prompter.vue
```
