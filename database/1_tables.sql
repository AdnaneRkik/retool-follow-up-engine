-- Follow-up engine tables. Paste into the Retool Database SQL editor (Postgres).
CREATE TABLE followup_steps (
  id serial PRIMARY KEY,
  process text NOT NULL,
  step_no int NOT NULL,
  action text NOT NULL CHECK (action IN ('email', 'escalate', 'approval')),
  send_to text NOT NULL DEFAULT 'contact',      -- 'contact' or a fixed address
  subject text NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  wait_hours int NOT NULL DEFAULT 48 CHECK (wait_hours >= 0),  -- wait after this step
  UNIQUE (process, step_no)
);
CREATE TABLE cases (
  id serial PRIMARY KEY,
  process text NOT NULL,
  reference text NOT NULL,
  contact_name text NOT NULL,
  contact_email text,
  amount numeric(10,2),
  status text NOT NULL DEFAULT 'open' CHECK (status IN
    ('open', 'waiting_approval', 'escalated', 'approved', 'rejected', 'answered', 'needs_attention')),
  step_no int NOT NULL DEFAULT 1,
  next_due_at timestamptz NOT NULL DEFAULT now(),
  attempts int NOT NULL DEFAULT 0,
  claimed_until timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE outbox (                            -- messages are written here, not sent
  id serial PRIMARY KEY,
  case_id int NOT NULL REFERENCES cases(id),
  step_no int NOT NULL,
  send_to text NOT NULL,
  subject text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (case_id, step_no)                      -- a step can never send twice
);
CREATE TABLE approvals (
  id serial PRIMARY KEY,
  case_id int NOT NULL REFERENCES cases(id),
  step_no int NOT NULL,
  amount numeric(10,2),
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'withdrawn')),
  decided_by text,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (case_id, step_no)
);
CREATE TABLE case_events (
  id serial PRIMARY KEY,
  case_id int REFERENCES cases(id),
  event text NOT NULL,
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE run_errors (
  id serial PRIMARY KEY,
  workflow text NOT NULL,
  error text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cases_due ON cases (next_due_at) WHERE status = 'open';
