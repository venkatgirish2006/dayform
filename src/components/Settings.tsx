import { useRef, useState } from 'react'
import { CalendarArrowDown, Download, FileUp } from 'lucide-react'
import { inputTime, parseTime } from '../domain/day'
import type { PlannerData } from '../domain/types'
import { parseBackup, toICS } from '../storage'
import { ErrorText, Modal } from './shared'

export function download(name: string, text: string, type: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type }))
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

export function Settings({
  data,
  date,
  save,
  close,
}: {
  data: PlannerData
  date: string
  save: (data: PlannerData, label: string) => Promise<void>
  close: () => void
}) {
  const [start, setStart] = useState(inputTime(data.hours.start))
  const [end, setEnd] = useState(inputTime(data.hours.end % 1440))
  const [gap, setGap] = useState(data.hours.gap)
  const [error, setError] = useState('')
  const [restore, setRestore] = useState<PlannerData | null>(null)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const scheduled = data.tasks.filter(t => t.date === date && t.start !== null)
  async function importFile(file: File) {
    setError('')
    try {
      if (file.size > 25_000_000) throw new Error('Choose a JSON backup smaller than 25 MB.')
      setRestore(parseBackup(await file.text()))
    } catch (e) {
      setError((e as Error).message)
    }
  }
  async function submit() {
    setBusy(true)
    try {
      const hours = { start: parseTime(start), end: parseTime(end) || 1440, gap }
      await save(restore ?? { ...data, hours }, restore ? 'Backup restored' : 'Planning hours saved')
      close()
    } catch (e) {
      setBusy(false)
      setError((e as Error).message)
    }
  }
  return (
    <Modal title={restore ? 'Restore backup?' : 'Settings'} onClose={close}>
      <form
        className="form-stack"
        onSubmit={e => {
          e.preventDefault()
          void submit()
        }}
      >
        {restore ? (
          <p>
            This will replace all {data.tasks.length} current tasks and your planning hours with{' '}
            {restore.tasks.length} tasks and the settings from your backup. Download a copy of your
            current planner first if you want to keep it.
          </p>
        ) : (
          <>
            <h3>Planning hours</h3>
            <p className="muted">
              Auto-plan uses these hours for every day. Existing time blocks stay where they are.
            </p>
            <div className="form-grid">
              <label>
                Day starts
                <input
                  type="time"
                  step="300"
                  required
                  value={start}
                  onChange={e => setStart(e.target.value)}
                />
              </label>
              <label>
                Day ends
                <input
                  type="time"
                  step="300"
                  required
                  value={end}
                  onChange={e => setEnd(e.target.value)}
                />
              </label>
            </div>
            <label>
              Break between tasks
              <select value={gap} onChange={e => setGap(Number(e.target.value))}>
                {Array.from({ length: 13 }, (_, i) => i * 5).map(m => (
                  <option key={m} value={m}>
                    {m ? m + ' minutes' : 'No break'}
                  </option>
                ))}
              </select>
            </label>
            <hr />
            <h3>Calendar &amp; backups</h3>
            <p className="muted">
              Your planner is saved in this browser. Download a backup before clearing site data or
              switching devices.
            </p>
            <button
              type="button"
              className="row export"
              disabled={!scheduled.length}
              onClick={() =>
                download('dayform-' + date + '.ics', toICS(scheduled), 'text/calendar;charset=utf-8')
              }
            >
              <CalendarArrowDown size={17} />
              {scheduled.length ? 'Export this day to calendar (.ics)' : 'No scheduled blocks to export'}
            </button>
          </>
        )}
        <button
          type="button"
          className="row export"
          onClick={() =>
            download('dayform-backup.json', JSON.stringify(data, null, 2), 'application/json')
          }
        >
          <Download size={17} />
          Download full backup (.json)
        </button>
        {!restore && (
          <button type="button" className="row export" onClick={() => input.current?.click()}>
            <FileUp size={17} />
            Restore from backup
          </button>
        )}
        <input
          type="file"
          hidden
          accept=".json,application/json"
          ref={input}
          onChange={e => {
            const file = e.target.files?.[0]
            if (file) void importFile(file)
            e.target.value = ''
          }}
        />
        <ErrorText message={error} />
        <footer className="row">
          <button type="button" className="btn secondary push" onClick={close}>
            Cancel
          </button>
          <button className={'btn ' + (restore ? 'destructive' : 'primary')} disabled={busy}>
            {restore ? 'Replace planner' : 'Save settings'}
          </button>
        </footer>
      </form>
    </Modal>
  )
}
