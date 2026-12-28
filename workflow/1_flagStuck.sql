-- Cases that failed three runs in a row stop here and wait for a person.
WITH stuck AS (
  UPDATE cases SET status = 'needs_attention',
    last_error = COALESCE(last_error, 'Failed three runs in a row')
  WHERE status = 'open' AND attempts >= 3 AND claimed_until < now()
  RETURNING id
)
INSERT INTO case_events (case_id, event, detail)
SELECT id, 'needs_attention', 'Failed three runs in a row' FROM stuck
RETURNING case_id;
