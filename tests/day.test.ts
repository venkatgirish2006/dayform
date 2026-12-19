import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import {
  durationLabel,
  inputTime,
  newTask,
  offsetDate,
  parseTime,
  sampleData,
  timeLabel,
  timeRange,
} from '../src/domain/day'
import { makeTimeline } from '../src/domain/timeline'
import { validateData } from '../src/storage'

describe('calendar helpers', () => {
  it('keeps wall dates across leap days, DST changes and new years', () => {
    expect(offsetDate('2028-03-01', -1)).toBe('2028-02-29')
    expect(offsetDate('2026-03-08', 1)).toBe('2026-03-09')
    expect(offsetDate('2026-11-01', 1)).toBe('2026-11-02')
    expect(offsetDate('2026-12-31', 1)).toBe('2027-01-01')
  })
  it('formats noon and midnight unambiguously', () => {
    expect(timeRange(690, 45)).toBe('11:30 AM – 12:15 PM')
    expect(timeLabel(1440)).toBe('12:00 AM')
    expect(durationLabel(0)).toBe('0m')
    expect(durationLabel(90)).toBe('1h 30m')
    for (let t = 0; t < 1440; t += 5) expect(parseTime(inputTime(t))).toBe(t)
  })
  it('loads a valid example week on each possible start day', () => {
    for (let i = 0; i < 7; i++) {
      const date = offsetDate('2026-12-28', i)
      const data = sampleData(date)
      validateData(data)
      expect(new Set(data.tasks.map(t => t.date)).size).toBe(7)
      expect(data.tasks.filter(t => t.date === date && t.start === null)).toHaveLength(4)
      expect(data.tasks.every(t => t.id.startsWith('sample-'))).toBe(true)
    }
  })
})

describe('timeline coordinate transform', () => {
  it('can round trip every drop position while giving short tasks enough space', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 276 }), fc.integer({ min: 1, max: 12 }), (slot, length) => {
        const task = { ...newTask('2026-10-01', slot * 5), duration: length * 5 }
        const { position, minuteAt, start, end } = makeTimeline([task], {
          start: 480,
          end: 1140,
          gap: 5,
        })
        expect(position(slot * 5 + task.duration) - position(slot * 5)).toBeGreaterThanOrEqual(47.99)
        for (let t = start; t < end; t += 5) {
          expect(position(t + 5)).toBeGreaterThan(position(t))
          expect(minuteAt(position(t))).toBe(t)
        }
      }),
      { numRuns: 24, seed: 771 },
    )
  })
  it('clamps drops at the end of a day and fits the last block into it', () => {
    const view = makeTimeline([], { start: 0, end: 1440, gap: 0 })
    const start = view.minuteAt(view.position(1440))
    expect(start).toBe(1435)
    expect(newTask('2026-12-19', start).duration).toBe(5)
  })
})
