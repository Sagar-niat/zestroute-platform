import { useEffect, useState } from 'react';
import { PlatformService, type AuthSessionUser, type LocalDatabaseState } from '@zestroute/shared';

export const restaurantService = new PlatformService('restaurant');

export function useRestaurantSnapshot(): LocalDatabaseState {
  const [snap, setSnap] = useState<LocalDatabaseState>(() => restaurantService.getSnapshot());
  useEffect(() => restaurantService.subscribe(() => setSnap({ ...restaurantService.getSnapshot() })), []);
  return snap;
}

export function useRestaurantAuth() {
  const [session, setSession] = useState<AuthSessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const snap = useRestaurantSnapshot();

  const reload = async () => {
    const u = await restaurantService.getSessionUser();
    setSession(u);
    setLoading(false);
  };

  useEffect(() => {
    void reload();
  }, [snap.profiles.length]);

  return { session, loading, reload };
}
