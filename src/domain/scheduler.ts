import type { Hours, Task } from './types'

type Interval = { start: number; end: number }
type Plan = Map<Task, number>
type Mode = 'fill' | 'reflow'

const EXACT_LIMIT = 16
const DAY = 24 * 60
const priority = { high: 2, medium: 1, low: 0 }

function openings(tasks: Task[], hours: Hours): Interval[] {
  const busy = tasks.flatMap(t =>
    t.start === null ? [] : [{ start: t.start, end: t.start + t.duration }],
  )
  const slots: Interval[] = []
  let cursor = hours.start
  for (const block of busy.sort((a, b) => a.start - b.start)) {
    const end = Math.min(hours.end, block.start - hours.gap)
    if (cursor < end) slots.push({ start: cursor, end })
    cursor = Math.max(cursor, block.end + hours.gap)
    if (cursor >= hours.end) return slots
  }
  if (cursor < hours.end) slots.push({ start: cursor, end: hours.end })
  return slots
}

// Intersect the task's allowed window with an opening. The end is exclusive.
function windowFor(t: Task, slot: Interval): Interval {
  return {
    start: Math.max(slot.start, t.earliest ?? 0),
    end: Math.min(slot.end, t.deadline ?? DAY),
  }
}

// Map each possible ready minute to the first legal start at or after it.
// Filling across a gap lets a DP transition skip any number of fixed blocks.
function nextStarts(t: Task, slots: Interval[], end: number): Int16Array {
  const starts = new Int16Array(end + 1).fill(-1)
  let cursor = 0
  for (const slot of slots) {
    const window = windowFor(t, slot)
    const last = window.end - t.duration
    if (last < window.start) continue
    starts.fill(window.start, cursor, window.start)
    for (let m = window.start; m <= last; m++) starts[m] = m
    cursor = last + 1
  }
  return starts
}

// A digit for each objective. At most DAY positive-length tasks fit in a day,
// so a gain of one in a higher digit outweighs every possible lower digit.
function value(t: Task): number {
  const base = DAY + 1
  return (t.start === null ? 0 : base ** 3) + base ** priority[t.priority]
}

function score(plan: Plan): number {
  let sum = 0
  for (const t of plan.keys()) sum += value(t)
  return sum
}

function exact(tasks: Task[], slots: Interval[], hours: Hours): Plan {
  const starts = tasks.map(t => nextStarts(t, slots, hours.end))
  const weights = tasks.map(value)
  const size = 1 << tasks.length
  // ready[mask] is the earliest time another task can start after this subset.
  // A later finish of the same subset can never unlock an earlier start.
  const ready = new Int16Array(size).fill(32_767)
  const scores = new Float64Array(size)
  const last = new Uint8Array(size)
  ready[0] = hours.start
  let best = 0

  for (let mask = 0; mask < size; mask++) {
    if (scores[mask] > scores[best] || (scores[mask] === scores[best] && ready[mask] < ready[best]))
      best = mask
    if (ready[mask] >= hours.end) continue
    // Removing the lowest set bit visits each remaining task exactly once.
    for (let remaining = (size - 1) ^ mask; remaining; remaining &= remaining - 1) {
      const bit = remaining & -remaining
      const i = 31 - Math.clz32(bit)
      const start = starts[i][ready[mask]]
      if (start === -1) continue
      const next = mask | bit
      const finish = start + tasks[i].duration + hours.gap
      if (finish < ready[next]) {
        ready[next] = finish
        scores[next] = scores[mask] + weights[i]
        last[next] = i
      }
    }
  }

  const plan: Plan = new Map()
  while (best) {
    const i = last[best]
    plan.set(tasks[i], ready[best] - hours.gap - tasks[i].duration)
    best ^= 1 << i
  }
  return plan
}

// Take a task out of a free interval, retaining usable fragments on either side.
function reserve(slots: Interval[], index: number, start: number, duration: number, gap: number) {
  const slot = slots[index]
  const end = start + duration
  const parts: Interval[] = []
  if (slot.start < start - gap) parts.push({ start: slot.start, end: start - gap })
  if (end + gap < slot.end) parts.push({ start: end + gap, end: slot.end })
  slots.splice(index, 1, ...parts)
}

function firstFit(tasks: Task[], available: Interval[], gap: number): Plan {
  const slots = [...available]
  const plan: Plan = new Map()
  for (const t of tasks) {
    for (let i = 0; i < slots.length; i++) {
      const { start, end } = windowFor(t, slots[i])
      if (start + t.duration > end) continue
      reserve(slots, i, start, t.duration, gap)
      plan.set(t, start)
      break
    }
  }
  return plan
}

