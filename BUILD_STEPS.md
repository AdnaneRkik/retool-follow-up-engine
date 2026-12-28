# Build it in Retool

This was built on Retool's free plan in December 2026.

## 1. Database
Run `database/1_tables.sql`, then `database/2_sample_data.sql` on Retool Database.

To start over, run `database/3_reset_demo.sql`, then `database/2_sample_data.sql` again.

## 2. Workflow: `follow_up_engine`
Create an empty workflow, open its menu, choose **Import from JSON** and pick `workflow/follow_up_engine.json`. If a block shows no resource, select Retool Database. The import is refused if a workflow with the same name already exists in that folder. The schedule is not part of the file, so set it under **Triggers**.

To build it by hand, add these blocks in order. The names must match, because the code refers to them.

| Block | Type | Code | Settings |
|---|---|---|---|
| `flagStuck` | Retool Database query | `1_flagStuck.sql` | |
| `claimDue` | Retool Database query | `2_claimDue.sql` | No retry |
| `planActions` | JavaScript | `3_planActions.js` | |
| `applyActions` | Loop over `planActions`, Retool Database query inside | `4_applyAction.sql` | Sequential, 3 attempts, 1,000 ms apart, error policy Ignore |
| `findFailures` | Retool Database query | `5_findFailures.sql` | |
| `reportFailures` | JavaScript | `6_reportFailures.js` | |
| `logError` | Retool Database query | `7_logError.sql` | Global error handler |

Schedule (cron): `0 8-18/2 * * 1-5`. That is six runs per working day, about 130 a month. The free plan listed 500 runs a month on 28 December 2026. The schedule only runs after you publish a release.

## 3. App: `Follow-up desk`
Create an app and open the **Code** tab.
1. Add one backend function per file in `app/backend/`, with the same names. Retool then generates the hooks the page imports.
2. Replace `frontend/App.tsx` with `app/frontend/App.tsx`.

In these functions `$1, $2, $3` must appear in that order in the SQL text. Retool's own type file warns that values are swapped silently otherwise. The tests check this.

## 4. Check it
1. Run the workflow once. Expect 4 new messages in `outbox` (the sample data already has 7 older ones), 2 pending approvals and 1 case marked `needs_attention`.
2. Run it again. Nothing new should appear.
3. Break one case and run on fresh data: `ALTER TABLE outbox ADD CONSTRAINT demo_fault CHECK (subject NOT LIKE '%PO-1041%')`. The other six cases should go through and `run_errors` should name PO-1041. Then drop the constraint. The case goes out on the first run after its 10-minute claim ends.
4. Approve a request. It should leave the list, and the decision and the person should be in `approvals`.
5. Open **Fix** on the flagged case, enter an address and press **Try again**. It goes out on the next run.
6. In Settings, type `{refrence}` in a message and save. It should be refused.
