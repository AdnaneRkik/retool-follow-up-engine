-- Made-up data for a made-up auto parts store. Every address uses example.com.
INSERT INTO followup_steps (process, step_no, action, send_to, subject, body, wait_hours) VALUES
('Vendor backorder', 1, 'email', 'contact', 'Ship date for {reference}', 'Hi {contact_name}, order {reference} is still on backorder. Could you confirm the ship date?', 48),
('Vendor backorder', 2, 'email', 'contact', 'Second request: ship date for {reference}', 'Hi {contact_name}, we still need a ship date for {reference}. The customer is waiting.', 24),
('Vendor backorder', 3, 'escalate', 'purchasing-lead@example.com', 'No answer on {reference}', '{contact_name} has not answered two emails about {reference}. Please call or move the order.', 0),
('Carrier claim', 1, 'email', 'contact', 'Claim for {reference}', 'Hi {contact_name}, we are claiming ${amount} for damaged shipment {reference}. Please confirm receipt.', 72),
('Carrier claim', 2, 'email', 'contact', 'Second request: claim for {reference}', 'Hi {contact_name}, we have no answer yet on the ${amount} claim for {reference}.', 72),
('Carrier claim', 3, 'approval', 'accounts@example.com', 'Write off {reference}', 'No answer from {contact_name} after two emails. Write off ${amount} and refund the customer?', 0),
('Vendor credit', 1, 'email', 'contact', 'Credit due on {reference}', 'Hi {contact_name}, a credit of ${amount} is due for return {reference}. When will it be issued?', 48),
('Vendor credit', 2, 'approval', 'accounts@example.com', 'Deduct credit for {reference}', 'No answer from {contact_name}. Deduct ${amount} from the next payment?', 0);

INSERT INTO cases (process, reference, contact_name, contact_email, amount, step_no, next_due_at) VALUES
('Vendor backorder', 'PO-1041', 'Dana at Ridge Lighting', 'dana@example.com', NULL, 1, now() - interval '1 hour'),
('Vendor backorder', 'PO-1038', 'Lee at Summit Racks', 'lee@example.com', NULL, 2, now() - interval '3 hours'),
('Vendor backorder', 'PO-1022', 'Sam at Trail Armor', 'sam@example.com', NULL, 3, now() - interval '5 hours'),
('Vendor backorder', 'PO-1055', 'Kim at Ridge Lighting', 'kim@example.com', NULL, 2, now() + interval '20 hours'),
('Carrier claim', 'SHP-7710', 'Claims desk', 'claims@example.com', 186.40, 1, now() - interval '30 minutes'),
('Carrier claim', 'SHP-7655', 'Claims desk', 'claims@example.com', 412.00, 3, now() - interval '2 hours'),
('Vendor credit', 'RMA-310', 'Alex at Summit Racks', 'alex@example.com', 95.25, 2, now() - interval '4 hours'),
('Vendor credit', 'RMA-318', 'Jo at Trail Armor', NULL, 60.00, 1, now() - interval '1 hour');  -- no email on purpose

-- Messages that went out before today, so cases already on step 2 or 3 have a history.
INSERT INTO outbox (case_id, step_no, send_to, subject, body, created_at)
SELECT c.id, s.step_no, c.contact_email,
  replace(s.subject, '{reference}', c.reference),
  replace(replace(replace(s.body, '{reference}', c.reference), '{contact_name}', c.contact_name), '{amount}', COALESCE(c.amount::text, '')),
  c.next_due_at - make_interval(hours => (SELECT sum(w.wait_hours)::int FROM followup_steps w
    WHERE w.process = c.process AND w.step_no >= s.step_no AND w.step_no < c.step_no))
FROM cases c JOIN followup_steps s ON s.process = c.process AND s.step_no < c.step_no;
