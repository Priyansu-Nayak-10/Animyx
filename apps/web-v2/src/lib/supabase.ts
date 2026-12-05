import { createClient, type SupportedStorage } from '@supabase/supabase-js';

declare global {
  interface Window {
    ENV?: {
      API_BASE?: string;
      SUPABASE_URL?: string;
      SUPABASE_ANON_KEY?: string;
    };
  }
}

const runtimeEnv = typeof window !== 'undefined' ? window.ENV ?? {} : {};
const supabaseUrl = String(import.meta.env.VITE_SUPABASE_URL || runtimeEnv.SUPABASE_URL || '').trim();
const supabaseAnonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY || runtimeEnv.SUPABASE_ANON_KEY || '').trim();

export const SESSION_STORAGE_FLAG = 'Animyx:useSessionStorage';

const dynamicAuthStorage: SupportedStorage = {
  getItem(key) {
    if (typeof window === 'undefined') return null;
    if (window.sessionStorage.getItem(SESSION_STORAGE_FLAG) === 'true') {
      return window.sessionStorage.getItem(key) ?? window.localStorage.getItem(key);
    }
    return window.localStorage.getItem(key) ?? window.sessionStorage.getItem(key);
  },
  setItem(key, value) {
    if (typeof window === 'undefined') return;
    if (window.sessionStorage.getItem(SESSION_STORAGE_FLAG) === 'true') {
      window.sessionStorage.setItem(key, value);
    } else {
      window.localStorage.setItem(key, value);
    }
  },
  removeItem(key) {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(key);
    window.sessionStorage.removeItem(key);
  },
};

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-anon-key',
  {
    auth: {
      storage: dynamicAuthStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
  },
);
