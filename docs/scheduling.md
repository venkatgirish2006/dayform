# How Dayform chooses a schedule

A report needs an uninterrupted hour. A call takes 30 minutes and has to finish by 8:30 AM. With 8:00–9:30 AM available, immediately starting the higher-priority report would lose the call. Dayform can schedule the call at 8:00 and the report at 8:30, keeping both commitments.

The [scheduler](../src/domain/scheduler.ts) is a pure function of the tasks for one date, the planning hours and a mode. It returns tasks in their original order and an explanation for each unfinished item still in the queue. It never reads a clock, uses the network or writes to storage.

## What can move?

| Task | Fill | Reflow |
| --- | --- | --- |
| Locked or completed block | Keep its time | Keep its time |
| Completed item without a time | Leave alone | Leave alone |
| Scheduled, flexible task | Keep its time | May move |
| Unscheduled, unfinished task | Find a slot | Find a slot |

New placements fit entirely within planning hours and any task-specific start and finish limits. Each task occupies one continuous interval. A task may finish exactly at its deadline. The configured gap separates blocks but does not shorten the beginning or end of an otherwise empty day.

Dayform subtracts fixed blocks and their surrounding gaps from the available hours. A meeting that ends just before the day starts can therefore affect the first available minute. Fixed blocks keep their original times even if someone subsequently increases the gap or changes planning hours.

## What counts as a better plan?

Compare these counts in order and stop at the first difference.

1. How many previously scheduled tasks still have a place?
2. How many high-priority tasks fit?
3. How many medium-priority tasks fit?
4. How many low-priority tasks fit?

One high-priority task can outweigh several lower-priority tasks. The counts are encoded as digits in base 1,441. There are only 1,440 minutes in a day and every task has a positive duration, so the digits cannot carry. The total stays below JavaScript's safe integer limit.

Reflow first tries to keep every old start. If all work fits, it stops. Otherwise it compares that plan, if valid, to a fresh schedule and keeps the old times on a tie. A flexible block can return to the queue if revised constraints make the old plan infeasible.

For up to 16 movable tasks, Reflow also tries preserving individual starts in priority order, breaking ties by input order. It accepts a start if an equally good schedule still exists with that start held fixed. Each accepted start is protected in later passes. This favors the most important original times, even when moving a high-priority item could preserve several lower-priority times.

## Exact search

Each solve filters out candidates with no individually feasible slot. For at most 16 remaining candidates it uses subset dynamic programming.

For task `i`, a lookup table `next[i][m]` gives its earliest legal start at or after minute `m` across all free intervals. A missing value means the task cannot start that late. This makes each transition constant time, even across several meetings.

Let `ready[S]` be the earliest time a new task could follow a schedule containing exactly the subset `S`, including the required gap after its last task. The empty set starts at the opening of the day. For each reachable subset and each unused task, try the following transition.

```text
start = next[i][ready[S]]
if a start exists:
    finish = start + duration[i] + gap
    ready[S ∪ {i}] = min(ready[S ∪ {i}], finish)
```

For any fixed subset, every order earns the same score. An earlier finish can always wait until a later one, so it permits every continuation the later finish would allow. Keeping just the earliest finish per subset is therefore sufficient. The solver chooses the highest-scoring reachable subset, using earlier completion to resolve ties, and follows predecessor links to recover actual starts. A final task can finish at closing time. Its trailing gap may extend beyond planning hours.

With `n` candidates and `D` minutes in the day, one exact solve takes `O(n × D + n × 2ⁿ)` time and `O(n × D + 2ⁿ)` space. At the limit this is 65,536 subset states and at most 524,288 transitions per solve. Preserving individual starts can add up to one smaller solve per existing flexible task. The state arrays are local to each solve.

## Larger queues

Above 16 individually feasible candidates, the scheduler compares two deterministic greedy passes. Both put existing work first and honor priority tiers. One then prefers the earliest deadline, the other the shortest duration. Each placement splits an open interval into usable fragments, so a later task can still occupy a gap before an earlier choice.

Both passes respect the same timing constraints. These schedules can miss a better combination. Sorting takes `O(n log n)` time and finding slots takes at most `O(n × D)` time because the number of intervals is bounded by the day. Reflow still compares against keeping all old times when legal, but skips individual preservation passes above 16 movable tasks.

## Checking the result

Run `npm test -- tests/scheduler.test.ts`. The [test suite](../tests/scheduler.test.ts) includes a separate oracle that enumerates each legal five-minute start and the option to skip each task. It compares the chosen counts and preserved starts on 400 seeded calendars across both modes. It also checks input immutability, deterministic output, fixed blocks, deadlines, gaps, queue explanations, the exact search boundary and a 500-item queue.

Explanations are based on the final calendar. A message about the largest opening describes available space **with that plan in place**. Moving or removing another task can change the answer.
