-- Puts everything back to its starting point. Run 2_sample_data.sql afterwards.
TRUNCATE followup_steps, cases, outbox, approvals, case_events, run_errors RESTART IDENTITY CASCADE;
