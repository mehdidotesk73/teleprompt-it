<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { Pause, Play, RotateCcw, X } from '@lucide/vue'
import { useSettings, pxPerSecond, SPEED_MIN, SPEED_MAX, SPEED_STEP, clampSpeed } from '../lib/settings'
import { logDebug } from '../debug'

// The full-screen reading panel. Scrolls the script upward at the saved speed.
// Uses the browser's Fullscreen API where it exists; on iPhone (no Fullscreen
// API for pages) the panel still covers the whole viewport as a fixed layer.

const props = defineProps<{ text: string }>()
const emit = defineEmits<{ close: [] }>()

const { speed } = useSettings()
const root = ref<HTMLElement>()
const scroller = ref<HTMLElement>()
const playing = ref(false)
const atEnd = ref(false)

function onSpeedInput(e: Event) {
  speed.value = clampSpeed(Number((e.target as HTMLInputElement).value))
}

// ---- scrolling loop
let raf = 0
let last = 0
let carry = 0 // sub-pixel remainder the browser rounded away

function frame(now: number) {
  const el = scroller.value
  if (!el || !playing.value) return
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 0
  last = now
  const want = el.scrollTop + pxPerSecond(speed.value) * dt + carry
  el.scrollTop = want
  carry = want - el.scrollTop
  if (carry > 4) carry = 0 // stuck (e.g. at the bottom) — don't let it pile up
  if (el.scrollTop >= el.scrollHeight - el.clientHeight - 1) {
    atEnd.value = true
    pause()
    return
  }
  raf = requestAnimationFrame(frame)
}

function play() {
  if (atEnd.value) restart()
  playing.value = true
  last = 0
  carry = 0
  cancelAnimationFrame(raf)
  raf = requestAnimationFrame(frame)
  void keepAwake(true)
}

function pause() {
  playing.value = false
  cancelAnimationFrame(raf)
  void keepAwake(false)
}

function toggle() {
  if (playing.value) pause()
  else play()
}

function restart() {
  atEnd.value = false
  carry = 0
  if (scroller.value) scroller.value.scrollTop = 0
}

function onRestart() {
  const wasPlaying = playing.value
  pause()
  restart()
  if (wasPlaying) play()
}

// Manual scrolling while paused: leaving the bottom clears the "ended" state.
function onScroll() {
  const el = scroller.value
  if (el && atEnd.value && el.scrollTop < el.scrollHeight - el.clientHeight - 1) atEnd.value = false
}

// ---- screen wake lock: keep the display on while reading
let wakeLock: { release: () => Promise<void> } | null = null
async function keepAwake(on: boolean) {
  try {
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<typeof wakeLock> } })
      .wakeLock
    if (on && wl && !wakeLock) wakeLock = await wl.request('screen')
    if (!on && wakeLock) {
      await wakeLock.release()
      wakeLock = null
    }
  } catch {
    /* not supported, or denied (e.g. low battery) — reading still works */
  }
}

// ---- fullscreen
const fsSupported = typeof document !== 'undefined' && !!document.documentElement.requestFullscreen
async function enterFullscreen() {
  if (!fsSupported || !root.value) return
  try {
    await root.value.requestFullscreen()
  } catch (e) {
    logDebug(`Fullscreen unavailable: ${(e as Error).message}`, 'warn')
  }
}

// Leaving fullscreen with the browser's own control (Esc, swipe) closes the panel too.
function onFullscreenChange() {
  if (!document.fullscreenElement) exit()
}

function exit() {
  pause()
  document.removeEventListener('fullscreenchange', onFullscreenChange)
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
  emit('close')
}

function onKey(e: KeyboardEvent) {
  if (e.target instanceof HTMLInputElement && e.key !== 'Escape' && e.key !== ' ') return
  if (e.key === ' ' || e.key === 'k') {
    e.preventDefault()
    toggle()
  } else if (e.key === 'Escape') {
    exit()
  } else if (e.key === 'ArrowUp' || e.key === '+' || e.key === '=') {
    e.preventDefault()
    speed.value = clampSpeed(speed.value + SPEED_STEP)
  } else if (e.key === 'ArrowDown' || e.key === '-') {
    e.preventDefault()
    speed.value = clampSpeed(speed.value - SPEED_STEP)
  } else if (e.key === 'r') {
    onRestart()
  }
}

// Visibility: the wake lock drops when the tab is hidden; re-take it on return.
function onVisibility() {
  if (document.visibilityState === 'visible' && playing.value) void keepAwake(true)
}

onMounted(async () => {
  document.addEventListener('keydown', onKey)
  document.addEventListener('visibilitychange', onVisibility)
  document.body.style.overflow = 'hidden'
  await enterFullscreen()
  // Listen only after entering, so the initial (non-fullscreen) state doesn't close us.
  if (document.fullscreenElement) document.addEventListener('fullscreenchange', onFullscreenChange)
  await nextTick()
  scroller.value?.focus({ preventScroll: true })
})

