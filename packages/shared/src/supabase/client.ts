import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;

export function getEnvConfig() {
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> })?.env ?? {};
  const url = metaEnv.VITE_SUPABASE_URL ?? '';
  const anonKey = metaEnv.VITE_SUPABASE_ANON_KEY ?? '';
  const useLocal = metaEnv.VITE_USE_LOCAL_BACKEND === 'true' || !url || !anonKey || url.includes('your-project-ref');

  return {
    supabaseUrl: url,
    supabaseAnonKey: anonKey,
    useLocalBackend: useLocal,
    brandName: metaEnv.VITE_APP_BRAND_NAME ?? 'ZestRoute',
  };
}

export function getSupabaseClient(): SupabaseClient | null {
  const { supabaseUrl, supabaseAnonKey, useLocalBackend } = getEnvConfig();
  if (useLocalBackend || !supabaseUrl || !supabaseAnonKey) return null;
  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return cachedClient;
}
