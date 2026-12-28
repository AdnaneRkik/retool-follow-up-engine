// Runs the workflow's own SQL and JavaScript outside Retool, block by block. The tests and the live page both use it.
// {{ ... }} becomes a query parameter. `read` returns a repo file as text.
export function createEngine(db, read) {
  const run = async (file, scope = {}) => {
    const params = [];
    const sql = read(file).replace(/\{\{(.+?)\}\}/g, (_, expr) => {
      params.push(new Function(...Object.keys(scope), `return (${expr})`)(...Object.values(scope)));
      return `$${params.length}`;
    });
    return (await db.query(sql, params)).rows;
  };
  const plan = (rows) => new Function('claimDue', read('workflow/3_planActions.js'))({ data: rows });
  const engine = async () => {
    await run('workflow/1_flagStuck.sql');
    const plans = plan(await run('workflow/2_claimDue.sql'));
    for (const value of plans) {
      // Same as the Loop block with its error policy on "Ignore": one failure does not stop the rest.
      try { await run('workflow/4_applyAction.sql', { value }); } catch { /* found by the next two blocks */ }
    }
    const data = plans.length ? await run('workflow/5_findFailures.sql', { planActions: { data: plans } }) : [];
    let error = null;
    try { new Function('findFailures', 'planActions', read('workflow/6_reportFailures.js'))({ data }, { data: plans }); }
    catch (caught) {
      error = caught.message;
      await run('workflow/7_logError.sql', { workflowContext: { name: 'follow_up_engine', currentRun: { error: { message: error } } } });
    }
    return { plans, failed: data.map((row) => row.reference), error };
  };
  const fresh = async () => { await db.exec(read('database/1_tables.sql')); await db.exec(read('database/2_sample_data.sql')); };
  return { run, plan, engine, fresh };
}

// What the app's functions call. Retool swaps values silently if $1, $2 are out of order in the text, so fail loudly here.
export const retoolDb = (db) => ({ query: async (sql, params = []) => {
  const used = [...sql.matchAll(/\$(\d+)/g)].map((m) => Number(m[1]));
  if (used.some((n, i) => n !== i + 1) || used.length !== params.length) throw new Error('Placeholders out of order');
  return { data: (await db.query(sql, params)).rows };
} });
