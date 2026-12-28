export default async function () {
  const result = await retoolDb.query(
    `SELECT id, process, step_no, action, send_to, subject, body, wait_hours
     FROM followup_steps ORDER BY process, step_no`,
  )
  return result.data
}
