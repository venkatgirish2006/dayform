import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Undo2, X } from 'lucide-react'
import { Sidebar, type Tab } from './components/Sidebar'
import { useTimerTitle } from './components/Focus'
import { useFocusTimer } from './domain/focus'
import { dayKey, newTask, offsetDate } from './domain/day'
import type { Category, PlannerData, Task } from './domain/types'
import { ConflictError, type PlannerStore } from './storage'
import Planner from './components/Planner'
import Tasks from './components/Tasks'
import Insights from './components/Insights'
import { Editor } from './components/Editor'
import { Modal } from './components/shared'
import { PlanPreview } from './components/PlanPreview'
import { Settings } from './components/Settings'

type Popup = 'auto' | 'settings' | 'samples' | { task: Task; creating: boolean }
type Notice = { text: string; undo?: PlannerData; error?: boolean }

export default function App({
  store,
  initial,
  revision,
}: {
  store: PlannerStore
  initial: PlannerData
  revision: number
}) {
  const timer = useFocusTimer()
  useTimerTitle(timer)
  const [collapsed, setCollapsed] = useState(false)
  const [category, setCategory] = useState<Category | ''>('')
  const [data, setData] = useState(initial)
  const [date, setDate] = useState(() => dayKey())
  const [tab, setTab] = useState<Tab>('Planner')
  const [popup, setPopup] = useState<Popup | null>(null)
  const [toast, notify] = useState<Notice | null>(null)
  const [busy, setBusy] = useState(false)
  const [conflict, setConflict] = useState(false)
  const saving = useRef(false)
  const rev = useRef(revision)
  const day = useMemo(() => data.tasks.filter(t => t.date === date), [data.tasks, date])
  const close = () => setPopup(null)
  const create = (start?: number) => setPopup({ task: newTask(date, start), creating: true })
  const edit = (task: Task) => setPopup({ task, creating: false })
  const settings = () => setPopup('settings')
  function switchTab(tab: Tab) {
    setCategory('')
    setTab(tab)
    window.scrollTo({ top: 0 })
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        e.repeat ||
        e.defaultPrevented ||
        document.querySelector('dialog[open]')
      )
        return
      if (e.target instanceof HTMLElement && e.target.closest('input,textarea,select,[contenteditable]'))
        return
      const key = e.key.toLowerCase()
      if (key === 'n') setPopup({ task: newTask(date), creating: true })
      else if (key === 't') {
        setDate(dayKey())
        switchTab('Planner')
      } else if (['1', '2', '3'].includes(key))
        switchTab((['Planner', 'Tasks', 'Insights'] as const)[Number(key) - 1])
      else if (tab === 'Planner' && key === 'a') setPopup('auto')
      else if (tab === 'Planner' && ['arrowleft', 'arrowright'].includes(key)) {
        const next = offsetDate(date, key === 'arrowleft' ? -1 : 1)
        if (next >= '1900-01-01' && next <= '2100-12-31') setDate(next)
      } else return
      e.preventDefault()
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [tab, date])

  const plan = (d: string) => {
    setDate(d)
    setTab('Planner')
    window.scrollTo({ top: 0 })
  }

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => notify(null), toast.undo ? 9500 : 5500)
    return () => clearTimeout(timer)
  }, [toast])

  async function save(next: PlannerData, text: string, allowUndo = true) {
    if (saving.current) throw new Error('Please wait for the current edit to finish saving.')
    saving.current = true
    setBusy(true)
    try {
      rev.current = await store.save(next, rev.current)
      setData(next)
      notify({ text, undo: allowUndo ? data : undefined })
    } catch (e) {
      if (e instanceof ConflictError) setConflict(true)
      throw e
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  function handle(action: Promise<void>) {
    action.catch(e => notify({ text: e.message, error: true }))
  }
  function change(task: Task, text: string) {
    return save({ ...data, tasks: data.tasks.map(t => (t.id === task.id ? task : t)) }, text)
  }
  function toggle(t: Task) {
    handle(change({ ...t, done: !t.done }, t.done ? 'Task reopened' : 'Task completed'))
  }
  const move = (t: Task, start: number | null) => {
    if (t.start !== start)
      handle(change({ ...t, start }, start === null ? 'Moved to queue' : 'Task scheduled'))
  }
  return (
    <>
      <div className={'workspace' + (collapsed ? ' is-collapsed' : '')}>
        <Sidebar
          tab={tab}
          switchTab={switchTab}
          date={date}
          tasks={data.tasks}
          pick={plan}
          settings={settings}
          busy={busy}
          conflict={conflict}
          collapsed={collapsed}
          collapse={() => setCollapsed(c => !c)}
          category={category}
          filter={c => {
            switchTab('Tasks')
            setCategory(c)
          }}
        />
        <main className="shell main">
          {tab === 'Planner' && (
            <Planner
              timer={timer}
              tasks={day}
              date={date}
              hours={data.hours}
              go={setDate}
              create={create}
              edit={edit}
              toggle={toggle}
              move={move}
              auto={() => setPopup('auto')}
              settings={settings}
              sample={data.sample}
              clear={() => setPopup('samples')}
            />
          )}
          {tab === 'Tasks' && (
            <Tasks
              category={category}
              setCategory={setCategory}
              tasks={data.tasks}
              create={() => create()}
              toggle={toggle}
              edit={edit}
              plan={plan}
            />
          )}
          {tab === 'Insights' && (
            <Insights tasks={data.tasks} date={date} onDate={setDate} onPlan={plan} />
          )}
        </main>
      </div>

      {popup && typeof popup === 'object' && (
        <Editor
          initial={popup.task}
          creating={popup.creating}
          close={close}
          save={async t => {
            if (popup.creating)
              await save(
                { ...data, tasks: [...data.tasks, t] },
                t.start === null ? 'Added to queue' : 'Task scheduled',
              )
            else await change(t, 'Task updated')
            setDate(t.date)
          }}
          remove={t =>
            save({ ...data, tasks: data.tasks.filter(item => item.id !== t.id) }, 'Task deleted')
          }
        />
      )}
      {popup === 'auto' && (
        <PlanPreview
          date={date}
          sample={data.sample}
          tasks={day}
          hours={data.hours}
          close={close}
          apply={async result => {
            const updated = new Map(result.map(t => [t.id, t]))
            await save({ ...data, tasks: data.tasks.map(t => updated.get(t.id) ?? t) }, 'Plan applied')
          }}
        />
      )}
      {popup === 'settings' && <Settings data={data} date={date} save={save} close={close} />}
      {popup === 'samples' && (
        <Modal title="Remove sample tasks?" onClose={close}>
          <div className="form-stack">
            <p>
              This removes the example tasks across all dates, including any edits to them. Tasks you
              created will stay.
            </p>
            <footer className="row">
              <button className="btn secondary push" onClick={close}>
                Cancel
              </button>
              <button
                className="btn destructive"
                disabled={busy}
                onClick={() => {
                  handle(
                    save(
                      {
                        ...data,
                        sample: false,
                        tasks: data.tasks.filter(t => !t.id.startsWith('sample-')),
                      },
                      'Samples removed',
                    ).then(close),
                  )
                }}
              >
                Remove samples
              </button>
            </footer>
          </div>
        </Modal>
      )}
      {conflict && (
        <Modal title="A newer version is saved" onClose={() => setConflict(false)}>
          <div className="form-stack">
            <p>
              Another tab saved changes first. Your latest edit wasn’t saved. Reload to see the newer
              planner before trying again.
            </p>
            <footer className="row">
              <button className="btn secondary push" onClick={() => setConflict(false)}>
                Go back
              </button>
              <button className="btn primary" onClick={() => location.reload()}>
                Reload
              </button>
            </footer>
          </div>
        </Modal>
      )}
      {toast && !popup && (
        <div className={'toast row' + (toast.error ? ' warning' : '')} role="status">
          {!toast.error && <Check size={16} />}
          <span>{toast.text}</span>
          {toast.undo && (
            <button
              className="row undo"
              onClick={() => handle(save(toast.undo!, 'Change undone', false))}
            >
              <Undo2 size={15} />
              Undo
            </button>
          )}
          <button className="row" aria-label="Dismiss" onClick={() => notify(null)}>
            <X size={16} />
          </button>
        </div>
      )}
    </>
  )
}
