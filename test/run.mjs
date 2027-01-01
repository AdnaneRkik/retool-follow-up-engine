// Runs the exact SQL, JavaScript and TypeScript that go into Retool against a local Postgres (PGlite).
// Usage: npm install && npm test (Node 22.18+)
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { createEngine, retoolDb } from '../page/engine.mjs';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const fn = {};
for (const name of ['listApprovals', 'decideApproval', 'listCases', 'markAnswered', 'retryCase', 'getHistory', 'listSteps', 'saveStep'])
  fn[name] = (await import(`../app/backend/${name}.ts`)).default;
let db, run, plan, engine, passed = 0, failed = 0;
const check = (name, ok) => { ok ? passed++ : failed++; console.log(`${ok ? 'pass' : 'FAIL'}  ${name}`); };
const one = async (sql) => (await db.query(sql)).rows[0];
const fresh = async () => {
  db = new PGlite(); globalThis.retoolDb = retoolDb(db);
  const all = createEngine(db, read); ({ run, plan } = all);
  engine = async () => (await all.engine()).plans;
  await all.fresh();
};
const newMessages = async () => (await one("SELECT count(*)::int n FROM outbox WHERE created_at > now() - interval '1 minute'")).n;
const byRef = (r) => one(`SELECT * FROM cases WHERE reference = '${r}'`);
const user = { email: 'ops-lead@example.com' };
const rejects = async (promise, text) => { try { await promise; return false; } catch (error) { return error.message.includes(text); } };

await fresh();
const first = await engine();
check('takes the 7 due cases and leaves the one not due', first.length === 7 && (await byRef('PO-1055')).step_no === 2);
check('first email sent, case moves to step 2, due in 48 hours', await (async () => {
  const c = await byRef('PO-1041'); const h = (c.next_due_at - Date.now()) / 36e5;
  return c.step_no === 2 && c.status === 'open' && h > 47.9 && h < 48.1; })());
check('template fields are filled in', (await one("SELECT subject FROM outbox o JOIN cases c ON c.id = o.case_id WHERE reference = 'PO-1041'")).subject === 'Ship date for PO-1041');
check('third step escalates to the lead', (await byRef('PO-1022')).status === 'escalated' && (await one("SELECT send_to FROM outbox o JOIN cases c ON c.id = o.case_id WHERE reference = 'PO-1022' AND o.step_no = 3")).send_to === 'purchasing-lead@example.com');
check('money steps wait for a person and send nothing', (await one("SELECT count(*)::int n FROM approvals WHERE status = 'pending'")).n === 2 && !(await one("SELECT 1 FROM outbox o JOIN cases c ON c.id = o.case_id WHERE reference IN ('SHP-7655', 'RMA-310') AND o.step_no = c.step_no")));
check('missing email address goes to needs_attention with the reason', await (async () => { const c = await byRef('RMA-318'); return c.status === 'needs_attention' && c.last_error === 'Contact has no email address'; })());
const count = (await one('SELECT count(*)::int n FROM outbox')).n;
check('running again straight away sends nothing', (await engine()).length === 0 && (await one('SELECT count(*)::int n FROM outbox')).n === count);

const pending = await fn.listApprovals();
const decide = (row, decision) => fn.decideApproval({ params: { id: row.id, decision }, user });
check('approve closes the case and records who did it', (await decide(pending[0], 'approved')).changed && (await one(`SELECT decided_by FROM approvals WHERE id = ${pending[0].id}`)).decided_by === 'ops-lead@example.com' && (await byRef(pending[0].reference)).status === 'approved');
check('second click does nothing', !(await decide(pending[0], 'approved')).changed && (await one("SELECT count(*)::int n FROM case_events WHERE event = 'approved'")).n === 1);
check('reject after approve does nothing', !(await decide(pending[0], 'rejected')).changed && (await one(`SELECT status FROM approvals WHERE id = ${pending[0].id}`)).status === 'approved');
await decide(pending[1], 'rejected');
check('reject closes the other case', (await byRef(pending[1].reference)).status === 'rejected' && (await fn.listApprovals()).length === 0);
check('an unknown decision is refused', await rejects(decide(pending[0], 'paid'), 'Unknown decision'));

await fresh();
const claimed = await run('workflow/2_claimDue.sql');
check('two overlapping runs cannot take the same case', (await run('workflow/2_claimDue.sql')).length === 0);
const target = claimed.find((r) => r.reference === 'PO-1041');
await fn.markAnswered({ params: { id: target.case_id }, user });
for (const value of plan(claimed)) await run('workflow/4_applyAction.sql', { value });
check('case answered mid-run gets no email', !(await one(`SELECT 1 FROM outbox WHERE case_id = ${target.case_id}`)));

