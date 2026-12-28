// Everything that happened on one case: the messages as they were written, and who did what.
type Params = { id: number }

export default async function (req: { params: Params }) {
  const result = await retoolDb.query(
    `SELECT * FROM (
       SELECT created_at, 'message' AS kind, send_to AS title, subject || E'\\n' || body AS detail FROM outbox WHERE case_id = $1::int
       UNION ALL
       SELECT created_at, event, '', COALESCE(detail, '') FROM case_events
       WHERE case_id = $2::int AND event NOT IN ('email', 'escalate')
     ) history ORDER BY created_at`,
    [req.params.id, req.params.id],
  )
  return result.data
}
