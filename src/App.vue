<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { ChevronDown, CircleHelp, Moon, Play, Sun } from '@lucide/vue'
import HelpModal from './components/HelpModal.vue'
import Prompter from './components/Prompter.vue'
import { debugState, logDebug, logAsText } from './debug'
import { setupPWAUpdates } from './pwa'
import { useVersionCheck } from './lib/useVersionCheck'
import { useTheme } from './lib/useTheme'
import { THEMES } from './lib/themes'
import { useSettings } from './lib/settings'

const buildId = __BUILD_ID__
const buildTime = __BUILD_TIME__
const showDebug = ref(false)
const copied = ref(false)

// ---- the app: a script box and a Go button that opens the prompter
const { script } = useSettings()
const prompting = ref(false)
const hasText = computed(() => script.value.trim().length > 0)
const wordCount = computed(() => (hasText.value ? script.value.trim().split(/\s+/).length : 0))
function go() {
  if (hasText.value) prompting.value = true
}
// Ctrl/Cmd+Enter in the box is a shortcut for Go.
function onBoxKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault()
    go()
  }
}

// Update available affordance: shown when the origin serves a different build
// (version.json) or a downloaded service worker is waiting. Updates never
// reload the page while the prompter is open.
const { status: versionStatus, published, checkNow } = useVersionCheck()
const { reloadLatest, updateWaiting, applyUpdate } = setupPWAUpdates(() => prompting.value)
const updateAvailable = computed(() => versionStatus.value === 'update-ready' || updateWaiting.value)
const showUpdatePanel = ref(false)
const updateSlot = ref<HTMLElement>()
const alreadyLatest = ref(false)

function onDocClickUpdate(e: MouseEvent) {
  if (showUpdatePanel.value && updateSlot.value && !updateSlot.value.contains(e.target as Node)) {
    showUpdatePanel.value = false
  }
}
onMounted(() => document.addEventListener('click', onDocClickUpdate))
onBeforeUnmount(() => document.removeEventListener('click', onDocClickUpdate))

// ---- look: Dark / Light flips between the chosen looks; the menu picks one (as in Pocket Master)
const { theme, mode, chosen, setTheme, toggleTheme } = useTheme()
const showThemeMenu = ref(false)
const themeGroup = ref<HTMLElement>()
const themeGroups = [
  { mode: 'dark' as const, label: 'Dark looks', items: THEMES.filter((t) => t.mode === 'dark') },
  { mode: 'light' as const, label: 'Light looks', items: THEMES.filter((t) => t.mode === 'light') },
]
function chooseTheme(id: string) {
  setTheme(id)
  showThemeMenu.value = false
}
function onDocClickTheme(e: MouseEvent) {
  if (showThemeMenu.value && themeGroup.value && !themeGroup.value.contains(e.target as Node)) showThemeMenu.value = false
}
onMounted(() => document.addEventListener('click', onDocClickTheme))
onBeforeUnmount(() => document.removeEventListener('click', onDocClickTheme))

const errorCount = computed(() => debugState.logs.filter((l) => l.kind === 'error').length)

// Copy the log so the user can paste it back to Claude. This is the only
// channel from a phone with no console, so it gets a fallback: clipboard.*
// needs a secure context, and a silent failure here loses the whole report.
async function copyLog() {
  const text = logAsText(buildId, buildTime)
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
    document.body.appendChild(ta)
    ta.select()
    ta.setSelectionRange(0, text.length) // iOS ignores select() alone
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    if (!ok) {
      logDebug('Could not copy automatically — select the log text and copy it by hand.', 'warn')
      return
    }
  }
  copied.value = true
  setTimeout(() => (copied.value = false), 1500)
}

// Reload to latest build. Ask the origin first: if we're already current,
// say so instead of reloading into the same version. 'unknown' (offline, or
// `vite dev`) falls through to the forced reload.
async function onReloadLatest() {
  if ((await checkNow()) === 'current') {
    alreadyLatest.value = true
    setTimeout(() => (alreadyLatest.value = false), 2000)
    return
  }
  // A worker already downloaded and waiting: just switch to it.
  if (updateWaiting.value) {
    await applyUpdate()
    return
  }
  logDebug('Reloading to latest build...')
  await reloadLatest()
}

