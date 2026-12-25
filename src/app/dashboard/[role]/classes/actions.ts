'use server';

import { notFound, redirect } from 'next/navigation';
import { readAccount } from '@/lib/auth/account';
import { hasRoute } from '@/lib/auth/policy';
import { isAdminRoute, parseUuid } from '@/lib/admin/policy';
import { onboardingEnabled } from '@/lib/onboarding/config';
import { learningEnabled } from '@/lib/learning/config';
import { capacityValue, malaysiaDateTime, programmeValue, titleValue } from '@/lib/learning/policy';
import { createClient } from '@/lib/supabase/server';

async function requireAdmin(form: FormData) {
  const route = form.get('route');
  if (!learningEnabled() || typeof route !== 'string' || !isAdminRoute(route)) notFound();
  const result = await readAccount();
  if (result.status !== 'active' || !hasRoute(result.account.roles, route)) notFound();
  return '/dashboard/' + route + '/classes';
}

export async function createClass(form: FormData) {
  const path = await requireAdmin(form);
  const title = titleValue(form.get('title'));
  const programme = programmeValue(form.get('programme'));
  const instructor = parseUuid(form.get('instructor'));
  const capacity = capacityValue(form.get('capacity'));
  const manual = onboardingEnabled() && form.get('manual')==='yes';
  if (!title || !programme || !instructor || capacity === null || (manual && programme!=='adult')) redirect(path + '?notice=invalid');
  let saved = false;
  try {
    const client = await createClient();
    const { error } = await client.from('classes').insert({
      title, programme_slug: programme, instructor_id: instructor, capacity,
      ...(onboardingEnabled() ? {manual_enrolment_allowed:manual} : {}),
    });
    saved = !error;
  } catch { /* Generic error, no database details in browser. */ }
  redirect(path + '?notice=' + (saved ? 'class-saved' : 'failed'));
}

export async function createSession(form: FormData) {
  const path = await requireAdmin(form);
  const title = titleValue(form.get('title'));
  const classId = parseUuid(form.get('classId'));
  const start = malaysiaDateTime(form.get('start'));
  const end = malaysiaDateTime(form.get('end'));
  if (!title || !classId || !start || !end || end <= start) redirect(path + '?notice=invalid');
  let saved = false;
  try {
    const client = await createClient();
    const { error } = await client.from('sessions').insert({
      title, class_id: classId, starts_at: start, ends_at: end,
    });
    saved = !error;
  } catch { /* Generic error. */ }
  redirect(path + '?notice=' + (saved ? 'session-saved&date='+encodeURIComponent(String(form.get('start')).slice(0,10))+'&day='+encodeURIComponent(String(form.get('start')).slice(0,10)) : 'failed'));
}

export async function assignCohortTutor(form:FormData) {
  const path=await requireAdmin(form);
  if(form.get('route')!=='super-admin') notFound();
  const cohort=parseUuid(form.get('classId')), tutor=parseUuid(form.get('instructor'));
  const capacity=capacityValue(form.get('capacity'));
  if(!cohort||!tutor||capacity===null) redirect(path+'?notice=invalid');
  let saved=false;
  try {
    const client=await createClient();
    const {data,error}=await client.rpc('assign_cohort_tutor',{p_class:cohort,p_tutor:tutor,p_capacity:capacity});
    saved=!error&&data===true;
  } catch { /* Generic error */ }
  redirect(path+'?notice='+(saved?'tutor-assigned':'failed'));
}
