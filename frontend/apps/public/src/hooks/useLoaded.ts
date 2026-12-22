import { useCallback, useEffect, useState } from 'react';

/** Data from the server. `load` must stay the same function until something else is to be loaded. */
export function useLoaded<Data>(load: () => Promise<Data>) {
  const [state, setState] = useState<{ data: Data | null; error: unknown }>({ data: null, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let wanted = true;
    load().then(
      (data) => wanted && setState({ data, error: null }),
      (error: unknown) => wanted && setState((current) => ({ data: current.data, error: error ?? true })),
    );
    return () => {
      wanted = false;
    };
  }, [load, attempt]);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);
  return { ...state, reload };
}
