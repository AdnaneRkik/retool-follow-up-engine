// Fails the run on purpose if any case failed, so the global error handler logs it.
// It runs last, so one bad case never stops the others.
const failed = findFailures.data;
if (failed.length) {
  throw new Error(`${failed.length} of ${planActions.data.length} cases failed: ${failed.map((row) => row.reference).join(', ')}`);
}
return { handled: planActions.data.length };
