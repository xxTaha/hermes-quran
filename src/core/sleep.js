import { SLEEP_MODES } from './config.js'

// Sleep timer: wall-clock from the moment it is set; never persisted.
function createSleepTimer(s, later, onFire) {
  let cancelTick = null

  function clearTick() {
    cancelTick?.()
    cancelTick = null
  }

  function tick() {
    cancelTick = null
    const sl = s.sleep.get()
    if (typeof sl.mode !== 'number') return
    const left = sl.deadline - Date.now()
    s.sleepLeft.set(Math.max(0, left))
    if (left <= 0) {
      setSleep('off')
      onFire()
      return
    }
    cancelTick = later(tick, Math.max(16, Math.min(1000, left)))
  }

  function setSleep(mode) {
    clearTick()
    if (!SLEEP_MODES.includes(mode) || mode === 'off') {
      s.sleep.set({ mode: 'off', deadline: 0 })
      s.sleepLeft.set(0)
      return
    }
    if (mode === 'end') {
      s.sleep.set({ mode: 'end', deadline: 0 })
      s.sleepLeft.set(0)
      return
    }
    const deadline = Date.now() + mode * 60000
    s.sleep.set({ mode, deadline })
    s.sleepLeft.set(mode * 60000)
    cancelTick = later(tick, 1000)
  }

  return { setSleep, dispose: clearTick }
}

export { createSleepTimer }
