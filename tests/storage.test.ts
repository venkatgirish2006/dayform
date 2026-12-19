import 'fake-indexeddb/auto'
import { deleteDB } from 'idb'
import { afterEach, describe, expect, it } from 'vitest'
import type { PlannerData, Task } from '../src/domain/types'
import {
  ConflictError,
  openStore,
  parseBackup,
  toICS,
  validateData,
  type PlannerStore,
} from '../src/storage'

const block: Task = {
  id: 'task-1',
  title: 'Write tests',
  date: '2028-02-29',
  priority: 'medium',
  category: 'Work',
  start: 540,
  duration: 60,
  earliest: 540,
  deadline: 600,
  done: false,
  locked: false,
  notes: '',
}

function planner(...tasks: Task[]): PlannerData {
  return {
    version: 1,
    tasks,
    sample: false,
    hours: { start: 480, end: 1080, gap: 5 },
  }
}

describe('versioned planner backups', () => {
  it('round-trips plain JSON and accepts a UTF-8 byte order mark', () => {
    const data = planner(block, { ...block, id: 'queue', start: null })
    expect(parseBackup('\uFEFF' + JSON.stringify(data))).toEqual(data)
    expect(parseBackup(JSON.stringify(planner()))).toEqual(planner())
  })

  it.each([
    ['{', /JSON/],
    ['{"version":2}', /version/i],
    [JSON.stringify({ ...planner(), key: true }), /key/],
    [JSON.stringify({ ...planner(), sample: 'false' }), /sample/],
    [JSON.stringify({ ...planner(), hours: { start: 480, end: 535, gap: 0 } }), /one hour/],
    [JSON.stringify({ ...planner(), hours: { start: 0, end: 1440, gap: 65 } }), /gap/],
    [JSON.stringify({ ...planner(), hours: { start: 0, end: 1440, gap: 3 } }), /gap/],
  ])('rejects malformed input %s', (text, error) => {
    expect(() => parseBackup(text)).toThrow(error)
  })

  it.each([
    { date: '2027-02-29' },
    { date: '2028-13-01' },
    { date: '1899-12-31' },
    { date: '2101-01-01' },
    { date: '2001-1-01' },
    { id: 'bad id' },
    { duration: 0 },
    { duration: 6 },
    { start: 539 },
    { start: -5 },
    { title: ' ' },
    { title: '  untrimmed' },
    { title: 'x'.repeat(101) },
    { notes: 'x'.repeat(2001) },
    { extra: 4 },
    { priority: 'important' },
    { category: 'Other' },
    { locked: 1 },
    { done: null },
    { start: '540' },
    { earliest: -10 },
    { deadline: 1445 },
    { deadline: 599 },
  ])('identifies a malformed task in the backup (%j)', change => {
    const json = JSON.stringify(planner({ ...block, ...change } as Task))
    expect(() => parseBackup(json)).toThrow(/Task 1/)
  })

  it('checks lock and window invariants even for queued items', () => {
    expect(() => validateData(planner({ ...block, start: null, locked: true }))).toThrow(/locking/)
    expect(() => validateData(planner({ ...block, start: null, duration: 65 }))).toThrow(/longer/)
    expect(() => validateData(planner({ ...block, earliest: 545, deadline: 610 }))).toThrow(/window/)
    expect(() => validateData(planner({ ...block, start: 1435, deadline: null }))).toThrow(/midnight/)
  })

  it('enforces unique IDs globally and non-overlap only on the same date', () => {
    const tomorrow = { ...block, date: '2028-03-01' }
    expect(() => validateData(planner(block, tomorrow))).toThrow(/duplicate/)
    expect(() => validateData(planner(block, { ...tomorrow, id: 'other' }))).not.toThrow()
    const later = { ...block, id: 'other', start: 595, deadline: null, done: true }
    expect(() => validateData(planner(later, block))).toThrow(/overlaps/)
    expect(() => validateData(planner(block, { ...later, start: 600 }))).not.toThrow()
  })

  it('treats work hours and gaps as planning preferences, not import constraints', () => {
    const fullDay = { ...block, start: 0, earliest: null, duration: 1440, deadline: 1440 }
    expect(() => validateData(planner(fullDay))).not.toThrow()
  })
})