// Help modal state
const showHelp = ref(false)
</script>

<template>
  <main class="app">
    <header>
      <div class="title-row">
        <div class="update-slot" ref="updateSlot">
          <button v-if="updateAvailable" class="update-btn" @click="showUpdatePanel = !showUpdatePanel">
            Update available
          </button>
          <div v-if="showUpdatePanel && updateAvailable" class="update-pop" role="dialog">
            <div class="up-line">running {{ buildId }} · {{ buildTime }}</div>
            <div v-if="published" class="up-line">live {{ published.commit }} · {{ published.builtAt }}</div>
            <button class="reload-btn update-ready" @click="onReloadLatest">Update ready — Reload</button>
          </div>
        </div>
        <h1 class="app-title">Teleprompt It</h1>
        <div class="head-right">
          <div ref="themeGroup" class="split-group" @keydown.esc="showThemeMenu = false">
            <button
              class="head-btn"
              :title="`Look: ${theme.label}. Tap for your ${mode === 'light' ? 'dark' : 'light'} look.`"
              :aria-label="`Switch to your ${mode === 'light' ? 'dark' : 'light'} look`"
              @click="toggleTheme"
            >
              <component :is="mode === 'light' ? Sun : Moon" class="ic" aria-hidden="true" />
            </button>
            <button
              class="head-btn narrow"
              :class="{ active: showThemeMenu }"
              :aria-expanded="showThemeMenu"
              aria-haspopup="menu"
              :aria-label="`Look: ${theme.label}. Choose another`"
              :title="`Look: ${theme.label}`"
              @click="showThemeMenu = !showThemeMenu"
            >
              <ChevronDown class="ic" aria-hidden="true" />
            </button>
            <div v-if="showThemeMenu" class="pop-menu theme-menu" role="menu" aria-label="Look">
              <template v-for="g in themeGroups" :key="g.mode">
                <span class="pop-menu-title">{{ g.label }}</span>
                <button
                  v-for="t in g.items"
                  :key="t.id"
                  class="pop-option"
                  :class="{ active: theme.id === t.id }"
                  role="menuitemradio"
                  :aria-checked="theme.id === t.id"
                  :title="chosen[t.mode] === t.id && theme.id !== t.id ? `Your ${t.mode} look` : undefined"
                  @click="chooseTheme(t.id)"
                >
                  <span class="swatch" :style="{ background: t.bg, color: t.swatch }" aria-hidden="true">●</span>
                  {{ t.label }}
                </button>
              </template>
            </div>
          </div>
          <button class="head-btn" aria-label="Help" title="Help" @click="showHelp = true">
            <CircleHelp class="ic" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>

    <div class="content">
      <textarea
        v-model="script"
        class="script-box"
        placeholder="Write or paste your script here…"
        aria-label="Script"
        spellcheck="true"
        @keydown="onBoxKey"
      ></textarea>
      <div class="go-row">
        <span class="count muted small">{{ wordCount }} {{ wordCount === 1 ? 'word' : 'words' }}</span>
        <button class="btn primary go-btn" :disabled="!hasText" @click="go">
          <Play class="ic" aria-hidden="true" /> Go
        </button>
      </div>
    </div>

    <footer class="debug">
      <div class="debug-bar">
        <span class="build-stamp">
          build {{ buildId }} · {{ buildTime }}
          <template v-if="versionStatus === 'current'"> · up to date</template>
          <template v-else-if="updateAvailable"> · {{ published?.commit ?? 'update' }} is ready</template>
        </span>

        <button class="reload-btn logs-btn" :class="{ 'has-errors': errorCount > 0 }" @click="showDebug = !showDebug">
          {{ showDebug ? 'Hide logs' : 'View logs' }}
          <span v-if="errorCount" class="err-count">{{ errorCount }}</span>
        </button>

        <button class="reload-btn" :class="{ 'update-ready': updateAvailable }" @click="onReloadLatest">
          {{ alreadyLatest ? 'Already on the latest build ✓' : updateAvailable ? 'Update ready — Reload' : 'Reload latest' }}
        </button>
      </div>

      <div v-if="showDebug" class="log-window">
        <div class="log-head">
          <span class="muted">
            {{ debugState.logs.length }} {{ debugState.logs.length === 1 ? 'entry' : 'entries' }}
          </span>
          <button class="reload-btn" @click="copyLog">
            {{ copied ? 'Copied ✓' : 'Copy log' }}
          </button>
        </div>
        <p class="log-hint muted">Something not working? Tap <strong>Copy log</strong> and paste it to Claude.</p>
        <ul class="debug-log">
          <li v-if="!debugState.logs.length" class="muted">No log entries yet.</li>
          <li v-for="(l, i) in debugState.logs" :key="i" :class="l.kind">
            <span class="muted">{{ l.time }}</span> {{ l.msg }}<span v-if="l.count > 1" class="repeat">×{{ l.count }}</span>
          </li>
        </ul>
      </div>
    </footer>

    <Prompter v-if="prompting" :text="script" @close="prompting = false" />
    <HelpModal :open="showHelp" initial-doc="overview" @close="showHelp = false" />
  </main>
