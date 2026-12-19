import { openDB, type DBSchema } from 'idb'
import type { PlannerData } from '../domain/types'
import { readPlanner } from './validation'

export { parseBackup, validateData } from './validation'
export { toICS } from './calendar'

interface SavedPlanner {
  revision: number
  data: PlannerData
}

interface DayformDB extends DBSchema {
  planners: { key: 'local'; value: SavedPlanner }
}

export interface PlannerStore {
  load(): Promise<SavedPlanner | null>
  save(data: PlannerData, expectedRevision: number): Promise<number>
  close(): void
}

export class ConflictError extends Error {
  constructor() {
    super('Another tab saved changes first. Reload the planner to see the latest version.')
    this.name = 'ConflictError'
  }
}

export async function openStore(): Promise<PlannerStore> {
  const db = await openDB<DayformDB>('dayform', 1, {
    upgrade(db) {
      db.createObjectStore('planners')
    },
    blocking() {
      db.close()
    },
  })

  return {
    async load() {
      const row = await db.get('planners', 'local')
      if (row === undefined) return null
      if (!Number.isSafeInteger(row.revision) || row.revision < 1) {
        throw new Error('The saved planner has an invalid revision.')
      }
      return { data: readPlanner(row.data), revision: row.revision }
    },

    async save(data, expectedRevision) {
      const snapshot = readPlanner(data)
      // The compare and write share one transaction. IndexedDB serializes
      // readwrite transactions touching this store, including across tabs.
      const tx = db.transaction('planners', 'readwrite')
      try {
        const current = await tx.store.get('local')
        const revision = current === undefined ? 0 : current.revision
        if (revision !== expectedRevision) throw new ConflictError()
        const next = revision + 1
        if (!Number.isSafeInteger(next) || next < 1) throw new Error('Invalid planner revision.')
        await tx.store.put({ data: snapshot, revision: next }, 'local')
        await tx.done
        return next
      } catch (error) {
        // A failed request also rejects tx.done. Observe both promises and
        // preserve the original error for the UI. Stale writers issue no put.
        await tx.done.catch(() => undefined)
        throw error
      }
    },

    close() {
      db.close()
    },
  }
}
