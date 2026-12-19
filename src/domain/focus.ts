import { useEffect, useReducer } from 'react'

const STORAGE_KEY = 'dayform:focus:v1'
const MINUTE = 60_000

type Timer = { minutes: number; remainingMs: number } & (
  { state: 'running'; deadline: number } | { state: 'ready' | 'paused' | 'finished'; deadline: null }
)

type Action =
  | { type: 'start' | 'pause' | 'tick'; now: number }
  | { type: 'reset' }
  | { type: 'setMinutes'; minutes: number }

function ready(minutes = 25): Timer {
  return { state: 'ready', minutes, remainingMs: minutes * MINUTE, deadline: null }
}

function finished(minutes: number): Timer {
  return { state: 'finished', minutes, remainingMs: 0, deadline: null }
}

export function focusReducer(timer: Timer, action: Action): Timer {
  const { minutes } = timer
  switch (action.type) {
    case 'setMinutes':
      if (!Number.isFinite(action.minutes)) return timer
      return ready(Math.max(1, Math.min(120, Math.round(action.minutes))))
    case 'reset':
      return ready(minutes)
    case 'start': {
      if (timer.state === 'running') return timer
      const remainingMs = timer.state === 'paused' ? timer.remainingMs : minutes * MINUTE
      return { state: 'running', minutes, remainingMs, deadline: action.now + remainingMs }
    }
    case 'tick':
    case 'pause': {
      if (timer.state !== 'running') return timer
      const remainingMs = Math.min(timer.deadline - action.now, minutes * MINUTE)
      if (remainingMs <= 0) return finished(minutes)
      if (action.type === 'pause') return { state: 'paused', minutes, remainingMs, deadline: null }
      return { ...timer, remainingMs }
    }
  }
}

// While running, only the deadline is authoritative. This string stays the same
// on every tick, so React writes storage only when the session actually changes.
export function serializeFocus(timer: Timer): string {
  const { minutes, state, deadline } = timer
  return JSON.stringify({
    minutes,
    state,
    deadline,
    remainingMs: state === 'paused' ? timer.remainingMs : undefined,
  })
}

export function restoreFocus(raw: string | null, now: number): Timer {
  if (!raw) return ready()
  try {
    const snapshot = JSON.parse(raw)
    const { minutes, state, deadline, remainingMs } = snapshot
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) return ready()
    if (state === 'ready') return ready(minutes)
    if (state === 'finished') return finished(minutes)
    if (
      state === 'paused' &&
      Number.isInteger(remainingMs) &&
      remainingMs > 0 &&
      remainingMs <= minutes * MINUTE
    ) {
      return { state, minutes, remainingMs, deadline: null }
    }
    if (
      state === 'running' &&
      Number.isSafeInteger(deadline) &&
      deadline > 0 &&
      deadline <= now + minutes * MINUTE
    ) {
      return deadline <= now
        ? finished(minutes)
        : { state, minutes, remainingMs: deadline - now, deadline }
    }
  } catch {
    // Malformed or obsolete session data can be discarded independently of tasks.
  }
  return ready()
}

function loadFocus(): Timer {
  try {
    return restoreFocus(sessionStorage.getItem(STORAGE_KEY), Date.now())
  } catch {
    return ready()
  }
}

export function useFocusTimer() {
  const [timer, dispatch] = useReducer(focusReducer, undefined, loadFocus)
  const snapshot = serializeFocus(timer)
  const { deadline } = timer

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, snapshot)
    } catch {
      // When browser storage is unavailable, this tab can still run the timer.
    }
  }, [snapshot])

  useEffect(() => {
    if (deadline === null) return
    let timeout: number
    const refresh = () => {
      window.clearTimeout(timeout)
      const now = Date.now()
      dispatch({ type: 'tick', now })
      const left = deadline - now
      // Wake at the next displayed second, including a fractional first second
      // after a pause. A late wakeup catches up in a single transition.
      if (left > 0) timeout = window.setTimeout(refresh, left % 1000 || 1000)
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('pageshow', refresh)
    return () => {
      window.clearTimeout(timeout)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('pageshow', refresh)
    }
  }, [deadline])

  return {
    minutes: timer.minutes,
    seconds: Math.ceil(timer.remainingMs / 1000),
    state: timer.state,
    start: () => dispatch({ type: 'start', now: Date.now() }),
    pause: () => dispatch({ type: 'pause', now: Date.now() }),
    reset: () => dispatch({ type: 'reset' }),
    setMinutes: (minutes: number) => dispatch({ type: 'setMinutes', minutes }),
  }
}
