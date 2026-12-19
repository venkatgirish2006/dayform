import { describe, expect, it } from 'vitest'
import {
  percentageLabels,
  activityScale,
  offsetDay,
  weekDates,
  weekReport,
} from '../src/domain/insights'
import type { Task } from '../src/domain/types'

function task(id: string, overrides: Partial<Task>): Task {
  return {
    id,
    title: id,
    date: '2026-12-19',
    category: 'Work',
    priority: 'medium',
    duration: 30,
    start: null,
    locked: false,
    earliest: null,
    deadline: null,
    done: false,
    notes: '',
    ...overrides,
  }
}

describe('calendar weeks', () => {
  it('uses Monday through Sunday across a year boundary', () => {
    const dates = [
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]
    for (const date of dates) expect(weekDates(date)).toEqual(dates)
  })

  it('does not skip a date around leap days or daylight saving', () => {
    expect(offsetDay('2024-03-01', -1)).toBe('2024-02-29')
    expect(offsetDay('2026-03-08', 1)).toBe('2026-03-09')
    expect(offsetDay('2026-11-01', 1)).toBe('2026-11-02')
    expect(offsetDay('2027-01-03', -7)).toBe('2026-12-27')
  })
})

describe('weekly insights', () => {
  it('separates calendar time from incomplete queue time and includes completed unplaced tasks', () => {
    const tasks = [
      task('a', { start: 0, done: true }),
      task('b', { start: 60, category: 'Learning', duration: 60 }),
      task('c', { date: '2026-12-14', category: 'Health', done: true }),
      task('d', { date: '2026-12-20', category: 'Personal', duration: 120 }),
      task('outside', { date: '2026-12-21', duration: 120 }),
      task('previous', { date: '2026-12-13', done: true }),
    ]
    const week = weekReport(tasks, '2026-12-19')
    expect(week).toMatchObject({
      count: 4,
      done: 2,
      minutes: 240,
      doneMinutes: 60,
      scheduled: 2,
      scheduledMinutes: 90,
      queued: 1,
      queuedMinutes: 120,
    })
    expect(week.days[5]).toMatchObject({ count: 2, minutes: 90, done: 1, queued: 0 })
    expect(week.days[0]).toMatchObject({ minutes: 30, doneMinutes: 30, queued: 0 })
    expect(week.breakdown[0]).toEqual({ category: 'Personal', minutes: 120, share: 0.5 })
    expect(week.breakdown.reduce((sum, c) => sum + c.share, 0)).toBeCloseTo(1)
    expect(week.days.reduce((sum, day) => sum + day.minutes, 0)).toBe(week.minutes)
  })

  it('keeps all seven days and finite shares in an empty week', () => {
    const week = weekReport([], '2026-01-01')
    expect(week.days).toHaveLength(7)
    expect(week.minutes).toBe(0)
    expect(week.breakdown.every(c => c.share === 0)).toBe(true)
  })

  it.each([0, 5, 10, 55, 60, 145, 220, 1440, 4300, 100000])(
    'covers %i minutes with equal, positive grid intervals',
    peak => {
      const scale = activityScale(peak)
      expect(scale[0]!).toBeGreaterThanOrEqual(peak)
      expect(scale[4]).toBe(0)
      expect(scale[3]!).toBeGreaterThan(0)
      expect(scale.map(n => n / scale[3]!)).toEqual([4, 3, 2, 1, 0])
    },
  )
})

it('apportions rounded percentages without losing or inventing a point', () => {
  expect(percentageLabels([1, 1, 1, 0])).toEqual([34, 33, 33, 0])
  expect(percentageLabels([0, 0])).toEqual([0, 0])
  expect(percentageLabels([990, 485, 285, 195])).toEqual([51, 25, 14, 10])
})