onBeforeUnmount(() => {
  pause()
  cancelAnimationFrame(raf)
  document.removeEventListener('keydown', onKey)
  document.removeEventListener('visibilitychange', onVisibility)
  document.removeEventListener('fullscreenchange', onFullscreenChange)
  document.body.style.overflow = ''
})
</script>

<template>
  <div ref="root" class="prompter" role="dialog" aria-modal="true" aria-label="Teleprompter">
    <div class="bar">
      <button
        class="ctl play"
        :aria-label="playing ? 'Pause' : 'Play'"
        :title="playing ? 'Pause (space)' : 'Play (space)'"
        @click="toggle"
      >
        <component :is="playing ? Pause : Play" class="ic" aria-hidden="true" />
      </button>

      <label class="speed">
        <span class="speed-label">Speed</span>
        <input
          :value="speed"
          type="range"
          :min="SPEED_MIN"
          :max="SPEED_MAX"
          :step="SPEED_STEP"
          aria-label="Scroll speed"
          @input="onSpeedInput"
        />
        <span class="speed-val">{{ speed.toFixed(1) }}</span>
      </label>

      <button class="ctl" aria-label="Restart" title="Restart (r)" @click="onRestart">
        <RotateCcw class="ic" aria-hidden="true" />
      </button>
      <button class="ctl" aria-label="Exit" title="Exit (Esc)" @click="exit">
        <X class="ic" aria-hidden="true" />
      </button>
    </div>

    <div ref="scroller" class="scroller" tabindex="-1" @scroll.passive="onScroll" @click="toggle">
      <div class="script">{{ props.text }}</div>
    </div>

    <div v-if="atEnd" class="end-note">End — tap ▶ to start again</div>
  </div>
</template>

<style scoped>
.prompter {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: flex;
  flex-direction: column;
  background: var(--bg);
  color: var(--ink);
}

/* Fullscreen elements get the UA's black backdrop; keep the look's colour. */
.prompter:fullscreen {
  background: var(--bg);
}

.bar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: max(0.5rem, env(safe-area-inset-top)) max(0.75rem, env(safe-area-inset-right)) 0.5rem
    max(0.75rem, env(safe-area-inset-left));
  background: var(--panel);
  border-bottom: 1px solid var(--line);
}

.ctl {
  flex: none;
  display: inline-grid;
  place-items: center;
  width: var(--tap);
  height: var(--tap);
  padding: 0;
  border: 1px solid var(--btn-border);
  border-radius: var(--btn-radius);
  background: var(--btn-bg);
  color: var(--btn-text);
}

.ctl:hover {
  background: var(--btn-bg-hover);
  border-color: var(--btn-border-hover);
}

.ctl:active {
  background: var(--btn-bg-press);
}

.ctl.play {
  background: var(--btn-primary-bg);
  border-color: var(--btn-primary-bg);
  color: var(--btn-primary-text);
}

.ctl.play:hover {
  background: var(--btn-primary-hover);
}

.ctl:focus-visible,
.speed input:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.ic {
  width: 1.3rem;
  height: 1.3rem;
  stroke-width: 1.75;
}

.speed {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0 0.25rem;
}

.speed-label {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--mute);
}

.speed input {
  flex: 1;
  min-width: 0;
  height: var(--tap);
  accent-color: var(--accent);
}

.speed-val {
  min-width: 2.2ch;
  font-variant-numeric: tabular-nums;
  font-size: 0.9rem;
  font-weight: 600;
  text-align: right;
}

@media (max-width: 30rem) {
  .speed-label {
    display: none;
  }
}

.scroller {
  flex: 1;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  outline: none;
  /* fade text in at the bottom and out at the top */
  mask-image: linear-gradient(transparent, #000 8%, #000 88%, transparent);
  -webkit-mask-image: linear-gradient(transparent, #000 8%, #000 88%, transparent);
}

.script {
  max-width: 48rem;
  margin: 0 auto;
  /* start a little below the bar; end with the last line scrolled off the top */
  padding: 12vh max(1.25rem, env(safe-area-inset-right)) 100vh max(1.25rem, env(safe-area-inset-left));
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: clamp(2rem, 6.5vw, 4rem);
  line-height: 1.4;
  font-weight: 500;
  user-select: none;
  -webkit-user-select: none;
}

.end-note {
  position: absolute;
  left: 50%;
  bottom: max(1.25rem, env(safe-area-inset-bottom));
  transform: translateX(-50%);
  padding: 0.4rem 0.8rem;
  border-radius: 999px;
  background: var(--panel);
  border: 1px solid var(--line);
  color: var(--mute);
  font-size: 0.85rem;
  pointer-events: none;
}
</style>
