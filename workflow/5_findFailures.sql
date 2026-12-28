-- Retool's Loop block hides failed items when its error policy is "Ignore".
-- A case that is still claimed after the loop is one whose update failed.
SELECT id, reference FROM cases
WHERE status = 'open' AND claimed_until > now()
  AND id = ANY (string_to_array({{ planActions.data.map((plan) => plan.case_id).join(',') }}::text, ',')::int[])
ORDER BY id;
