---
name: formal-table-watch
description: TLA+ model of the database.table-watch automation trigger of @antelopejs/dms-database (activate() and its 2 s probe, the pumpFeed and drainFeed loop with its reconnects, and deactivate()), checked with TLC. Use when a change touches src/automation/tableWatch.ts or the interface-database cursor it reads, or needs proof that the trigger stops emitting and closes its change feed once deactivated.
---

# Formal check: the table-watch trigger

The `database.table-watch` trigger turns a table's change feed into automation runs. `activate()` opens a cursor on the feed and waits up to `ACTIVATION_PROBE_MS` (2 s) for an early failure. A pump then reads the cursor and calls `emit()` for each change. When a read fails, or the feed ends on its own, the pump waits `RECONNECT_DELAY_MS` (5 s), closes the cursor and opens a new one. When the cursor it opened fails before `FEED_WORKED_MS` (5 min), it gives up. `deactivate()` sets `handle.stopped` and closes the cursor. A break here makes automations stop firing without a sign, fire after `deactivate()`, fire twice, or leave a change stream open on the server. `src/test/table-watch-feed.test.ts` and the `extending` spec of `e2e` drive a healthy feed on a replica set. `src/test/table-watch-reconnect.test.ts` drives feed failures and reconnects on fake cursors and a fake clock. None of them covers the orders in which a `deactivate()` can land.

Node runs other callbacks at every `await`, so the model makes each stretch of code between two awaits one step, and each answer of a cursor one step. TLC checks every order of those steps, with row changes, feed failures and `deactivate()` calls, within the bounds below.

- `TableWatch.tla` holds the variables, the actions and the rules. Each condition carries a `tableWatch.ts:NN` comment; `tableWatch.ts` is `src/automation/tableWatch.ts`.
- `TableWatch.cfg` is the full configuration and `TableWatch.ci.cfg` the CI one.
- `check.mjs` runs them through `@antelopejs/tooling-configs/formal` and compares each rule with the record below.
- `TableWatch.map.mjs`, `chart-reconnect.cfg` and `chart-deactivate.cfg` are for reading results with `/statechart`.

## Run it

From the repository root, with Node 24 and `pnpm install` done:

```sh
node .agents/skills/formal-table-watch/check.mjs          # CI configuration
node .agents/skills/formal-table-watch/check.mjs --full   # full configuration
```

Java 11 or later comes from `$JAVA`, else `java` on PATH, else the `eclipse-temurin:21-jre` Docker image (set `TLC_DOCKER_PREFIX` to name the containers). The first run downloads TLC 1.7.4 into `~/.cache/antelopejs-formal` (or `$XDG_CACHE_HOME/antelopejs-formal`) and checks its SHA-256.

| Configuration | Row changes | Feed failures | `deactivate()` calls | States | Wall time |
| --- | --- | --- | --- | --- | --- |
| CI (`TableWatch.ci.cfg`) | 2 | 2 | 2 | 6,314 | 2.4 s |
| Full (`TableWatch.cfg`) | 4 | 4 | 3 | 1,326,872 | 11.5 s |

A feed failure is a read that rejects or ends on its own, or a reopen that throws. The times are one run each with Java 21 on a 4-core machine with a load average near 1.5. Two failures reach both answers to a failed reopened cursor: give up when it failed before `FEED_WORKED_MS`, reconnect when it lasted.

- Exit 0 means every rule that held still holds, and each finding still breaks with its recorded counterexample length.
- Exit 1 means a rule changed. `BROKEN` names a rule that held and now breaks. `CHANGED` names a finding whose shortest counterexample changed length. `HOLDS` names a finding that no longer breaks. The script keeps TLC's output in a temporary folder and prints its path.
- Exit 2 means TLC or Java could not run, or the arguments were wrong.

The lines that name a changed rule match `^(?:BROKEN|CHANGED|HOLDS) +(\w+)`. A rule that still holds prints in the lowercase `holds` line.

