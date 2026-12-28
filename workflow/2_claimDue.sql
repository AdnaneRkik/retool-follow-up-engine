-- Take up to 50 due cases. The claim lasts 10 minutes, so overlapping runs cannot
-- pick the same case, and a case whose run crashed is picked up again later.
WITH due AS (
  SELECT id FROM cases
  WHERE status = 'open' AND next_due_at <= now() AND attempts < 3
    AND (claimed_until IS NULL OR claimed_until < now())
  ORDER BY next_due_at
  LIMIT 50
  FOR UPDATE SKIP LOCKED
), claimed AS (
  UPDATE cases c SET claimed_until = now() + interval '10 minutes', attempts = attempts + 1
  FROM due WHERE c.id = due.id
  RETURNING c.*
)
SELECT c.id AS case_id, c.process, c.reference, c.contact_name, c.contact_email, c.amount, c.step_no,
       s.action, s.send_to, s.subject, s.body, s.wait_hours,
       EXISTS (SELECT 1 FROM followup_steps n
               WHERE n.process = c.process AND n.step_no = c.step_no + 1) AS has_next
FROM claimed c
LEFT JOIN followup_steps s ON s.process = c.process AND s.step_no = c.step_no
ORDER BY c.id;
