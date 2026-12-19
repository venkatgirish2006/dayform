import type { Task } from '../domain/types'

function escapeText(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replace(/\r\n?|\n/g, '\\n')
    .replace(/([,;])/g, '\\$1')
    .replace(/\p{Cc}/gu, char => (char === '\t' ? char : ''))
}

// RFC 5545 §3.1 limits physical lines to 75 octets. A continuation's leading
// space also counts. Iterate by code point to keep UTF-8 sequences together.
function fold(line: string): string {
  let bytes = 0
  let result = ''
  for (const char of line) {
    const point = char.codePointAt(0)!
    const width = point < 128 ? 1 : point < 2048 ? 2 : point < 65536 ? 3 : 4
    if (bytes + width > 75) {
      result += '\r\n '
      bytes = 1
    }
    result += char
    bytes += width
  }
  return result
}

// Use UTC arithmetic only for civil-date rollover. Export floating times
// so e.g. a 09:00 block remains 09:00 in the importing calendar's time zone.
function localTime(date: string, minutes: number): string {
  const time = new Date(`${date}T00:00:00Z`)
  time.setUTCMinutes(minutes)
  return time.toISOString().slice(0, 19).replace(/[-:]/g, '')
}

export function toICS(tasks: Task[]): string {
  const timestamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Dayform//Daily Planner 1.0//EN',
    'CALSCALE:GREGORIAN',
  ]
  for (const task of tasks) {
    if (task.start === null) continue
    lines.push(
      'BEGIN:VEVENT',
      `UID:${escapeText(task.id)}@dayform.local`,
      `DTSTAMP:${timestamp}`,
      `DTSTART:${localTime(task.date, task.start)}`,
      `DTEND:${localTime(task.date, task.start + task.duration)}`,
      `SUMMARY:${escapeText(task.title)}`,
      `CATEGORIES:${escapeText(task.category)}`,
    )
    if (task.notes) lines.push(`DESCRIPTION:${escapeText(task.notes)}`)
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}
