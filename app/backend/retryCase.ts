// Puts a flagged case back in line, with a corrected address. It goes out on the next run.
type Params = { id: number; contact_email: string }

export default async function (req: { params: Params; user: User }) {
  const email = req.params.contact_email.trim()
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Enter a full email address')
  const result = await retoolDb.query(
    `WITH retried AS (
       UPDATE cases c SET status = 'open', contact_email = $1::text, next_due_at = now(), attempts = 0,
         claimed_until = NULL, last_error = NULL
       WHERE c.id = $2::int AND c.status = 'needs_attention'
         AND NOT EXISTS (SELECT 1 FROM outbox o WHERE o.case_id = c.id AND o.step_no = c.step_no)
       RETURNING id
     )
     INSERT INTO case_events (case_id, event, detail)
     SELECT id, 'retried', 'By ' || $3::text FROM retried
     RETURNING case_id`,
    [email, req.params.id, req.user.email],
  )
  return { changed: result.data.length === 1 }
}
