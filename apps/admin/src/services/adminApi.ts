import { useEffect, useState } from 'react';
import { PlatformService, type AuthSessionUser, type LocalDatabaseState } from '@zestroute/shared';

export const adminService = new PlatformService('admin');

export function useAdminSnapshot(): LocalDatabaseState {
  const [snap, setSnap] = useState<LocalDatabaseState>(() => adminService.getSnapshot());
  useEffect(() => adminService.subscribe(() => setSnap({ ...adminService.getSnapshot() })), []);
  return snap;
}

export function useAdminAuth() {
  const [session, setSession] = useState<AuthSessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const snap = useAdminSnapshot();

  const reload = async () => {
    const u = await adminService.getSessionUser();
    setSession(u);
    setLoading(false);
  };

  useEffect(() => {
    void reload();
  }, [snap.profiles.length]);

  return { session, loading, reload };
}
