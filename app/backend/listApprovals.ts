export default async function () {
  const result = await retoolDb.query(
    `SELECT a.id, c.reference, c.process, a.amount, a.reason
     FROM approvals a JOIN cases c ON c.id = a.case_id
     WHERE a.status = 'pending'
     ORDER BY a.created_at, a.id`,
  )
  return result.data
}
