import { useEffect, useState } from 'react';
import { PlatformService, type AuthSessionUser, type LocalDatabaseState } from '@zestroute/shared';

export const deliveryService = new PlatformService('delivery');

export function useDeliverySnapshot(): LocalDatabaseState {
  const [snap, setSnap] = useState<LocalDatabaseState>(() => deliveryService.getSnapshot());
  useEffect(() => deliveryService.subscribe(() => setSnap({ ...deliveryService.getSnapshot() })), []);
  return snap;
}

export function useDeliveryAuth() {
  const [session, setSession] = useState<AuthSessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const snap = useDeliverySnapshot();

  const reload = async () => {
    const u = await deliveryService.getSessionUser();
    setSession(u);
    setLoading(false);
  };

  useEffect(() => {
    void reload();
  }, [snap.profiles.length]);

  return { session, loading, reload };
}
