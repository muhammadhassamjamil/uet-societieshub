import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ||
  'https://bzakcrymazlkyoiphebc.supabase.co';

export const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  'sb_publishable_fhLFQHQoSDN6adMEGg77Lg_a7Aj6fOk';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export function isNetworkFetchError(err: unknown): boolean {
  if (!err) return false;
  const msg = (
    typeof err === 'string'
      ? err
      : (err as { message?: string; details?: string }).message ||
        (err as { details?: string }).details ||
        String(err)
  ).toLowerCase();

  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('err_name_not_resolved') ||
    msg.includes('dns') ||
    msg.includes('timeout') ||
    msg.includes('timed out') ||
    msg.includes('abort') ||
    msg.includes('econnrefused') ||
    msg.includes('502') ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('typeerror')
  );
}

export const BACKEND_STATUS_EVENT = 'uet:backend-status';

export function emitBackendOffline(offline: boolean) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BACKEND_STATUS_EVENT, { detail: { offline } }));
  }
}