A finding is judged by the length of its shortest counterexample alone. A change that adds a longer counterexample to a recorded finding exits 0, so a regression of `GiveUpCloses` stays green while F1 stands. Fixing a finding closes that gap for good.

## When to run it

Run `--full` when a change touches `src/automation/tableWatch.ts` or this folder. CI runs the CI configuration (job `formal-table-watch`, in the `verdict` gate) on a ready pull request that touches more than docs, in the merge queue, in the nightly and on a manual run.

## The rules

| Rule | Plain sentence | Harm when it breaks | CI, full |
| --- | --- | --- | --- |
| `NoEmitAfterDeactivate` | No change is emitted once `deactivate()` was called. | A procedure the runtime is tearing down still runs: dms-automation clears a handle's `live.armed` only after `deactivate()` resolved. | holds |
| `StopClosesFeeds` | Once `deactivate()` returned, or `activate()` threw, no cursor the trigger opened is open. | A change stream stays open on the server after the procedure is gone. | holds |
| `NoReadOnClosedFeed` | No read starts on a cursor after it was closed. | On `@antelopejs/mongodb` 1.6.2, `ReadCursor` opens a new change stream for a cursor it no longer tracks, so the trigger holds a stream nothing closes. | holds |
| `OneOpenFeed` | At most one cursor of the handle is open at a time. | Two change streams per trigger; a leaked one per reconnect. | holds |
| `EmitOnce` | No change is emitted twice. | One row change runs the procedure twice. | holds |
| `GiveUpCloses` | Once the pump gave up, no cursor it opened is open. | The failed cursor stays open until `deactivate()`. | finding F1 (10, 10) |
| `GiveUpOnlyOnFailedReconnect` | The pump gives up only when the cursor it reopened failed before `FEED_WORKED_MS`, or could not be opened. | Automations stop firing at the second feed error of an activation, however long the reconnected feed worked. | holds |
| `StopWhenReconnectFails` | A reopened cursor that failed before `FEED_WORKED_MS` gets no other reconnect. | The trigger retries a dead feed for ever, and its procedure looks active while nothing fires. | holds |

`TypeOK` holds too. The numbers in brackets are the states of TLC's shortest counterexample, which `check.mjs` records. `NoEmitAfterDeactivate` checks from the call, so it also covers the weaker rule "no emit after `deactivate()` returned". The shared runner checks invariants only, so liveness is left out: that `deactivate()` returns, and that the pump keeps reading a healthy feed.

## Finding

The finding was replayed on `dist/automation/tableWatch.js` built by `pnpm run build` when it was recorded, against a fake change-feed table. The replays were scratch scripts and are not committed. The replay stubs `Schema.get` with a schema whose table `orders` hands out fake cursors. A fake cursor's `next()` waits until the replay answers, rejects or ends it. Its `return()` resolves a waiting read with done and waits until the replay resolves the close. `setTimeout` is a queue the replay fires by delay (2000 for the probe, 5000 for the reconnect), and `Logging.Warn` and `Logging.Error` print. The replay takes one model action per step, in TLC's order.

- **F1, the pump gives up without closing the cursor it reopened (`GiveUpCloses`).** After the reconnect, a second failure logs and returns (tableWatch.ts:288-293). It does not call `handle.iterator.return()`. The reconnect path does (line 302), and the pumpFeed TSDoc gives the reason: the failed cursor may still own a server-side change stream (lines 271-273). In TLC's counterexample, the probe passes, cursor 1 fails, the pump sleeps, closes cursor 1 and opens cursor 2, and cursor 2 fails. The replay logged `Logging.Error ... change feed failed after reconnect, giving up: change stream error` and then `open cursors [2], return() calls 1:1,2:0`. Only `deactivate()` closed cursor 2: `return() calls 1:1,2:1`. It leaks no server stream: `ReadCursor` of interface-database 0.4.8 requires the driver to release the cursor when a read rejects or answers that the feed is exhausted.

