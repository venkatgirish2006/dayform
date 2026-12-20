<p align="center">
  <img src="public/mark.svg" width="64" height="64" alt="">
</p>
<h1 align="center">Dayform</h1>
<p align="center">A daily planner that finds room for tasks around meetings, deadlines and breaks.</p>
<p align="center">
  <a href="https://venkatgirish2006.github.io/dayform/"><strong>Open the live planner</strong></a> ·
  <a href="docs/scheduling.md">Scheduling algorithm</a> ·
  <a href="docs/data.md">Storage and recovery</a>
</p>
<p align="center">
  <a href="https://github.com/venkatgirish2006/dayform/actions/workflows/verify.yml"><img src="https://github.com/venkatgirish2006/dayform/actions/workflows/verify.yml/badge.svg" alt="Build, tests and deployment"></a>
</p>

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/planner-light.png">
  <img src="docs/planner.png" alt="Dayform with month navigation, a color-coded timeline, a focus timer and four queued tasks">
</picture>

[Light preview](docs/planner-light.png) · [Dark preview](docs/planner.png) · [Mobile preview](docs/phone.png)

## Try it in a minute

The [demo](https://venkatgirish2006.github.io/dayform/) opens with a sample week in your browser. No account or API key is needed.

1. Select **Auto-plan** in the top toolbar. On a phone, use the sparkles button beside **+**.
2. Compare **Fill gaps** with **Replan day**. The first keeps every scheduled block in place. The second can move flexible tasks. Both protect completed work and fixed commitments.
3. Select **Apply plan**. Check the new time blocks, then try **Undo**.
4. Open **Insights**, select a day in the chart and jump to its schedule. The charts use task estimates.
5. Choose **Remove samples** to keep only the tasks you added.

To see a planning conflict, add a queued task that needs 90 minutes and give it a finish time of 10 AM. With the sample blocks kept in place, there is no uninterrupted 90-minute opening before the deadline. The preview reports the longest opening it found.

## Find your way around

- **Planner** puts the schedule, task queue and a focus timer side by side. Use the month calendar to jump to a day, or collapse the sidebar to make more room. On a phone, switch between the schedule and queue using the tabs under the timer.
- **Tasks** groups items by date. Filter by status and category, then search titles and notes.
- **Insights** shows your week. Choose a bar with the mouse or arrow keys to inspect its totals, then select **Open day**.
- **Appearance** starts in dark mode. Choose **Light** or **Dark** above Shortcuts in the sidebar. On a phone, tap the sun or moon beside Settings. The same icon appears when the sidebar is collapsed. Your choice follows you across tabs and offline reloads in this browser.
- **Focus timer** defaults to 25 minutes. Select its heading to choose a different duration. The countdown follows a deadline and survives a reload in the same tab when session storage is available.

| Keyboard shortcut | Action |
| --- | --- |
| `1`, `2`, `3` | Open Planner, Tasks or Insights |
| `N` | Create a task |
| `T` | Jump to today |
| `←` or `→` | Change the day in Planner |
| `A` | Preview Auto-plan in Planner |
| `Esc` | Close a dialog |

## Why scheduling is tricky

Suppose you have 90 minutes before class. You need an hour to finish a report and 30 minutes for a call that must end by 8:30 AM. The report has higher priority.

| Starting at 8 AM | 8:00–8:30 | 8:30–9:00 | 9:00–9:30 | Result |
| --- | --- | --- | --- | --- |
| Highest priority first | Report | Report | Free | Missed call |
| Dayform, with breaks set to zero | Call | Report | Report | Both fit |

The [scheduler](src/domain/scheduler.ts) keeps the earliest finish time for each feasible subset of tasks. An earlier finish leaves at least as many options for the remaining work. That observation lets the solver discard other permutations of the same subset.

For up to **16 individually feasible tasks**, subset dynamic programming finds the optimal selection under a specific objective. It prioritizes retaining existing tasks, then maximizes the number of high-, medium- and low-priority tasks in that order. Larger queues use two greedy strategies and keep the better result. The fallback respects timing constraints but can miss a better combination. [Read the recurrence, complexity and tradeoffs](docs/scheduling.md).

## Inside the app

| Area | Design choice |
| --- | --- |
| [React and TypeScript interface](src/components/Planner.tsx) | Drag a task onto the timeline or set a start time in the editor. A [piecewise time scale](src/domain/timeline.ts) keeps five-minute blocks large enough to select. |
| [Local storage](src/storage/index.ts) | An IndexedDB transaction checks a revision and saves the validated snapshot together. When a stale tab tries to overwrite newer edits, the app asks for a reload. |
| [Portability](src/storage/calendar.ts) | Export one day as iCalendar, or back up and restore the whole planner as validated JSON. Calendar exports include notes. |
| [Offline access](scripts/worker.js) | The build hashes the app shell, including locally served fonts and icons. A service worker caches the complete release for offline reloads. |
| [Focus sessions](src/domain/focus.ts) | A reducer tracks running, paused and finished sessions. It saves state transitions separately from planner edits, so every tick avoids a database write. |
| [Weekly insights](src/domain/insights.ts) | Derive daily completion, scheduled minutes, queued time and category shares directly from tasks. Calendar arithmetic keeps the same week across daylight-saving transitions. |

<details>
<summary>View weekly insights and the mobile planner</summary>

![Weekly completion and time by category](docs/weekly.png)

<img src="docs/phone.png" width="320" alt="Mobile planner showing the schedule and task queue tabs">

</details>

## Run locally

Use Node.js 22.14 or newer and npm.

```sh
git clone https://github.com/venkatgirish2006/dayform.git
cd dayform
npm ci
npm run dev
```

Open the local URL printed by Vite. To try offline mode, run `npm run build` followed by `npm run preview`. Open the preview once while connected so the service worker can install.

## Verify the implementation

```sh
npm run check
npx playwright install chromium
npm run test:e2e
```

- **Unit and property tests** cover the optimizer, drag coordinates, weekly reporting, backup validation and calendar serialization. The [scheduler tests](tests/scheduler.test.ts) compare 400 seeded small calendars with a separate exhaustive search and include a 500-task fallback case.
- **Browser tests** run the production build at desktop and phone sizes. They exercise appearance changes across tabs, planning and undo, the focus timer under a simulated clock, keyboard navigation, offline reloads, backup recovery, invalid files and stale writes from a second tab.
- **[GitHub Actions](.github/workflows/verify.yml)** runs lint, tests in two time zones, a type-checked production build and Chromium checks. Only verified builds from the main branch are deployed to Pages.

## Data and limits

Tasks stay in the current browser profile. Dayform has no account system, analytics tracker or sync server. Clearing site data can erase your planner. Use **Settings → Download full backup** before switching devices or clearing storage. Backups are plain text and should be kept private.

Each task occupies a continuous block on one local date, in five-minute increments. Calendar exports are snapshots with floating local times. They do not update automatically when a task changes. [More on the data format and recovery](docs/data.md).
