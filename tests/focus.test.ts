import { describe, expect, it } from 'vitest'
import { focusReducer, restoreFocus, serializeFocus } from '../src/domain/focus'

const now = 1_700_000_000_000
const initial = restoreFocus(null, now)
const ready = focusReducer(initial, { type: 'setMinutes', minutes: 1 })
const running = focusReducer(ready, { type: 'start', now })

describe('focus timer', () => {
  it('starts ready for 25 minutes and clamps configured minutes to whole values from 1 through 120', () => {
    expect(initial).toEqual({ state: 'ready', minutes: 25, deadline: null, remainingMs: 1_500_000 })
    for (const [input, expected] of [
      [0, 1],
      [-5, 1],
      [20.6, 21],
      [120, 120],
      [200, 120],
    ]) {
      const result = focusReducer(running, { type: 'setMinutes', minutes: input })
      expect(result).toEqual({
        state: 'ready',
        minutes: expected,
        remainingMs: expected * 60_000,
        deadline: null,
      })
    }
    for (const minutes of [NaN, Infinity, -Infinity]) {
      expect(focusReducer(running, { type: 'setMinutes', minutes })).toBe(running)
    }
  })

  it('catches up after background throttling, even when ticks are skipped', () => {
    expect(running.deadline).toBe(now + 60_000)
    const late = focusReducer(running, { type: 'tick', now: now + 59_990 })
    expect(late.remainingMs).toBe(10)
    expect(serializeFocus(late)).toBe(serializeFocus(running))
    expect(focusReducer(late, { type: 'tick', now: now + 90_000 })).toEqual({
      state: 'finished',
      minutes: 1,
      deadline: null,
      remainingMs: 0,
    })
  })

  it('resumes with the exact remaining fraction of a second after a pause and reload', () => {
    const paused = focusReducer(running, { type: 'pause', now: now + 12_345 })
    expect(paused).toEqual({ state: 'paused', minutes: 1, deadline: null, remainingMs: 47_655 })
    const restored = restoreFocus(serializeFocus(paused), now + 120_000)
    expect(restored).toEqual(paused)
    expect(focusReducer(restored, { type: 'tick', now: now + 120_000 })).toBe(restored)
    const resumed = focusReducer(restored, { type: 'start', now: now + 121_000 })
    expect(resumed.deadline).toBe(now + 168_655)
    expect(focusReducer(resumed, { type: 'tick', now: now + 168_655 }).state).toBe('finished')
  })

  it('reconstructs a running countdown from its deadline, including expiry while closed', () => {
    const snapshot = serializeFocus(running)
    expect(restoreFocus(snapshot, now + 42_000)).toEqual({ ...running, remainingMs: 18_000 })
    expect(restoreFocus(snapshot, now + 60_000)).toMatchObject({ state: 'finished', remainingMs: 0 })
    expect(restoreFocus(snapshot, now + 9_000_000).state).toBe('finished')
    expect(restoreFocus(serializeFocus(ready), now)).toEqual(ready)
  })

  it('ignores double starts, stale ticks and repeat pauses, and restarts a finished session', () => {
    expect(focusReducer(running, { type: 'start', now: now + 12_000 })).toBe(running)
    const ended = focusReducer(running, { type: 'pause', now: now + 60_000 })
    expect(ended.state).toBe('finished')
    expect(restoreFocus(serializeFocus(ended), now)).toEqual(ended)
    expect(focusReducer(ended, { type: 'tick', now: now + 62_000 })).toBe(ended)
    expect(focusReducer(ended, { type: 'pause', now: now + 62_000 })).toBe(ended)
    expect(focusReducer(ended, { type: 'start', now: now + 62_000 }).deadline).toBe(now + 122_000)
    const reset = focusReducer(running, { type: 'reset' })
    expect(reset).toEqual(ready)
    expect(focusReducer(reset, { type: 'tick', now: now + 5_000 })).toBe(reset)
  })

  it('recovers safely from malformed, unsupported or impossible persisted values', () => {
    for (const raw of [
      null,
      '',
      '{',
      'null',
      '[]',
      'false',
      ...[
        { state: 'ready', minutes: '20' },
        { state: 'ready', minutes: 0 },
        { state: 'ready', minutes: 120.5 },
        { state: 'missing', minutes: 10 },
        { state: 'paused', minutes: 1, remainingMs: 0 },
        { state: 'paused', minutes: 1, remainingMs: 60_001 },
        { state: 'paused', minutes: 1, remainingMs: '5' },
        { state: 'running', minutes: 1, deadline: null },
        { state: 'running', minutes: 1, deadline: now + 60_001 },
        { state: 'running', minutes: 1, deadline: -1 },
      ].map(data => JSON.stringify(data)),
    ])
      expect(restoreFocus(raw, now)).toEqual(initial)
  })
})