The finding is not filed as an issue yet.

## Read every result with /statechart

Read each TLC result with the pstack `/statechart` skill. Work on a copy of `TableWatch.tla`, the map and the chart configs in a scratch folder outside the repo, since it writes its output next to its input. Use `TableWatch.map.mjs` as the view: one region for the trigger, one for the open cursors, one for `deactivate()`. `chart-reconnect.cfg` (one change, two failures, no `deactivate()`) reaches 273 states and draws 14 states and 16 arrows, with `GiveUpCloses` in 9 steps. `chart-deactivate.cfg` (one change, one failure, one `deactivate()`) reaches 247 states and draws 15 states and 20 arrows, with `deactivate()` landing in the read, the reconnect sleep and the close; every rule holds there. The view hides `Settled`, the step that changes nothing once nothing else can happen. A new bug shows as a new numbered path, and a fix shows which bug paths it removes.

## Real bug or modeling error

The runtime gets the handle only when `activate()` resolves, so no `deactivate()` lands in the probe; the model enables `Deactivate` only after `ProbePasses`. Each `deactivate()` is one step up to its `await` on `return()`. `drainFeed` takes its next read with no await after the `stopped` check (lines 252-253), and `PumpReopen` opens the next cursor and reads it in one step (lines 306, 282-284, 252-255); an order that puts a `deactivate()` inside either is a modeling error. The model lets a `deactivate()` land between a cursor's answer and the pump's resume. A read's answer reaches `drainFeed` through several promise hops, and a fake cursor that answers and a `deactivate()` called in the same task produce that order.

Replay a counterexample with the fake table above, one action per step, and assert only what the runtime sees: `emit()` calls, which cursors got `return()`, reads started on a closed cursor, and the log lines. If the replay does not reproduce a finding, treat the model as wrong until you show it is not.

## Changing the model

- For an intended code change, edit the action that maps to that code, keep the `tableWatch.ts:NN` comment on each condition and update its line, then run both configurations.
- Never weaken or drop a rule to make the check pass. A fixed finding leaves `FINDINGS` in `check.mjs` once a replay confirms the fix. A new finding goes in with its counterexample length, and into this file with its replay.
- When you change the bounds of `TableWatch.ci.cfg`, rerun the scratch changes below on it. The CI configuration must still catch each one.
- After you confirm that the model describes the code at a newer commit, move the sync commit forward. Do it only then.

## Coverage record

| Model action | Code |
| --- | --- |
| `Init` | `activate()` past validation: `openFeed`, the handle, the first read in `handle.pending` (tableWatch.ts:454-495) |
| `ProbePasses` | the probe race won by the sleep or a non-error answer, the pump's start, `return handle` (lines 496-503, 509-510, 282-284, 252-255) |
| `ProbeFails`, `ActivateThrows` | a probe error closes the cursor, then throws (lines 499, 503-507) |
| `Change`, `Deliver`, `Fail` | the cursor `openFeed` returns (lines 176-183); interface-database 0.3.0 `IterableCursor.next` |
| `Close` | interface-database 0.3.0 `IterableCursor.return`: a waiting read resolves with done |
| `PumpResume` | `drainFeed` after `await read`: done, `stopped`, `emitChange`, the next read (lines 252-262) |
| `Works` | `FEED_WORKED_MS` passed since the reopen: the clock `pumpFeed`'s catch reads (lines 124, 288, 305) |
| `PumpCatch` | `pumpFeed`'s catch: `stopped`, the give-up, the reconnect flag and sleep (lines 286-300) |
| `PumpWake` | the sleep's end and the close of the failed cursor (lines 300-302, 136-138) |
| `PumpReopen` | the close's end, then `openFeed` or its throw (lines 303-313) |
| `Deactivate`, `DeactivateReturns` | `deactivate()` (lines 516-520) |

