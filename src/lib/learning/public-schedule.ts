import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { databaseEnvironmentAllowed, productionCoreAllowed } from '@/lib/release/policy';
import { calendarPeriod } from './calendar';
export function publicScheduleEnabled() {
  return databaseEnvironmentAllowed(process.env) && (process.env.HH_ENABLE_PUBLIC_SCHEDULE === 'true' || (productionCoreAllowed(process.env) && process.env.HH_ENABLE_PUBLIC_SCHEDULE !== 'false'));
}
export async function getPublicSchedule(period: ReturnType<typeof calendarPeriod>) {
  if (!publicScheduleEnabled()) return { mode:'disabled' as const, sessions:[], limited:false };
  try {
    const client=await createClient();
    const {data,error}=await client.rpc('public_class_schedule',{p_start:period.startInstant,p_end:period.endInstant});
    if(error||!data) return {mode:'unavailable' as const,sessions:[],limited:false};
    return {mode:'live' as const,sessions:data.slice(0,250).map(s=>({...s,classTitle:s.programme,classLabel:s.title,seatsRemaining:s.seats_remaining})),limited:data.length>250};
  } catch { return {mode:'unavailable' as const,sessions:[],limited:false}; }
}