await fresh();
for (let i = 0; i < 3; i++) { await run('workflow/2_claimDue.sql'); await db.query("UPDATE cases SET claimed_until = now() - interval '1 minute' WHERE claimed_until IS NOT NULL"); }
await run('workflow/1_flagStuck.sql');
check('a case that crashes three runs stops and is flagged', (await byRef('PO-1041')).status === 'needs_attention' && (await run('workflow/2_claimDue.sql')).length === 0);

await fresh();
const s = await one("SELECT * FROM followup_steps WHERE process = 'Vendor backorder' AND step_no = 1");
const step = { id: s.id, send_to: s.send_to, subject: 'New subject {reference}', body: s.body, wait_hours: 12 };
await fn.saveStep({ params: step });
await engine();
check('a settings change is used on the next run', await (async () => { const c = await byRef('PO-1041'); const h = (c.next_due_at - Date.now()) / 36e5; return h < 12.1 && h > 11.9; })());
check('settings refuse a misspelled field, a bad address and a bad wait', await rejects(fn.saveStep({ params: { ...step, body: 'Hi {refrence}' } }), '{refrence}') && await rejects(fn.saveStep({ params: { ...step, send_to: 'dana' } }), 'email address') && await rejects(fn.saveStep({ params: { ...step, wait_hours: 1.5 } }), 'whole number'));
await fresh();
await db.query("UPDATE followup_steps SET subject = 'Hello {refrence}'");
await engine();
check('a misspelled template field never reaches a vendor', (await newMessages()) === 0 && (await byRef('PO-1041')).last_error.includes('{refrence}'));
await fresh();
await engine();
check('a clean run logs no error', (await one('SELECT count(*)::int n FROM run_errors')).n === 0);
await fresh();
await db.query("ALTER TABLE outbox ADD CONSTRAINT simulated_fault CHECK (subject NOT LIKE '%PO-1041%')");
await engine();
check('one failing case does not stop the other six, and the run error names it', (await newMessages()) === 3 && (await one('SELECT count(*)::int n FROM approvals')).n === 2 && (await one('SELECT error FROM run_errors')).error.includes('1 of 7 cases failed: PO-1041'));
await db.query("ALTER TABLE outbox DROP CONSTRAINT simulated_fault");
await db.query("UPDATE cases SET claimed_until = now() - interval '1 minute' WHERE claimed_until IS NOT NULL");
await engine();
check('the failed case goes out once the problem is fixed', (await one("SELECT count(*)::int n FROM outbox o JOIN cases c ON c.id = o.case_id WHERE reference = 'PO-1041'")).n === 1);
await fresh();
await db.query("DELETE FROM followup_steps WHERE process = 'Vendor backorder' AND step_no = 3");
await engine();
check('a process with no step left asks for a person', (await byRef('PO-1038')).last_error === 'Last step sent, no answer');
await fresh();
check('case and settings lists load', (await fn.listCases()).length === 8 && (await fn.listSteps()).length === 8);

await engine();
const flagged = await byRef('RMA-318');
const retry = (id, contact_email) => fn.retryCase({ params: { id, contact_email }, user });
check('a flagged case can be retried, a bad address is refused', (await fn.listCases()).find((c) => c.id === flagged.id).can_retry && await rejects(retry(flagged.id, 'jo'), 'full email address') && (await retry(flagged.id, ' jo@example.com ')).changed);
await engine();
check('the corrected case goes out on the next run, once', (await one(`SELECT send_to FROM outbox WHERE case_id = ${flagged.id}`)).send_to === 'jo@example.com' && (await byRef('RMA-318')).step_no === 2 && !(await retry(flagged.id, 'jo@example.com')).changed);
const history = await fn.getHistory({ params: { id: flagged.id } });
check('history shows the stop, who fixed it and the message, in order', history.map((h) => h.kind).join() === 'problem,retried,message' && history[1].detail === 'By ops-lead@example.com');
check('history includes messages sent before today', (await fn.getHistory({ params: { id: (await byRef('SHP-7655')).id } })).filter((h) => h.kind === 'message').length === 2);
const escalated = await byRef('PO-1022');
check('an escalated case can be closed, a decided one cannot', (await fn.markAnswered({ params: { id: escalated.id }, user })).changed && (await byRef('PO-1022')).status === 'answered' && !(await fn.markAnswered({ params: { id: escalated.id }, user })).changed);
await db.query("UPDATE cases SET status = 'needs_attention', step_no = 1 WHERE reference = 'RMA-318'");
check('try again never offers a second copy of a message that already went out', !(await fn.listCases()).find((c) => c.id === flagged.id).can_retry && !(await retry(flagged.id, 'jo@example.com')).changed);
console.log(`\n${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
