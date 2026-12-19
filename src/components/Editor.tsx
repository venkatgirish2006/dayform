import { useState } from 'react'
import { LockKeyhole, Trash2 } from 'lucide-react'
import { categories, type Task } from '../domain/types'
import { inputTime, parseTime } from '../domain/day'
import { ErrorText, Modal } from './shared'

export function Editor({
  initial,
  creating,
  close,
  save,
  remove,
}: {
  initial: Task
  creating: boolean
  close: () => void
  save: (t: Task) => Promise<void>
  remove: (t: Task) => Promise<void>
}) {
  const [task, setTask] = useState(initial)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [duration, setDuration] = useState(String(task.duration))
  const update = (changes: Partial<Task>) => setTask(t => ({ ...t, ...changes }))
  async function submit(deleting: boolean) {
    setBusy(true)
    try {
      if (deleting) await remove(initial)
      else {
        if (!task.title.trim()) throw new Error('Give your task a title.')
        await save({ ...task, duration: Number(duration), title: task.title.trim() })
      }
      close()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  return (
    <Modal title={creating ? 'New task' : 'Edit task'} onClose={close}>
      <form
        className="form-stack"
        onSubmit={e => {
          e.preventDefault()
          void submit(false)
        }}
      >
        <label>
          Task name
          <input
            data-focus
            required
            placeholder="What do you want to do?"
            maxLength={100}
            value={task.title}
            onChange={e => update({ title: e.target.value })}
          />
        </label>
        <div className="form-grid">
          <label>
            Date
            <input
              type="date"
              required
              min="1900-01-01"
              max="2100-12-31"
              value={task.date}
              onChange={e => update({ date: e.target.value })}
            />
          </label>
          <label>
            Duration (minutes)
            <input
              type="number"
              min="5"
              max="1440"
              required
              step="5"
              value={duration}
              onChange={e => setDuration(e.target.value)}
            />
          </label>
          <label>
            Category
            <select
              value={task.category}
              onChange={e => update({ category: e.target.value as Task['category'] })}
            >
              {categories.map(c => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Priority
            <select
              value={task.priority}
              onChange={e => update({ priority: e.target.value as Task['priority'] })}
            >
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </label>
        </div>
        <div className="segmented" role="group" aria-label="Task placement">
          <button
            type="button"
            aria-pressed={task.start === null}
            onClick={() => update({ start: null, locked: false })}
          >
            Task queue
          </button>
          <button
            type="button"
            aria-pressed={task.start !== null}
            onClick={() => update({ start: task.start ?? initial.start ?? task.earliest ?? 540 })}
          >
            Set a time
          </button>
        </div>
        {task.start !== null && (
          <div className="form-grid">
            <label>
              Start time
              <input
                type="time"
                required
                step="300"
                value={Number.isFinite(task.start) ? inputTime(task.start) : ''}
                onChange={e => update({ start: parseTime(e.target.value) })}
              />
            </label>
            <label className="inline-field">
              <input
                type="checkbox"
                checked={task.locked}
                onChange={e => update({ locked: e.target.checked })}
              />
              <LockKeyhole size={14} /> Fix time
            </label>
          </div>
        )}
        <details open={initial.earliest !== null || initial.deadline !== null || !!initial.notes}>
          <summary>Time limits &amp; notes</summary>
          <div className="form-grid">
            <label>
              Earliest start
              <input
                type="time"
                step="300"
                value={task.earliest === null ? '' : inputTime(task.earliest)}
                onChange={e => update({ earliest: e.target.value ? parseTime(e.target.value) : null })}
              />
            </label>
            <label>
              Finish by
              <input
                type="time"
                step="300"
                value={task.deadline === null || task.deadline === 1440 ? '' : inputTime(task.deadline)}
                onChange={e =>
                  update({ deadline: e.target.value ? parseTime(e.target.value) || 1440 : null })
                }
              />
            </label>
          </div>
          <label>
            Notes
            <textarea
              rows={2}
              maxLength={2000}
              value={task.notes}
              onChange={e => update({ notes: e.target.value })}
              placeholder="Add details…"
            />
          </label>
        </details>
        <ErrorText message={error} />
        <footer className="row">
          {!creating && (
            <button
              type="button"
              className="icon-btn danger"
              disabled={busy}
              aria-label="Delete task"
              onClick={() => void submit(true)}
            >
              <Trash2 size={18} />
            </button>
          )}
          <button type="button" className="btn secondary push" onClick={close}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {creating ? 'Add task' : 'Save changes'}
          </button>
        </footer>
      </form>
    </Modal>
  )
}
