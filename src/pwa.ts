import { ref, watch } from 'vue'
import { useRegisterSW } from 'virtual:pwa-register/vue'

// A composable (useRegisterSW needs a component), so call it from App.vue's setup.
//
// `isBusy` says when an automatic reload would be disruptive — here, while
// the teleprompter is open, since a reload mid-read would throw the reader
// back to the editor. A ready update waits (the header shows "Update
// available") and goes in as soon as the prompter closes.
export function setupPWAUpdates(isBusy: () => boolean = () => false) {
  const { needRefresh, updateServiceWorker } = useRegisterSW({
    immediate: true,
    onRegisteredSW(_url, reg) {
      // iOS keeps installed PWAs alive for a long time; without a periodic
      // update check an open app never notices a deploy.
      if (reg) setInterval(() => reg.update().catch(() => {}), 60_000)
    },
  })

  /** True while a downloaded update is waiting for a quiet moment. */
  const updateWaiting = ref(false)

  async function applyUpdate() {
    await updateServiceWorker(true)
  }

  function tryApply() {
    if (needRefresh.value && !isBusy()) void applyUpdate()
  }

  watch(needRefresh, (ready) => {
    updateWaiting.value = ready
    if (ready) tryApply()
  })
  watch(isBusy, () => tryApply())

  // The manual path. A polite updateServiceWorker(true) + reload often lands on
  // the same version on iOS: the old worker keeps control and replays the
  // precached bundle. This only runs when the user asked and version.json said
  // a newer build is live, so drop the worker and every cache outright.
  // localStorage (the script and speed) is untouched.
  async function reloadLatest() {
    try {
      const regs = (await navigator.serviceWorker?.getRegistrations?.()) ?? []
      await Promise.all(regs.map((r) => r.unregister()))
      if (typeof caches !== 'undefined') {
        await Promise.all((await caches.keys()).map((k) => caches.delete(k)))
      }
    } finally {
      const url = new URL(location.href)
      url.searchParams.set('fresh', Date.now().toString())
      location.replace(url.toString())
    }
  }

  return { reloadLatest, updateWaiting, applyUpdate }
}
