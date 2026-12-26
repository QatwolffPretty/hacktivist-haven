'use server';

import { notFound, redirect } from 'next/navigation';
import { readAccount } from '@/lib/auth/account';
import { emailValue, hasRoute } from '@/lib/auth/policy';
import { parseUuid } from '@/lib/admin/policy';
import { onboardingEnabled } from '@/lib/onboarding/config';
import { invitationRole } from '@/lib/onboarding/policy';
import { createClient } from '@/lib/supabase/server';

async function requireRole(route: 'super-admin' | 'admin' | 'student') {
  if (!onboardingEnabled()) notFound();
  const result = await readAccount();
  if (result.status !== 'active' || !hasRoute(result.account.roles, route)) notFound();
  return '/dashboard/'+route+'/admissions?notice=';
}
export async function approveInvitation(form: FormData) {
  const path = await requireRole('super-admin');
  const email = emailValue(form.get('email'));
  const role = invitationRole(form.get('role'));
  if (!email || !role) redirect(path+'invalid');
  let notice = 'failed';
  try {
    const client = await createClient();
    const {error} = await client.from('learning_invitations').insert({email, invited_role:role});
    notice = !error ? 'approved' : error.code === '23505' ? 'duplicate' : 'failed';
  } catch {}
  redirect(path+notice);
}
export async function revokeInvitation(form: FormData) {
  const path = await requireRole('super-admin');
  const id = parseUuid(form.get('id'));
  if (!id) redirect(path+'invalid');
  let notice = 'failed';
  try {
    const client = await createClient();
    const {data,error} = await client.rpc('revoke_learning_invitation',{p_id:id});
    if (!error && data === true) notice = 'revoked';
  } catch {}
  redirect(path+notice);
}
export async function claimInvitation(form: FormData) {
  const path = await requireRole('student');
  const role = invitationRole(form.get('role'));
  if (!role) redirect(path+'invalid');
  let notice = 'not-approved';
  try {
    const client = await createClient();
    const {data,error} = await client.rpc('claim_learning_invitation',{p_role:role});
    if (!error && data === true) notice = 'claimed';
  } catch {}
  redirect(path+notice);
}
export async function enrolStudent(form: FormData) {
  const route = form.get('route');
  if (route !== 'admin' && route !== 'super-admin') notFound();
  const path = await requireRole(route);
  const classId = parseUuid(form.get('classId'));
  const studentId = parseUuid(form.get('studentId'));
  if (!classId || !studentId) redirect(path+'invalid');
  let notice = 'failed';
  try {
    const client = await createClient();
    const {error} = await client.from('enrolments').insert({class_id:classId,student_id:studentId});
    notice = !error ? 'enrolled' : error.code === '23505' ? 'duplicate' : 'failed';
  } catch {}
  redirect(path+notice);
}

export async function assignBreakingBarriersPlacement(form: FormData) {
  const path = await requireRole('super-admin');
  const classId = parseUuid(form.get('classId'));
  const studentId = parseUuid(form.get('studentId'));
  const raw = form.get('revision');
  const revision = typeof raw==='string' && /^\d{1,9}$/.test(raw) ? Number(raw) : -1;
  if (!classId || !studentId || revision<0) redirect(path+'invalid');
  let notice='failed';
  try {
    const client=await createClient();
    const {data,error}=await client.rpc('assign_breaking_barriers_placement',{p_student:studentId,p_class:classId,p_expected_revision:revision});
    if(!error)notice=data===true?'placement-saved':'placement-conflict';
  } catch {}
  redirect(path+notice);
}