</template>

<style scoped>
.app {
  max-width: 60rem;
  margin: 0 auto;
  min-height: 100svh;
  display: flex;
  flex-direction: column;
  padding: max(0.75rem, env(safe-area-inset-top)) max(1rem, env(safe-area-inset-right))
    max(0.75rem, env(safe-area-inset-bottom)) max(1rem, env(safe-area-inset-left));
}

/* The editor: the textarea takes every bit of height the header and footer leave. */
.content {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-height: 0;
  padding: 0.25rem 0 0;
}

.script-box {
  flex: 1;
  width: 100%;
  min-height: 16rem;
  resize: none;
  padding: 0.9rem 1rem;
  border-radius: var(--radius);
  border: 1px solid var(--line);
  background: var(--bg-input);
  color: var(--ink);
  font-size: 1.05rem;
  line-height: 1.55;
}

.script-box:focus {
  outline: none;
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent);
}

.go-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.go-row .count {
  margin-right: auto;
}

.go-btn {
  min-width: 8rem;
  font-size: 1.05rem;
}









.title-row {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.6rem;
}

.app-title {
  grid-column: 2;
  justify-self: center;
  margin: 0;
  font-family: var(--font-display);
  font-weight: 600;
  font-size: clamp(1.15rem, 4.5vw, 1.5rem);
  line-height: 1.1;
  white-space: nowrap;
}

.update-slot {
  grid-column: 1;
  justify-self: start;
  align-self: start;
  position: relative;
}

.update-btn {
  background: var(--btn-primary-bg);
  border: 1px solid var(--btn-primary-bg);
  color: var(--btn-primary-text);
  font-weight: 550;
  font-size: 0.78rem;
  padding: 0.3rem 0.6rem;
  border-radius: var(--btn-radius);
  white-space: nowrap;
}

.update-btn:hover {
  background: var(--btn-primary-hover);
}

.update-pop {
  position: absolute;
  top: calc(100% + 0.35rem);
  left: 0;
  z-index: 70;
  width: max-content;
  max-width: min(18rem, calc(100vw - 1rem));
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding: 0.6rem 0.7rem;
  background: var(--bg-elev);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
}

.up-line {
  font-size: 0.72rem;
  color: var(--text-muted);
}

/* Header controls: matte icon buttons, as in the editor's top bar. */
.head-right {
  grid-column: 3;
  justify-self: end;
  align-self: start;
  display: flex;
  gap: 0.35rem;
}

.head-btn {
  display: inline-grid;
  place-items: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 1px solid var(--btn-border);
  border-radius: var(--btn-radius);
  background: var(--btn-bg);
  color: var(--btn-text);
}

.head-btn.narrow {
  width: 24px;
}

