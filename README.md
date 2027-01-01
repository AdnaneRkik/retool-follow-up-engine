# Follow-up engine for Retool

[![Tests](https://github.com/AdnaneRkik/retool-follow-up-engine/actions/workflows/tests.yml/badge.svg)](https://github.com/AdnaneRkik/retool-follow-up-engine/actions/workflows/tests.yml)

"Email, wait, email again, escalate" for any team, run by one scheduled Retool Workflow instead of a separate timer per case. A small Retool app sits on top for approvals and settings.

**[Try it in your browser](https://adnaneautomations.com/demos/follow-up-desk/)**: run the workflow, approve a refund, or break a case and see what happens. No Retool login needed.

It runs on sample data. Messages go to an `outbox` table and are not sent.

![Approvals screen](screenshots/approvals.png)

## What it does
- Each open case has a next step and a due time. The workflow picks up what is due and does that step.
- Texts, recipients and waiting times live in a settings table, so an ops lead changes them without a developer.
- Anything that moves money stops and waits for a person to approve or reject it.
- Every case shows its history: each message as it was written, and who did what.

![History of a claim](screenshots/history.png)

## What happens when something goes wrong
- **One case fails:** the others still go through. The failed one is retried twice, then the run is marked as failed and `run_errors` names the case.
- **Two runs overlap:** a case can only be claimed by one of them.
- **A run crashes halfway:** the case is picked up again after 10 minutes. After three failed runs it stops and is flagged for a person.
- **The same step runs twice:** the database refuses a second message for the same case and step.
- **The vendor answers mid-run:** the case is checked again before anything is written.
- **A template has a misspelled field, or a contact has no email:** nothing goes out, and the case shows the reason. A person corrects it and puts the case back in line. The settings screen also refuses the misspelled field.
- **Two people decide the same approval:** the first decision stands and the second person is told.

## A problem worth knowing about
The first run in Retool was green and had handled none of the 7 cases. Retool's Loop block ignores failed items by default, so the run looked fine while every case failed. That is why `findFailures` and `reportFailures` exist: they check the database after the loop and fail the run on purpose if a case was missed.

This is a run with one case broken on purpose:

![The workflow in Retool, with a failed run that names the case](screenshots/workflow.png)

## Files
- `database/`: tables, sample data and a reset script
- `workflow/`: the code in each workflow block, plus `follow_up_engine.json` to import into Retool
- `app/`: the page (React) and its functions (TypeScript and SQL)
- `test/`: runs the same SQL, JavaScript and TypeScript against a local Postgres
- `page/` and `public/`: the page above. `npm run build` bundles the app and a Postgres that runs in the browser
- `BUILD_STEPS.md`: how to put it together in Retool

## Test
```
npm install
npm test
```
29 checks, all passing. Needs Node 22.18 or later.

## Limits
The tests cover the code, not Retool's own screens or scheduler; those were checked by hand.

- Messages are stored, not sent. Real use adds one block that sends them through an email service.
- An approval is recorded with name and time. The refund or deduction itself is not made here, that needs a block for your payment system.
- Nothing reads replies: a person marks a case as answered.
- Waiting times count every hour, weekends included.
- Anyone who can open the app can approve. Real use needs an approver group.
