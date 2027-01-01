// Stops all further follow-ups for this case. Also closes one that was escalated, flagged for a person,
// or still waiting for an approval: that approval is withdrawn, so nobody can approve it afterwards.
type Params = { id: number }

export default async function (req: { params: Params; user: User }) {
  const result = await retoolDb.query(
    `WITH closed AS (
       UPDATE cases SET status = 'answered', claimed_until = NULL, last_error = NULL
       WHERE id = $1::int AND status IN ('open', 'waiting_approval', 'escalated', 'needs_attention')
       RETURNING id, $2::text AS who
     ), withdrawn AS (
       UPDATE approvals a SET status = 'withdrawn', decided_by = closed.who, decided_at = now()
       FROM closed WHERE a.case_id = closed.id AND a.status = 'pending'
     )
     INSERT INTO case_events (case_id, event, detail)
     SELECT id, 'answered', 'By ' || who FROM closed
     RETURNING case_id`,
    [req.params.id, req.user.email],
  )
  return { changed: result.data.length === 1 }
}