.head-btn:hover {
  background: var(--btn-bg-hover);
  border-color: var(--btn-border-hover);
}

.head-btn.active {
  background: var(--btn-primary-bg);
  border-color: var(--btn-primary-bg);
  color: var(--btn-primary-text);
}

.head-btn:focus-visible,
.pop-option:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.ic {
  width: 1.15rem;
  height: 1.15rem;
  stroke-width: 1.75;
}

.split-group {
  position: relative;
  display: inline-flex;
  gap: 1px;
}

.split-group > .head-btn:first-child {
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
}

.split-group > .head-btn:nth-child(2) {
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;
}

.pop-menu {
  position: absolute;
  z-index: 80;
  top: calc(100% + 4px);
  right: 0;
  display: grid;
  gap: 0.3rem;
  min-width: 13rem;
  padding: 0.45rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg-elev);
  box-shadow: var(--shadow);
}

.pop-menu-title {
  padding: 0.2rem 0.2rem 0.1rem;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.pop-option {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 40px;
  padding: 0 0.6rem;
  border: 1px solid var(--btn-border);
  border-radius: var(--btn-radius);
  background: var(--btn-bg);
  color: var(--btn-text);
  font-size: 0.88rem;
  font-weight: 550;
  text-align: left;
}

.pop-option:hover {
  background: var(--btn-bg-hover);
}

.pop-option.active {
  background: var(--btn-primary-bg);
  border-color: var(--btn-primary-bg);
  color: var(--btn-primary-text);
}

.swatch {
  display: inline-grid;
  place-items: center;
  width: 1rem;
  height: 1rem;
  border-radius: 50%;
  font-size: 0.55rem;
  line-height: 1;
  box-shadow: 0 0 0 1px var(--btn-border);
}


.muted {
  color: var(--text-muted);
  font-weight: 400;
  font-size: 0.85rem;
}

.debug {
  margin-top: 0.75rem;
  border-top: 1px solid var(--border);
  padding-top: 0.5rem;
}

.debug-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.build-stamp {
  color: var(--text-muted);
  font-size: 0.72rem;
  margin-right: auto;
}

/* An error the user can't notice is an error they won't report — so the
   button that opens the log carries the count, in the danger colour. */
.logs-btn.has-errors {
  border-color: var(--danger);
  color: var(--danger);
  font-weight: 600;
}

.err-count {
  display: inline-block;
  min-width: 1.05rem;
  margin-left: 0.3rem;
  padding: 0 0.25rem;
  border-radius: 999px;
  background: var(--danger);
  color: #fff;
  font-size: 0.65rem;
  line-height: 1.05rem;
  text-align: center;
}

.log-window {
  margin-top: 0.5rem;
}

.log-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.log-hint {
  margin: 0.25rem 0 0;
  font-size: 0.7rem;
}

.repeat {
  margin-left: 0.35rem;
  opacity: 0.65;
}

.reload-btn {
  font-size: 0.72rem;
  font-weight: 550;
  padding: 0.15rem 0.5rem;
  background: var(--btn-bg);
  border: 1px solid var(--btn-border);
  color: var(--btn-text);
  border-radius: var(--btn-radius);
}

.reload-btn:hover {
  background: var(--btn-bg-hover);
  border-color: var(--btn-border-hover);
}

.reload-btn.update-ready {
  background: var(--btn-primary-bg);
  border-color: var(--btn-primary-bg);
  color: var(--btn-primary-text);
}

.debug-log {
  list-style: none;
  padding: 0.5rem;
  margin: 0.4rem 0 0;
  background: var(--paper-code-bg);
  color: var(--paper-text);
  border: 1px solid var(--border);
  border-radius: 0.4rem;
  font-family: ui-monospace, monospace;
  font-size: 0.7rem;
  line-height: 1.5;
  max-height: 12rem;
  overflow: auto;
}

.debug-log .error {
  color: var(--danger);
}

.debug-log .warn {
  color: var(--warn);
}

.update-btn {
  min-height: 36px;
}

.reload-btn {
  min-height: 32px;
}
</style>
