import { useEffect, useState } from "react";

// `load` must keep the same identity between renders (module function or useCallback).
export function useLoad(load) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let ignore = false;
    load().then(
      (data) => !ignore && setState({ data, error: null, loading: false }),
      (error) => !ignore && setState({ data: null, error, loading: false })
    );
    return () => {
      ignore = true;
    };
  }, [load, attempt]);

  return {
    ...state,
    setData: (data) => setState({ data, error: null, loading: false }),
    retry: () => {
      setState({ data: null, error: null, loading: true });
      setAttempt((n) => n + 1);
    },
  };
}
