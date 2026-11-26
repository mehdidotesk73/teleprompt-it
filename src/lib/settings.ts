import { ref, watch, type Ref } from 'vue'

// Per-device preferences in localStorage: the scroll speed (asked for) and the
// script itself (so a refresh or an app update never loses what was pasted).
// Every read/write is guarded — private mode or blocked storage must not
// break the app, it just stops remembering.

const PREFIX = 'teleprompt-it:'

export const SPEED_MIN = 1
export const SPEED_MAX = 10
export const SPEED_STEP = 0.5
export const SPEED_DEFAULT = 3

/** Pixels per second of scroll at a given speed setting. */
export function pxPerSecond(speed: number): number {
  return speed * 15
}

export function clampSpeed(n: number): number {
  if (!Number.isFinite(n)) return SPEED_DEFAULT
  return Math.min(SPEED_MAX, Math.max(SPEED_MIN, Math.round(n / SPEED_STEP) * SPEED_STEP))
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(PREFIX + key)
  } catch {
    return null
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(PREFIX + key, value)
  } catch {
    /* storage blocked or full */
  }
}

function persisted<T>(key: string, initial: T, parse: (raw: string) => T, show: (v: T) => string): Ref<T> {
  const raw = read(key)
  const r = ref(raw === null ? initial : parse(raw)) as Ref<T>
  watch(r, (v) => write(key, show(v)))
  return r
}

// Module-level singletons: one source of truth however many components ask.
const speed = persisted('speed', SPEED_DEFAULT, (s) => clampSpeed(Number(s)), String)
const script = persisted('script', '', (s) => s, (s) => s)

export function useSettings() {
  return { speed, script }
}
