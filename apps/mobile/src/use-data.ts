import { useCallback, useEffect, useState } from 'react';
import { useIsFocused } from 'expo-router/react-navigation';
import { useApp } from './store';
import { showError } from './ui';

export function useData<T>(loader: () => Promise<T>) {
  const revision = useApp((state) => state.revision);
  const ready = useApp((state) => Boolean(state.settings?.onboarding_completed_at));
  const focused = useIsFocused();
  const [value, setValue] = useState<T>();
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((previous) => previous + 1), []);
  useEffect(() => {
    if (!focused || !ready) return;
    let active = true;
    void loader().then((result) => { if (active) setValue(result); }, () => { if (active) showError(); });
    return () => { active = false; };
  }, [loader, revision, attempt, focused, ready]);
  return { value, retry };
}
