// The live page: the Retool app and workflow, running on a Postgres inside the visitor's browser.
import { createRoot } from 'react-dom/client';
import App from '../app/frontend/App.tsx';
import { createEngine, retoolDb } from './engine.mjs';
// @ts-ignore built by page/build.mjs
import files from 'repo-files';

const $ = (id: string) => document.getElementById(id) as HTMLButtonElement;
const buttons = ['run', 'day', 'break', 'reset'].map($);
let db: any, all: any, broken = false;

const say = (text: string, bad = false) => { $('result').textContent = text; $('result').classList.toggle('note--bad', bad); };
const showLines = (lines: [string, string][]) => {
  $('lines').replaceChildren(...lines.map(([ref, text]) => { const li = document.createElement('li'); const b = document.createElement('b'); b.textContent = ref; li.append(b, ' ', text); return li; }));
};
let page: any, times = 0;
const showApp = () => page.render(<App key={times++} />);
const refreshApp = () => window.dispatchEvent(new Event('focus'));
const busy = async (work: () => Promise<void>) => {
  buttons.forEach((b) => { b.disabled = true; });
  try { await work(); } catch (error: any) { say(`Something went wrong: ${error.message}. "Start over" loads fresh sample data.`, true); }
  buttons.forEach((b) => { b.disabled = false; });
  refreshApp();
};

const describe = (plan: any) => ({
  email: `message to ${plan.send_to}`, escalate: `escalated to ${plan.send_to}`,
  approval: 'waiting for your approval', problem: `stopped: ${plan.problem}`,
} as Record<string, string>)[plan.action];

const runWorkflow = async () => {
  const { plans, failed, error } = await all.engine();
  const names = new Map((await db.query('SELECT id, reference FROM cases')).rows.map((r: any) => [r.id, r.reference]));
  showLines(plans.map((plan: any) => { const ref = names.get(plan.case_id) as string; return [ref, failed.includes(ref) ? 'failed, nothing was sent' : describe(plan)]; }));
  if (error) say(`Run marked as failed: ${error}. The other cases went through.`, true);
  else say(plans.length ? `Run finished. ${plans.length} ${plans.length === 1 ? 'case' : 'cases'} handled.` : 'Run finished. Nothing was due, so nothing was sent.');
};
const setBroken = async (value: boolean) => {
  await db.query('ALTER TABLE outbox DROP CONSTRAINT IF EXISTS simulated_fault');
  if (value) await db.query("ALTER TABLE outbox ADD CONSTRAINT simulated_fault CHECK (subject NOT LIKE '%PO-1041%') NOT VALID");
  broken = value;
  $('break').textContent = value ? 'Repair PO-1041' : 'Break PO-1041';
  $('break').setAttribute('aria-pressed', String(value));
};

$('run').onclick = () => busy(runWorkflow);
$('day').onclick = () => busy(async () => {
  await db.query("UPDATE cases SET next_due_at = next_due_at - interval '1 day', claimed_until = claimed_until - interval '1 day'");
  showLines([]);
  say('A day has passed. Run the workflow to see what became due.');
});
$('break').onclick = () => busy(async () => {
  await setBroken(!broken);
  showLines([]);
  say(broken ? 'PO-1041 will now fail when a message is written for it. Run the workflow to see what happens to the others.' : 'PO-1041 is repaired. If it just failed, let a day pass and run again: a failed case is held for 10 minutes first.');
});
$('reset').onclick = () => busy(async () => {
  await db.exec('DROP TABLE IF EXISTS followup_steps, cases, outbox, approvals, case_events, run_errors CASCADE');
  await all.fresh();
  await setBroken(false);
  showLines([]);
  showApp();
  say('Back to the start. Seven cases are due.');
});

$('start').onclick = async () => {
  $('start').disabled = true;
  $('start').textContent = 'Loading the database';
  $('startError').hidden = true;
  try {
    const { PGlite } = await import('./pglite/index.js' as any);
    const packed = await fetch(new URL('./pglite/pglite.data.gz', import.meta.url));
    if (!packed.ok) throw new Error(`the server answered ${packed.status}`);
    // Some servers unpack .gz files on the way, so look at the first two bytes instead of trusting the name.
    const raw = await packed.blob();
    const head = new Uint8Array(await raw.slice(0, 2).arrayBuffer());
    const zipped = head[0] === 0x1f && head[1] === 0x8b;
    const fsBundle = zipped ? await new Response(raw.stream().pipeThrough(new DecompressionStream('gzip'))).blob() : raw;
    db = new PGlite({ fsBundle });
    all = createEngine(db, (name: string) => files[name]);
    (globalThis as any).retoolDb = retoolDb(db);
    await all.fresh();
    page = createRoot($('desk'));
    showApp();
    $('intro').hidden = true;
    $('stage').hidden = false;
    $('run').focus();
  } catch (error: any) {
    $('startError').textContent = `This page could not start: ${error.message}. The screenshots and code are on GitHub.`;
    $('startError').hidden = false;
    $('start').disabled = false;
    $('start').textContent = 'Try again';
  }
};