function solve(tasks: Task[], slots: Interval[], hours: Hours): Plan {
  const ordered = tasks.filter(t =>
    slots.some(slot => {
      const { start, end } = windowFor(t, slot)
      return start + t.duration <= end
    }),
  )
  const byDeadline = (a: Task, b: Task) => (a.deadline ?? DAY) - (b.deadline ?? DAY)
  ordered.sort((a, b) => value(b) - value(a) || byDeadline(a, b))
  if (ordered.length <= EXACT_LIMIT) return exact(ordered, slots, hours)

  const urgent = firstFit(ordered, slots, hours.gap)
  ordered.sort((a, b) => value(b) - value(a) || a.duration - b.duration || byDeadline(a, b))
  const short = firstFit(ordered, slots, hours.gap)
  return score(short) > score(urgent) ? short : urgent
}

function keepStarts(movable: Task[], slots: Interval[], hours: Hours, held: Task[]): Plan | null {
  const remaining = [...slots]
  const retained: Plan = new Map()
  for (const t of held) {
    const start = t.start
    if (start === null) continue
    const i = remaining.findIndex(slot => {
      const window = windowFor(t, slot)
      return window.start <= start && start + t.duration <= window.end
    })
    if (i === -1) return null
    reserve(remaining, i, start, t.duration, hours.gap)
    retained.set(t, start)
  }
  const rest = movable.filter(t => !retained.has(t))
  for (const [task, start] of solve(rest, remaining, hours)) retained.set(task, start)
  return retained
}

function reflow(movable: Task[], slots: Interval[], hours: Hours): Plan {
  const existing = movable.filter(t => t.start !== null)
  if (!existing.length) return solve(movable, slots, hours)

  // Try the least disruptive plan first, if the original placements are still legal.
  const unchanged = keepStarts(movable, slots, hours, existing)
  if (unchanged?.size === movable.length) return unchanged
  let best = solve(movable, slots, hours)
  const target = score(best)
  if (unchanged && score(unchanged) >= target) return unchanged
  if (movable.length > EXACT_LIMIT) return best

  // Preserve individual starts in priority order whenever doing so still
  // admits an optimal schedule. A later change cannot undo an earlier hold.
  const held: Task[] = []
  for (const t of existing.sort((a, b) => value(b) - value(a))) {
    if (best.get(t) !== t.start) {
      const proposal = keepStarts(movable, slots, hours, [...held, t])
      if (!proposal || score(proposal) !== target) continue
      best = proposal
    }
    held.push(t)
  }
  return best
}

function reason(t: Task, hours: Hours, slots: Interval[]): string {
  if (t.locked) return 'Unlock this task before auto-planning.'
  const { start, end } = windowFor(t, hours)
  if (end <= start) return 'Its time window falls outside planning hours.'
  if (end - start < t.duration) return `Only ${end - start} min in its window. Needs ${t.duration} min.`
  let longest = 0
  for (const slot of slots) {
    const window = windowFor(t, slot)
    longest = Math.max(longest, window.end - window.start)
  }
  if (!longest) return 'No free time left in its window.'
  return `Needs ${t.duration} min. Longest opening is ${longest} min.`
}

/** Plan one local date, preserving input order. The input is never mutated. */
export function schedule(
  tasks: Task[],
  hours: Hours,
  mode: Mode = 'fill',
): {
  tasks: Task[]
  reasons: Record<string, string>
} {
  const isFixed = (t: Task) => t.done || t.locked || (mode === 'fill' && t.start !== null)
  const fixed: Task[] = []
  const movable: Task[] = []
  for (const t of tasks) {
    if (isFixed(t)) fixed.push(t)
    else movable.push(t)
  }
  const slots = openings(fixed, hours)
  const plan = mode === 'fill' ? solve(movable, slots, hours) : reflow(movable, slots, hours)
  const result = tasks.map(t => {
    if (isFixed(t)) return t
    const start = plan.get(t) ?? null
    return start === t.start ? t : { ...t, start }
  })
  const remaining = openings(result, hours)
  const reasons: Record<string, string> = Object.create(null)
  for (const t of result) {
    if (!t.done && t.start === null) reasons[t.id] = reason(t, hours, remaining)
  }
  return { tasks: result, reasons }
}
