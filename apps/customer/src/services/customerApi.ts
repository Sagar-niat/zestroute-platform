import { useEffect, useState } from 'react';
import { PlatformService, type AuthSessionUser, type LocalDatabaseState } from '@zestroute/shared';

export const customerService = new PlatformService('customer');

export function usePlatformSnapshot(): LocalDatabaseState {
  const [snap, setSnap] = useState<LocalDatabaseState>(() => customerService.getSnapshot());

  useEffect(() => {
    const refresh = () => setSnap({ ...customerService.getSnapshot() });
    return customerService.subscribe(refresh);
  }, []);

  return snap;
}

export function useCustomerAuth() {
  const [session, setSession] = useState<AuthSessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const snap = usePlatformSnapshot();

  const reload = async () => {
    const user = await customerService.getSessionUser();
    setSession(user);
    setLoading(false);
  };

  useEffect(() => {
    void reload();
  }, [snap.profiles.length]);

  return { session, loading, reload };
}
