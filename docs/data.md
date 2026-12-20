# Storage, backup and calendar semantics

Dayform keeps one planner per browser profile and origin. It uses a single
IndexedDB record so an edit can commit the tasks, planning hours and example-data
flag together. No account or server is required. Clearing site data can delete
the planner. Two deployments on the same origin share IndexedDB, even when they
have different URL paths.

The appearance setting uses a separate `dayform.theme` key in local storage.
Changing it leaves the planner revision untouched. Backups and restores
exclude this preference. If preference storage is unavailable, the switch
still works for the current page.

## Write protocol

The `dayform` database contains a `planners` object store keyed by `local`.
The record holds `{revision, data}`. The first insert expects revision 0.

1. Validate the caller's data and make an independent snapshot synchronously.
2. Open one read-write transaction and fetch the current revision.
3. If that revision differs from the caller's, throw `ConflictError` without
   writing anything. Otherwise put the snapshot with the next revision.
4. Return the revision only after IndexedDB confirms the transaction committed.

Overlapping read-write transactions on this store are serialized by IndexedDB
across connections. A read followed by a write in a *second* transaction would
allow two tabs to read the same old revision and overwrite each other. This
design detects stale edits. It does not merge them. The caller must reload
the latest snapshot before retrying a rejected edit.

Writing the whole planner keeps backup and restore atomic and easy to reason
about. The trade-off is that each save validates and copies every task. For a
larger shared calendar, a per-task store and indexed day queries would reduce
write amplification, at the cost of a more involved transaction protocol.

## JSON interchange

A backup is plain UTF-8 JSON. Store it somewhere private because it includes
task notes. The revision belongs to the local database and is excluded from
the backup. Parsing a file never writes to IndexedDB. A restore uses the same
revision check as an ordinary save.

```json
{
  "version": 1,
  "sample": false,
  "hours": { "start": 480, "end": 1080, "gap": 5 },
  "tasks": [
    {
      "id": "review-1",
      "title": "Review the proposal",
      "date": "2028-02-29",
      "category": "Work",
      "priority": "medium",
      "duration": 45,
      "start": 540,
      "locked": true,
      "earliest": null,
      "deadline": 600,
      "done": false,
      "notes": "Check the estimates."
    }
  ]
}
```

The [schema](../src/storage/validation.ts) rejects unsupported versions, extra
fields, duplicate IDs, impossible dates, invalid time windows and overlapping
blocks. Times are minutes from local midnight on a five-minute grid. A null
start means the task is in the queue. A locked task must have a start time.
Intervals are half-open, so a task can start the instant another ends. A
scheduled block must fit its own window and end by midnight. Planning hours
and buffer preferences only guide automatic scheduling. They do not invalidate
manual placements or old plans after a settings change.

## Calendar export

The [calendar writer](../src/storage/calendar.ts) creates an iCalendar
snapshot of blocks that have start times, including completed blocks. Each
event carries a stable task-based UID, a UTC export timestamp, a category,
a summary and optional notes. No recurrence or alarms are added. Importing the
file does not create a live connection. Different calendar clients can handle
repeated imports differently.

Event dates use floating local time. A 09:00 task is intended for 09:00 in
the importing calendar's time zone. Calendar software decides how to handle
skipped or repeated times during daylight-saving transitions. Midnight end
times roll over to the next civil date. The writer escapes text and folds
UTF-8 lines at 75 bytes with CRLF separators.

## Verification

Run `npm test -- tests/storage.test.ts` to exercise the schema, concurrent
writes through independent IndexedDB connections, failed saves, calendar field
escaping, date rollover and Unicode folding.
