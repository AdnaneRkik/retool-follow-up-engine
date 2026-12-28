// Retool generates hooks/backend.ts from the backend functions. This does the same job in the browser.
import { useCallback, useState } from 'react';
import decideApproval from '../../app/backend/decideApproval.ts';
import getHistory from '../../app/backend/getHistory.ts';
import listApprovals from '../../app/backend/listApprovals.ts';
import listCases from '../../app/backend/listCases.ts';
import listSteps from '../../app/backend/listSteps.ts';
import markAnswered from '../../app/backend/markAnswered.ts';
import retryCase from '../../app/backend/retryCase.ts';
import saveStep from '../../app/backend/saveStep.ts';

const user = { email: 'you@example.com' };
const hook = (fn: any) => () => {
  const [state, setState] = useState<{ data?: any; error?: string; loading: boolean }>({ loading: false });
  const trigger = useCallback((params?: any) => {
    setState((old) => ({ ...old, loading: true, error: undefined }));
    const result = fn({ params, user }).then(
      (data: any) => { setState({ data, loading: false }); return data; },
      (error: Error) => { setState((old) => ({ ...old, error: error.message, loading: false })); throw error; },
    );
    result.catch(() => {});
    return { result };
  }, []);
  return { ...state, trigger };
};
export const useDecideApproval = hook(decideApproval);
export const useGetHistory = hook(getHistory);
export const useListApprovals = hook(listApprovals);
export const useListCases = hook(listCases);
export const useListSteps = hook(listSteps);
export const useMarkAnswered = hook(markAnswered);
export const useRetryCase = hook(retryCase);
export const useSaveStep = hook(saveStep);
