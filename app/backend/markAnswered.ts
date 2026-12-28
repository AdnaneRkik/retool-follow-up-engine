// Stops all further follow-ups for this case. Also closes one that was escalated or flagged for a person.
type Params = { id: number }

export default async function (req: { params: Params; user: User }) {
  const result = await retoolDb.query(
    `WITH closed AS (
       UPDATE cases SET status = 'answered', claimed_until = NULL, last_error = NULL
       WHERE id = $1::int AND status IN ('open', 'escalated', 'needs_attention')
       RETURNING id
     )
     INSERT INTO case_events (case_id, event, detail)
     SELECT id, 'answered', 'By ' || $2::text FROM closed
     RETURNING case_id`,
    [req.params.id, req.user.email],
  )
  return { changed: result.data.length === 1 }
}
