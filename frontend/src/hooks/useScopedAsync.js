import { useCallback, useEffect, useState } from 'react';
import { runScopedRequest } from './scopedRequest';

/** Never expose a previous selection's data, including the render before effect cleanup. */
export function useScopedAsync(scope, load) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState(null);
  const [selection, setSelection] = useState({ scope, attempt, version: 0 });
  const changed = selection.scope !== scope || selection.attempt !== attempt;
  // Version A → B → A too: neither A's old draft nor an old save callback can affect the new A.
  if (changed) {
    setSelection({ scope, attempt, version: selection.version + 1 });
  }
  const key = JSON.stringify([scope, attempt, selection.version]);
  const enabled = scope !== null;

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    runScopedRequest(load, controller.signal, (result) => setState({ ...result, key }));
    return () => controller.abort();
  }, [enabled, key, load]);

  const refresh = useCallback(() => setAttempt((value) => value + 1), []);
  const setData = useCallback(
    (update) => {
      setState((previous) =>
        previous?.key === key && previous.status === 'ready'
          ? { ...previous, data: typeof update === 'function' ? update(previous.data) : update }
          : previous,
      );
    },
    [key],
  );
  const current = enabled && !changed && state?.key === key ? state : null;
  return {
    data: current?.data,
    error: current?.error,
    ready: current?.status === 'ready',
    loading: enabled && !current,
    refresh,
    setData,
  };
}
