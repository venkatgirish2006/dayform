import type { Hours, Task } from './types'
import { byStart } from './day'

// A piecewise time scale gives even a five-minute event a usable touch target.
// Empty intervals and long events keep the normal pixels-per-minute scale.
export function makeTimeline(tasks: Task[], hours: Hours) {
  const blocks = tasks.filter((t): t is Task & { start: number } => t.start !== null).sort(byStart)
  const start = Math.floor(Math.min(hours.start, blocks[0]?.start ?? 1440) / 60) * 60
  const last = blocks.at(-1)
  const end = Math.ceil(Math.max(hours.end, last ? last.start + last.duration : 0) / 60) * 60
  const scale = 1.55
  const stretches = blocks
    .map(t => ({
      start: t.start,
      duration: t.duration,
      extra: Math.max(0, 48 - t.duration * scale),
    }))
    .filter(t => t.extra > 0)
  function position(t: number) {
    return (
      (t - start) * scale +
      stretches.reduce(
        (sum, s) => sum + s.extra * Math.min(1, Math.max(0, (t - s.start) / s.duration)),
        0,
      )
    )
  }
  function minuteAt(y: number) {
    let best = start
    let distance = Infinity
    for (let minute = start; minute < end; minute += 5) {
      const delta = Math.abs(position(minute) - y)
      if (delta < distance) {
        best = minute
        distance = delta
      }
    }
    return best
  }
  const ticks = Array.from({ length: (end - start) / 60 + 1 }, (_, i) => start + i * 60)
  return { blocks, start, end, ticks, position, minuteAt }
}
