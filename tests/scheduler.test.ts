import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { schedule } from '../src/domain/scheduler'
import type { Hours, Task } from '../src/domain/types'

const morning: Hours = { start: 480, end: 600, gap: 0 }

function task(id: string, overrides: Partial<Task> = {}): Task {
  return {
    id,
    title: id,
    date: '2026-12-19',
    category: 'Work',
    priority: 'medium',
    duration: 30,
    start: null,
    locked: false,
    done: false,
    earliest: null,
    deadline: null,
    notes: '',
    ...overrides,
  }
}

describe('schedule', () => {
  it('can leave a high-priority job until later to fit a narrow appointment', () => {
    const tasks = [
      task('report', { priority: 'high', duration: 60 }),
      task('call', { deadline: 510, priority: 'low' }),
      task('check-in', { earliest: 570 }),
    ]
    const plan = schedule(tasks, morning)
    expect(plan.tasks.map(t => t.start)).toEqual([510, 480, 570])
    expect(Object.keys(plan.reasons)).toEqual([])
  })

  it('keeps done work, locked blocks and the completed queue out of both solvers', () => {
    const tasks = [
      task('done', { start: 480, done: true }),
      task('fixed', { start: 540, locked: true }),
      task('archived', { done: true }),
      task('new'),
    ]
    for (const mode of ['fill', 'reflow'] as const) {
      const { tasks: planned, reasons } = schedule(tasks, morning, mode)
      expect(planned.map(t => t.start)).toEqual([480, 540, null, 510])
      expect(Object.keys(reasons)).toEqual([])
    }
  })

  it('respects gaps across both boundaries of planning hours', () => {
    const tasks = [
      task('before', { start: 450, locked: true }),
      task('after', { start: 605, locked: true }),
      task('exact', { duration: 105, priority: 'high' }),
      task('overflow', { duration: 5 }),
    ]
    const plan = schedule(tasks, { ...morning, gap: 10 }, 'reflow')
    expect(plan.tasks.map(t => t.start)).toEqual([450, 605, 490, null])
    expect(plan.reasons.overflow).toContain('No free time')
  })

  it('does not reserve an extra buffer at the start or end of a day', () => {
    const plan = schedule([task('all-day', { duration: 1440 })], { start: 0, end: 1440, gap: 30 })
    expect(plan.tasks[0].start).toBe(0)
  })

  it('keeps previously planned work first, then prioritizes by count within each tier', () => {
    const tasks = [
      task('existing', { start: 480, priority: 'low' }),
      task('ambitious', { duration: 120, priority: 'high' }),
      task('important', { duration: 90, priority: 'high' }),
      task('quick', { duration: 5 }),
    ]
    expect(schedule(tasks, morning, 'reflow').tasks.map(t => t.start)).toEqual([480, null, 510, null])
  })

  it('moves flexible work for a better score and keeps old times on a tie', () => {
    const tasks = [task('movable', { start: 510 }), task('urgent', { duration: 60, deadline: 540 })]
    expect(schedule(tasks, morning).tasks.map(t => t.start)).toEqual([510, null])
    expect(schedule(tasks, morning, 'reflow').tasks.map(t => t.start)).toEqual([540, 480])
    const tie = [task('movable', { start: 555 }), task('short'), task('oversized', { duration: 180 })]
    expect(schedule(tie, morning, 'reflow').tasks.map(t => t.start)).toEqual([555, 480, null])
  })

  it('leaves unrelated appointments at their old times when one item needs to move', () => {
    const tasks = [
      task('movable', { start: 510 }),
      task('lunch', { start: 690 }),
      task('urgent', { duration: 60, deadline: 540 }),
    ]
    const { tasks: result } = schedule(tasks, { ...morning, end: 750 }, 'reflow')
    expect(result.map(t => t.start)).toEqual([540, 690, 480])
  })

  it('prefers the more important original time when a new gap separates adjacent blocks', () => {
    const tasks = [
      task('low', { start: 510, priority: 'low' }),
      task('high', { start: 540, priority: 'high' }),
    ]
    const { tasks: result } = schedule(tasks, { ...morning, gap: 5 }, 'reflow')
    expect(result.map(t => t.start)).toEqual([480, 540])
  })

  it('reconsiders flexible blocks when a change in hours invalidates their times', () => {
    const tasks = [task('early', { start: 360 }), task('late', { start: 780, locked: true })]
    expect(schedule(tasks, morning).tasks.map(t => t.start)).toEqual([360, 780])
    expect(schedule(tasks, morning, 'reflow').tasks.map(t => t.start)).toEqual([480, 780])
  })

  it('explains short windows, fragmentation and tasks outside planning hours', () => {
    const tasks = [
      task('meeting', { start: 530, duration: 20 }),
      task('constructor', { duration: 60 }),
      task('__proto__', { earliest: 585 }),
      task('early', { deadline: 475 }),
    ]
    const { reasons } = schedule(tasks, morning)
    expect(reasons['constructor']).toContain('50 min')
    expect(reasons['__proto__']).toContain('15 min')
    expect(reasons.early).toContain('planning hours')
    expect(Object.keys(reasons)).toHaveLength(3)
  })

  it('handles the exact search limit and switches to the better greedy plan above it', () => {
    const tasks = [task('long', { duration: 120, deadline: 600 })]
    for (let i = 0; i < 16; i++) tasks.push(task(String(i), { duration: 5 }))
    for (const size of [16, 17]) {
      const result = schedule(tasks.slice(0, size), morning)
      expect(result.tasks[0].start).toBeNull()
      expect(result.tasks.slice(1).every(t => t.start !== null)).toBe(true)
    }
  })

  it('respects fixed blocks and gaps even when hundreds of candidates trigger the fallback', () => {
    const tasks = [
      task('locked', { start: 540, locked: true }),
      ...Array.from({ length: 500 }, (_, i) =>
        task(String(i), {
          duration: ((i % 6) + 1) * 5,
          earliest: i % 2 ? 510 : null,
          deadline: i % 3 ? null : 540,
        }),
      ),
    ]
    const hours = { ...morning, gap: 5 }
    const result = schedule(tasks, hours)
    expect(result.tasks[0].start).toBe(540)
    const placed = result.tasks.filter(t => t.start !== null).sort((a, b) => a.start! - b.start!)
    expect(placed.length + Object.keys(result.reasons).length).toBe(tasks.length)
    for (const [i, t] of placed.entries()) {
      expect(t.start!).toBeGreaterThanOrEqual(t.earliest ?? hours.start)
      expect(t.start! + t.duration).toBeLessThanOrEqual(t.deadline ?? hours.end)
      if (i > 0)
        expect(t.start! - placed[i - 1].start! - placed[i - 1].duration).toBeGreaterThanOrEqual(5)
    }
  })
})