describe('IndexedDB compare-and-swap', () => {
  const stores: PlannerStore[] = []
  async function connect() {
    const store = await openStore()
    stores.push(store)
    return store
  }

  afterEach(async () => {
    for (const store of stores.splice(0)) store.close()
    await deleteDB('dayform')
  })

  it('persists an immutable snapshot and increments the revision after a reload', async () => {
    const first = await connect()
    expect(await first.load()).toBeNull()
    const data = planner({ ...block })
    const saving = first.save(data, 0)
    data.tasks[0]!.title = 'Uncommitted edit'
    expect(await saving).toBe(1)
    first.close()
    const second = await connect()
    expect(await second.load()).toEqual({ revision: 1, data: planner(block) })
    expect(await second.save(data, 1)).toBe(2)
    expect(await second.load()).toEqual({ revision: 2, data })
  })

  it('allows only one tab to create or update a given revision', async () => {
    const [a, b] = await Promise.all([connect(), connect()])
    for (const revision of [0, 1]) {
      const snapshots = [planner(block), planner()]
      const results = await Promise.allSettled([
        a.save(snapshots[0]!, revision),
        b.save(snapshots[1]!, revision),
      ])
      const committed = results.findIndex(result => result.status === 'fulfilled')
      expect(committed).toBeGreaterThanOrEqual(0)
      expect(results[1 - committed]).toMatchObject({
        status: 'rejected',
        reason: expect.any(ConflictError),
      })
      expect(await a.load()).toEqual({ revision: revision + 1, data: snapshots[committed] })
      expect(await b.load()).toEqual(await a.load())
    }
  })

  it('keeps the last good snapshot after failed validation and stale writes', async () => {
    const store = await connect()
    await store.save(planner(block), 0)
    await expect(store.save(planner(block, block), 1)).rejects.toThrow(/duplicate/)
    await expect(store.save(planner(), 0)).rejects.toBeInstanceOf(ConflictError)
    expect(await store.load()).toEqual({ revision: 1, data: planner(block) })
    expect(await store.save(planner(), 1)).toBe(2)
  })
})

describe('iCalendar export', () => {
  it('emits scheduled tasks with stable IDs and local wall times, including midnight rollover', () => {
    const midnight = { ...block, start: 1380, deadline: null, done: true }
    const ics = toICS([midnight, { ...block, id: 'queue', start: null }])
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1)
    expect(ics).toContain('UID:task-1@dayform.local\r\n')
    expect(ics).toMatch(/DTSTAMP:\d{8}T\d{6}Z\r\n/)
    expect(ics).toContain('DTSTART:20280229T230000\r\nDTEND:20280301T000000\r\n')
    expect(ics).not.toContain('queue')
    expect(ics).toMatch(/END:VEVENT\r\nEND:VCALENDAR\r\n$/)
    expect(toICS([{ ...midnight, date: '2028-12-31' }])).toContain('DTEND:20290101T000000')
  })

  it('escapes calendar text so pasted newlines cannot inject properties', () => {
    const ics = toICS([
      {
        ...block,
        title: 'Plan, test; ship\\repeat',
        notes: 'line one\r\nEND:VEVENT\nBEGIN:VEVENT\rnext\u0000',
      },
    ])
    expect(ics).toContain('SUMMARY:Plan\\, test\\; ship\\\\repeat\r\n')
    expect(ics).toContain('DESCRIPTION:line one\\nEND:VEVENT\\nBEGIN:VEVENT\\nnext\r\n')
    expect(ics.match(/\r\nBEGIN:VEVENT\r\n/g)).toHaveLength(1)
  })

  it('folds UTF-8 text at 75 octets without splitting characters', () => {
    const title = '東京🗓️é'.repeat(12)
    const notes = 'नमस्ते 🌼'.repeat(100)
    const ics = toICS([{ ...block, title, notes }])
    const encoder = new TextEncoder()
    for (const line of ics.split('\r\n')) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75)
    }
    const roundTrip = new TextDecoder().decode(encoder.encode(ics)).replaceAll('\r\n ', '')
    expect(roundTrip).toContain(`SUMMARY:${title}\r\n`)
    expect(roundTrip).toContain(`DESCRIPTION:${notes}\r\n`)
  })
})
