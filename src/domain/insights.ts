import { categories, type Task } from './types'

// A task day is a calendar label, not a timestamp. Use UTC calendar arithmetic
// throughout, so a daylight-saving change cannot duplicate or skip a day.
export function offsetDay(date: string, days: number): string {
  const calendar = new Date(date + 'T00:00:00Z')
  calendar.setUTCDate(calendar.getUTCDate() + days)
  return calendar.toISOString().slice(0, 10)
}

export function weekDates(date: string): string[] {
  const weekday = new Date(date + 'T00:00:00Z').getUTCDay()
  const monday = offsetDay(date, -((weekday + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => offsetDay(monday, i))
}

function totals(tasks: Task[]) {
  const counts = {
    count: tasks.length,
    minutes: 0,
    done: 0,
    doneMinutes: 0,
    scheduled: 0,
    scheduledMinutes: 0,
    queued: 0,
    queuedMinutes: 0,
  }
  for (const task of tasks) {
    counts.minutes += task.duration
    if (task.done) {
      counts.done++
      counts.doneMinutes += task.duration
    }
    if (task.start !== null) {
      counts.scheduled++
      counts.scheduledMinutes += task.duration
    } else if (!task.done) {
      counts.queued++
      counts.queuedMinutes += task.duration
    }
  }
  return counts
}

export function weekReport(tasks: Task[], date: string) {
  const dates = weekDates(date)
  const week = tasks.filter(task => dates.includes(task.date))
  const days = dates.map(day => ({
    date: day,
    ...totals(week.filter(task => task.date === day)),
  }))
  const { minutes, ...counts } = totals(week)
  const breakdown = categories
    .map(category => {
      const duration = week.reduce(
        (sum, task) => (task.category === category ? sum + task.duration : sum),
        0,
      )
      return { category, minutes: duration, share: minutes ? duration / minutes : 0 }
    })
    .sort((a, b) => b.minutes - a.minutes)
  return { days, minutes, ...counts, breakdown }
}

// Four equal intervals keep tick labels readable even for a very large backlog.
export function activityScale(peakMinutes: number): number[] {
  const minimum = peakMinutes / 4
  const step =
    [5, 10, 15, 30, 60, 120, 180, 240, 360, 480, 720].find(n => n >= minimum) ??
    Math.ceil(minimum / 1440) * 1440
  return [4, 3, 2, 1, 0].map(multiple => multiple * step)
}

// Give leftover percentage points to the largest fractional remainders.
// The displayed shares then add up to exactly 100 for every nonempty week.
export function percentageLabels(values: number[]): number[] {
  const total = values.reduce((sum, n) => sum + n, 0)
  if (total === 0) return values.map(() => 0)
  const labels = values.map(n => Math.floor((100 * n) / total))
  const order = values
    .map((n, i) => ({ i, remainder: (n * 100) % total }))
    .sort((a, b) => b.remainder - a.remainder)
  const missing = 100 - labels.reduce((sum, n) => sum + n, 0)
  for (const { i } of order.slice(0, missing)) labels[i]++
  return labels
}