The sync commit is the one that added `FEED_WORKED_MS` to `tableWatch.ts`: `git log -S FEED_WORKED_MS -- src/automation/tableWatch.ts` names it.

## Bounds and what is left out

A pass covers the bounds of the table under "Run it" only. The model leaves out:

- `cluster: "singleton"`: dms-automation activates the trigger on its elected leader only. The election is dms-automation's `formal-leader-triggers` check. Two instances that both believe they lead each hold a handle, and each emits every change.
- the dms-automation runtime around the trigger: the 10 s `TRIGGER_OP_TIMEOUT_MS` on `activate()` and `deactivate()`, the `live.armed` flag, and the reconcile that re-activates a trigger that gave up.
- `emitChange`'s `eventTypes` filter, its change-type mapping, and its skip of changes a procedure's write made (`includeAutomationWrites`): every change counts as emitted.
- `activate()`'s validation before `openFeed`, the instance check included.
- changes made between a failure and the reopen. A reopened cursor starts at the current change, as a change stream without a resume token does, so those changes never fire, and no rule checks that.
- the database module behind the cursor. The model counts a cursor as open until the trigger calls `return()`, whatever the module closed on its own.
- a second `activate()` for the same procedure: each activation has its own handle.

## Confirm the check can fail

On a scratch copy of this folder (with `node_modules` reachable, for example a symlink beside it), apply one model edit at a time and run `check.mjs` with and without `--full`. Each edit mirrors the code change in the first column. These all ran after `Works` and `StopWhenReconnectFails` were added.

| Scratch change in the code, and the model edit | CI configuration | Full configuration |
| --- | --- | --- |
| `no-stop-check-after-read`: drop `if (handle.stopped) return` before `emitChange` (line 260): the `stopped` change branch of `PumpResume` emits | `BROKEN NoEmitAfterDeactivate` | same |
| `keep-pending`: drop `handle.pending = undefined` (line 254): `TakeRead` keeps `pending` | `BROKEN EmitOnce`, `CHANGED GiveUpCloses: 9 states (recorded 10)` | same |
| `probe-fail-no-close`: `activate()` throws without `iterator.return()` (line 504): `ProbeFails` closes nothing | `BROKEN StopClosesFeeds` | same |
| `no-close-before-reopen`: drop the close before the reopen (line 302): `PumpWake` closes nothing | `BROKEN OneOpenFeed`, `CHANGED GiveUpCloses: 7 states (recorded 10)` | same |
| `no-stop-check-after-close`: drop `if (handle.stopped) return` after the close (line 303): a stopped `PumpReopen` opens a cursor | `BROKEN StopClosesFeeds` | same |
| `await-before-read`: an `await` between the `stopped` check and `next()` (lines 252-253): a `PumpRead` step after the emit | `BROKEN NoReadOnClosedFeed` | same |
| `deactivate-skips-return`: `deactivate()` sets `stopped` without `iterator.return()` (line 519) | `BROKEN StopClosesFeeds` | same |
| `one-reconnect-per-activation`: drop the `FEED_WORKED_MS` test (line 288): `PumpCatch` gives up whenever `reconnected` is set | `BROKEN GiveUpOnlyOnFailedReconnect` | same |
| `never-give-up`: drop the give-up (lines 288-294): `PumpCatch` always sleeps | `BROKEN StopWhenReconnectFails`, `HOLDS GiveUpCloses` | same |
| Fix candidate `close-on-give-up`: `return()` on `handle.iterator` before the give-up returns (lines 288-293) | `HOLDS GiveUpCloses` | same |

Every scratch run in the table exited 1. With the edits dropped, both configurations exit 0. The `no-stop-check-after-read` path also replays on a scratch copy of `dist/automation/tableWatch.js` without the `stopped` check after the read: the insert is emitted after `deactivate()` was called, and the real build emits nothing.
