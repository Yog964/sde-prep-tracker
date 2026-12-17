import { createClient } from '@supabase/supabase-js';

function normalizeSupabaseUrl(raw) {
  const value = (raw || '').trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
  if (!value || value.includes('YOUR_PROJECT_REF')) return '';
  return value;
}

const supabaseUrl = normalizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL);
const rawAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
const supabaseAnonKey = rawAnonKey.startsWith('YOUR_') ? '' : rawAnonKey;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
