// The "pending" check makes a second click, or a second person, do nothing.
// Who decided comes from the signed-in session, never from the page.
type Params = { id: number; decision: 'approved' | 'rejected' }

export default async function (req: { params: Params; user: User }) {
  const { id, decision } = req.params
  if (!['approved', 'rejected'].includes(decision)) throw new Error('Unknown decision')
  const result = await retoolDb.query(
    `WITH decision AS (
       UPDATE approvals SET status = $1::text, decided_by = $2::text, decided_at = now()
       WHERE id = $3::int AND status = 'pending'
       RETURNING case_id, status, decided_by
     ), closed AS (
       UPDATE cases c SET status = d.status FROM decision d WHERE c.id = d.case_id
     )
     INSERT INTO case_events (case_id, event, detail)
     SELECT case_id, status, 'By ' || decided_by FROM decision
     RETURNING case_id`,
    [decision, req.user.email, id],
  )
  return { changed: result.data.length === 1 }
}
