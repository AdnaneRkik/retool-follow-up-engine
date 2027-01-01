// Checks the wording before it is saved, so a typo in a field name never reaches the workflow.
type Params = { id: number; send_to: string; subject: string; body: string; wait_hours: number }
const FIELDS = ['reference', 'contact_name', 'amount', 'process']

export default async function (req: { params: Params }) {
  const { id, send_to, subject, body, wait_hours } = req.params
  if (!subject.trim() || !body.trim()) throw new Error('Subject and message cannot be empty')
  if (send_to !== 'contact' && !/^\S+@\S+\.\S+$/.test(send_to)) throw new Error('Send to must be "contact" or an email address')
  if (!Number.isInteger(wait_hours) || wait_hours < 0 || wait_hours > 720) throw new Error('Wait must be a whole number from 0 to 720 hours')
  // Everything between braces has to be a known field, also "{contact name}" or "{Contact-Name}"
  const text = `${subject}\n${body}`
  for (const [match, name] of text.matchAll(/\{([^{}]*)\}/g)) {
    if (!FIELDS.includes(name)) throw new Error(`${match} is not a field. Use {${FIELDS.join('}, {')}}`)
  }
  if (/[{}]/.test(text.replace(/\{[^{}]*\}/g, ''))) throw new Error('A { or } has no partner')
  const result = await retoolDb.query(
    `UPDATE followup_steps SET send_to = $1::text, subject = $2::text, body = $3::text, wait_hours = $4::int
     WHERE id = $5::int RETURNING id`,
    [send_to, subject, body, wait_hours, id],
  )
  if (!result.data.length) throw new Error('This step no longer exists')
  return { saved: true }
}
