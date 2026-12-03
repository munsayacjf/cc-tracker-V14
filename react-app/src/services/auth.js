import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

export async function signInWithGoogle() {
  if (!supabase) throw new Error('Supabase is not configured. Check your react-app/.env file.');
  const pairMode = new URLSearchParams(window.location.search).get('pair') === '1';
  const redirectTo = new URL(window.location.pathname, window.location.origin);
  if (pairMode) redirectTo.searchParams.set('pair', '1');
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: redirectTo.toString(),
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) throw error;
}
