-- Global error handler: anything the blocks above did not catch ends up here.
INSERT INTO run_errors (workflow, error)
VALUES ({{ workflowContext.name }}::text, {{ JSON.stringify(workflowContext.currentRun.error) }}::text);
