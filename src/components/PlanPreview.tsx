import { useMemo, useState } from 'react'
import { ArrowRight, Clock3, Sparkles } from 'lucide-react'
import { byStart, dayKey, durationLabel, timeLabel, timeRange } from '../domain/day'
import { schedule } from '../domain/scheduler'
import type { Hours, Task } from '../domain/types'
import { ErrorText, Modal } from './shared'

export function PlanPreview({
  tasks,
  hours,
  apply,
  close,
  date,
  sample,
}: {
  tasks: Task[]
  hours: Hours
  date: string
  sample: boolean
  apply: (tasks: Task[]) => Promise<void>
  close: () => void
}) {
  const [mode, setMode] = useState<'fill' | 'reflow'>('fill')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [now] = useState(() => new Date())
  const next = Math.ceil((now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60) / 5) * 5
  const canLimit = date === dayKey(now) && next > hours.start && next < hours.end
  const [fromNow, setFromNow] = useState(canLimit && !sample)
  const start = fromNow ? next : hours.start
  const preview = useMemo(() => {
    // Work already started before the cutoff should not be moved by Replan.
    const earlier = (t: Task) => fromNow && t.start !== null && t.start < start
    const result = schedule(
      tasks.map(t => (earlier(t) ? { ...t, locked: true } : t)),
      { ...hours, start },
      mode,
    )
    return { ...result, tasks: result.tasks.map((t, i) => (earlier(tasks[i]) ? tasks[i] : t)) }
  }, [tasks, hours, mode, start, fromNow])
  const old = new Map(tasks.map(t => [t.id, t.start]))
  const changed = preview.tasks.filter(t => t.start !== old.get(t.id))
  const placed = changed.filter(t => t.start !== null).sort(byStart)
  const waiting = preview.tasks.filter(t => !t.done && t.start === null)
  async function confirm() {
    setBusy(true)
    try {
      await apply(preview.tasks)
      close()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  return (
    <Modal title="Auto-plan" onClose={close} wide>
      <div className="form-stack">
        <div className="segmented">
          <button aria-pressed={mode === 'fill'} onClick={() => setMode('fill')}>
            Fill gaps
          </button>
          <button aria-pressed={mode === 'reflow'} onClick={() => setMode('reflow')}>
            Replan day
          </button>
        </div>
        <p className="muted">
          {mode === 'fill'
            ? 'Keep your schedule in place and fit queued tasks into open time.'
            : 'Flexible tasks can move or return to the queue. Fixed and completed blocks stay in place.'}
        </p>
        <div className="planning-rule row">
          <Clock3 size={16} />
          {timeRange(start, hours.end - start)} ·{' '}
          {hours.gap ? durationLabel(hours.gap) + ' breaks' : 'No breaks'}
        </div>
        {canLimit && (
          <label className="row">
            <input type="checkbox" checked={fromNow} onChange={e => setFromNow(e.target.checked)} />
            Only plan the rest of today
          </label>
        )}
        {date === dayKey(now) && next >= hours.end && (
          <p className="muted">Today’s planning hours have ended. This preview uses the full day.</p>
        )}
        {placed.length > 0 && (
          <section className="preview">
            <h3>Proposed changes ({placed.length})</h3>
            {placed.map(t => (
              <div className={'row preview-item ' + t.category} key={t.id}>
                <span className="dot" />
                <strong>{t.title}</strong>
                <span className="row">
                  {old.get(t.id) !== null && (
                    <>
                      {timeLabel(old.get(t.id)!)}
                      <ArrowRight size={13} />
                    </>
                  )}
                  {timeRange(t.start!, t.duration)}
                </span>
              </div>
            ))}
          </section>
        )}
        {waiting.length > 0 && (
          <section className="preview">
            <h3>Left in queue ({waiting.length})</h3>
            {waiting.map(t => (
              <div className="reason" key={t.id}>
                <strong>{t.title}</strong>
                {old.get(t.id) !== null && <b> · Previously {timeLabel(old.get(t.id)!)}</b>}
                <p>{preview.reasons[t.id]}</p>
              </div>
            ))}
          </section>
        )}
        {!waiting.length && !changed.length && (
          <p>
            {tasks.length ? 'Everything fits. No changes needed.' : 'Add a few tasks to start planning.'}
          </p>
        )}
        <ErrorText message={error} />
        <footer className="row">
          <button className="btn secondary push" onClick={close}>
            Cancel
          </button>
          <button
            className="btn primary"
            disabled={!changed.length || busy}
            onClick={() => void confirm()}
          >
            <Sparkles size={16} />
            Apply plan
          </button>
        </footer>
      </div>
    </Modal>
  )
}
