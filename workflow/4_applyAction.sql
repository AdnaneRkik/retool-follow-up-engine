-- Runs once per case inside the Loop block. One statement, so it all happens or none of it does.
-- The status and step check means a case answered a second ago is left alone.
WITH target AS (
  SELECT id FROM cases
  WHERE id = {{ value.case_id }}::int AND step_no = {{ value.step_no }}::int AND status = 'open'
  FOR UPDATE
), message AS (
  INSERT INTO outbox (case_id, step_no, send_to, subject, body)
  SELECT id, {{ value.step_no }}::int, {{ value.send_to }}::text, {{ value.subject }}::text, {{ value.body }}::text
  FROM target WHERE {{ value.action }}::text IN ('email', 'escalate')
  ON CONFLICT (case_id, step_no) DO NOTHING
), request AS (
  INSERT INTO approvals (case_id, step_no, amount, reason)
  SELECT id, {{ value.step_no }}::int, {{ value.amount }}::numeric, {{ value.body }}::text
  FROM target WHERE {{ value.action }}::text = 'approval'
  ON CONFLICT (case_id, step_no) DO NOTHING
), event AS (
  INSERT INTO case_events (case_id, event, detail)
  SELECT id, {{ value.action }}::text, COALESCE(NULLIF({{ value.problem }}::text, ''), {{ value.subject }}::text)
  FROM target
)
UPDATE cases c SET
  status = CASE
    WHEN {{ value.action }}::text = 'problem' THEN 'needs_attention'
    WHEN {{ value.action }}::text = 'approval' THEN 'waiting_approval'
    WHEN {{ value.action }}::text = 'escalate' THEN 'escalated'
    WHEN {{ value.has_next }}::boolean THEN 'open'
    ELSE 'needs_attention' END,
  step_no = CASE WHEN {{ value.action }}::text = 'email' AND {{ value.has_next }}::boolean THEN c.step_no + 1 ELSE c.step_no END,
  next_due_at = now() + make_interval(hours => {{ value.wait_hours }}::int),
  attempts = 0,
  claimed_until = NULL,
  last_error = CASE
    WHEN {{ value.problem }}::text <> '' THEN {{ value.problem }}::text
    WHEN {{ value.action }}::text = 'email' AND NOT {{ value.has_next }}::boolean THEN 'Last step sent, no answer' END
FROM target WHERE c.id = target.id
RETURNING c.id, c.status, c.step_no;
