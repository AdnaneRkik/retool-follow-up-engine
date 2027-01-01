// Decides what happens to each case. Reads only; the next block does the writing.
const fill = (text, row) =>
  (text || '').replace(/\{([^{}]*)\}/g, (match, key) => {
    if (!['reference', 'contact_name', 'amount', 'process'].includes(key) || row[key] === null || row[key] === undefined) {
      throw new Error(`Template field ${match} has no value`);
    }
    return String(row[key]);
  });

return claimDue.data.map((row) => {
  const plan = {
    case_id: row.case_id, step_no: row.step_no, action: row.action, amount: row.amount,
    send_to: '', subject: '', body: '', wait_hours: row.wait_hours || 0, has_next: row.has_next, problem: '',
  };
  try {
    if (!row.action) throw new Error(`No step ${row.step_no} in the settings for "${row.process}"`);
    plan.send_to = row.send_to === 'contact' ? (row.contact_email || '') : row.send_to;
    if (!plan.send_to) throw new Error('Contact has no email address');
    plan.subject = fill(row.subject, row);
    plan.body = fill(row.body, row);
  } catch (error) {
    plan.action = 'problem';
    plan.problem = error.message;
  }
  return plan;
});
