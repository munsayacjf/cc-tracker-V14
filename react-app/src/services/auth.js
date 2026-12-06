import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null;

export async function signInWithGoogle() {
  if (!supabase) throw new Error('Supabase is not configured. Check your react-app/.env file.');
  const redirectTo = new URL(import.meta.env.BASE_URL + 'dashboard', window.location.origin);
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: redirectTo.toString(),
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) throw error;
}
export async function getCurrentSession() {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}
export function onSessionChange(callback) {
  if (!supabase) return () => {};
  const { data } = supabase.auth.onAuthStateChange(callback);
  return () => data.subscription.unsubscribe();
}
export async function signOut() {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}
export async function fetchTrackerRecord(userId) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.from('cc_tracker_data')
    .select('data,updated_at').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data || null;
}
export async function saveTrackerRecord(userId, envelope) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.from('cc_tracker_data')
    .upsert({ user_id: userId, data: envelope }, { onConflict: 'user_id' })
    .select('updated_at').single();
  if (error) throw error;
  return data;
}

/**
 * Atomic compare-and-swap for an existing tracker row.
 * The update succeeds only if nobody has changed the row since it was read.
 * This closes the read-then-upsert race that could overwrite another device's payments.
 */
export async function saveTrackerRecordIfUnchanged(userId, envelope, expectedUpdatedAt) {
  if (!supabase) throw new Error('Supabase is not configured.');
  if (!expectedUpdatedAt) {
    throw new Error('Cannot safely sync because the cloud version is unknown. Refresh the tracker before trying again.');
  }
  const { data, error } = await supabase.from('cc_tracker_data')
    .update({ data: envelope })
    .eq('user_id', userId)
    .eq('updated_at', expectedUpdatedAt)
    .select('updated_at')
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    const conflictError = new Error('A newer cloud version exists. Your local changes were preserved; syncing was paused.');
    conflictError.code = 'TRACKER_VERSION_CONFLICT';
    throw conflictError;
  }
  return data;
}
export function subscribeToTracker(userId, callback) {
  if (!supabase) return null;
  return supabase.channel('cc-tracker-' + userId)
    .on('postgres_changes', {
      event: 'UPDATE', schema: 'public', table: 'cc_tracker_data', filter: 'user_id=eq.' + userId,
    }, callback).subscribe();
}
export async function removeTrackerSubscription(channel) {
  if (channel && supabase) await supabase.removeChannel(channel);
}
