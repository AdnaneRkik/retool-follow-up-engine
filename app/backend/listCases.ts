// can_retry is false when the current step has already gone out, so "Try again" can never offer a second message.
export default async function () {
  const result = await retoolDb.query(
    `SELECT c.id, c.process, c.reference, c.contact_name, c.contact_email, c.amount, c.status, c.step_no, c.next_due_at, c.last_error,
            c.status = 'needs_attention' AND NOT EXISTS
              (SELECT 1 FROM outbox o WHERE o.case_id = c.id AND o.step_no = c.step_no) AS can_retry
     FROM cases c ORDER BY (c.status = 'needs_attention') DESC, (c.status = 'open') DESC, c.next_due_at, c.id`,
  )
  return result.data
}
