import { createClient } from '@supabase/supabase-js';
import type { Trip } from '../types/troupe';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase =
  supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

export async function fetchTripsFromSupabase(): Promise<Trip[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('troupe_trips')
    .select('data')
    .order('updated_at', { ascending: false });

  if (error || !data) {
    return null;
  }
  return data.map((row) => row.data as Trip);
}

export async function fetchTripByIdFromSupabase(tripId: string): Promise<Trip | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('troupe_trips')
    .select('data')
    .eq('id', tripId)
    .limit(1)
    .maybeSingle();

  if (error || !data?.data) {
    return null;
  }
  return data.data as Trip;
}

export async function fetchTripByInviteCodeFromSupabase(inviteCode: string): Promise<Trip | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('troupe_trips')
    .select('data')
    .ilike('invite_code', inviteCode.trim())
    .limit(1)
    .maybeSingle();

  if (error || !data?.data) {
    return null;
  }
  return data.data as Trip;
}

export async function upsertTripToSupabase(trip: Trip): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('troupe_trips').upsert(
    {
      id: trip.id,
      invite_code: trip.inviteCode,
      title: trip.title,
      data: trip,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) {
    console.warn('Supabase upsertTrip error:', error.message);
  }
}

export async function deleteTripFromSupabase(tripId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('troupe_trips').delete().eq('id', tripId);
}