// Independent oracle for a tiny day. Enumerate every grid start and the option
// of skipping each job, without relying on the scheduler's interval or DP code.
type Mode = 'fill' | 'reflow'
const isFixed = (t: Task, mode: Mode) => t.done || t.locked || (mode === 'fill' && t.start !== null)

function objective(tasks: Task[], originals: Task[]) {
  const planned = tasks.filter(t => t.start !== null)
  const tiers = ['high', 'medium', 'low'] as const
  const prior = originals
    .filter(t => t.start !== null)
    .sort((a, b) => tiers.indexOf(a.priority) - tiers.indexOf(b.priority))
  return [
    planned.filter(t => originals.some(old => old.id === t.id && old.start !== null)).length,
    ...tiers.map(p => planned.filter(t => t.priority === p).length),
    ...prior.map(t => Number(planned.some(now => now.id === t.id && now.start === t.start))),
  ]
}

function bruteForce(tasks: Task[], hours: Hours, mode: Mode) {
  const chosen = tasks.filter(t => isFixed(t, mode) && t.start !== null)
  const options = tasks.filter(t => !isFixed(t, mode))
  let best = objective(chosen, tasks)
  function search(i: number) {
    if (i === options.length) {
      const score = objective(chosen, tasks)
      const differing = score.findIndex((v, j) => v !== best[j])
      if (differing >= 0 && score[differing] > best[differing]) best = score
      return
    }
    search(i + 1)
    const t = options[i]
    for (let start = hours.start; start + t.duration <= hours.end; start += 5) {
      if (start < (t.earliest ?? 0) || start + t.duration > (t.deadline ?? 1440)) continue
      if (
        chosen.some(
          b => start < b.start! + b.duration + hours.gap && b.start! < start + t.duration + hours.gap,
        )
      )
        continue
      chosen.push({ ...t, start })
      search(i + 1)
      chosen.pop()
    }
  }
  search(0)
  return best
}

const workload = fc
  .array(
    fc.record({
      priority: fc.constantFrom('high', 'medium', 'low'),
      kind: fc.constantFrom('queue', 'queue', 'queue', 'planned', 'fixed', 'done'),
      duration: fc.integer({ min: 1, max: 5 }),
      release: fc.integer({ min: 0, max: 8 }),
      slack: fc.integer({ min: 0, max: 4 }),
      bounded: fc.boolean(),
    }),
    { maxLength: 5 },
  )
  .map(rows =>
    rows.map((row, i) => {
      const queued = row.kind === 'queue'
      const earliest = queued && row.bounded ? 480 + row.release * 5 : null
      return task(String(i), {
        start: queued ? null : 480 + i * 10,
        duration: queued ? row.duration * 5 : 5,
        priority: row.priority,
        earliest,
        deadline: earliest === null ? null : earliest + (row.duration + row.slack) * 5,
        done: row.kind === 'done',
        locked: row.kind === 'fixed',
      })
    }),
  )

describe.each(['fill', 'reflow'] as const)('%s invariants', mode => {
  it('matches exhaustive search on small calendars and never violates a constraint', () => {
    fc.assert(
      fc.property(workload, fc.constantFrom(0, 5, 10), (input, gap) => {
        const hours = { start: 480, end: 530, gap }
        const original = structuredClone(input)
        const plan = schedule(input, hours, mode)
        expect(input).toEqual(original)
        expect(schedule(input, hours, mode)).toEqual(plan)
        expect(plan.tasks.map(t => t.id)).toEqual(input.map(t => t.id))
        expect(objective(plan.tasks, input)).toEqual(bruteForce(original, hours, mode))
        for (const [i, t] of plan.tasks.entries()) {
          expect(Object.hasOwn(plan.reasons, t.id)).toBe(t.start === null && !t.done)
          if (isFixed(input[i], mode)) {
            expect(t).toEqual(input[i])
            continue
          }
          const start = t.start
          if (start === null) continue
          expect(start).toBeGreaterThanOrEqual(Math.max(hours.start, t.earliest ?? 0))
          expect(start + t.duration).toBeLessThanOrEqual(Math.min(hours.end, t.deadline ?? 1440))
          for (const other of plan.tasks) {
            if (other.start === null || t === other) continue
            expect(
              start + t.duration + gap <= other.start || other.start + other.duration + gap <= start,
            ).toBe(true)
          }
        }
      }),
      { seed: 20261219, numRuns: 200 },
    )
  })
})
