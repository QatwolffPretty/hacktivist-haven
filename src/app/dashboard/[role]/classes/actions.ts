'use server';

import { notFound, redirect } from 'next/navigation';
import { readAccount } from '@/lib/auth/account';
import { emailValue, hasRoute } from '@/lib/auth/policy';
import { isAdminRoute, parseUuid } from '@/lib/admin/policy';
import { onboardingEnabled } from '@/lib/onboarding/config';
import { classManagementEnabled, learningEnabled } from '@/lib/learning/config';
import { capacityValue, malaysiaDateTime, programmeValue, titleValue } from '@/lib/learning/policy';
import { validDay } from '@/lib/learning/calendar';
import { publicScheduleEnabled } from '@/lib/learning/public-schedule';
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

export async function createClassAndSession(form:FormData) {
  const path=await requireAdmin(form);
  const title=titleValue(form.get('title')), programme=programmeValue(form.get('programme'));
  const instructor=parseUuid(form.get('instructor')), rawAssistant=form.get('assistant');
  const assistant=rawAssistant===''?null:parseUuid(rawAssistant), capacity=capacityValue(form.get('capacity'));
  const session=titleValue(form.get('sessionTitle')), start=malaysiaDateTime(form.get('start')), end=malaysiaDateTime(form.get('end'));
  const manual=onboardingEnabled()&&form.get('manual')==='yes';
  if(!title||!programme||!instructor||capacity===null||!session||!start||!end||end<=start||(rawAssistant!==''&&!assistant)||assistant===instructor||(manual&&programme!=='adult')) redirect(path+'?notice=invalid');
  let saved=false;
  try {
    const client=await createClient();
    const {data,error}=await client.rpc('create_class_and_session',{p_title:title,p_programme:programme,p_instructor:instructor,p_assistant:assistant,p_capacity:capacity,p_manual:manual,p_session_title:session,p_start:start,p_end:end});
    saved=!error&&!!data;
  } catch {}
  const day=String(form.get('start')).slice(0,10);
  redirect(path+'?notice='+(saved?'class-session-saved&date='+encodeURIComponent(day)+'&day='+encodeURIComponent(day):'failed'));
}
export async function setClassAssistant(form:FormData) {
  const path=await requireManagement(form);
  const id=parseUuid(form.get('classId')), expected=revisionValue(form.get('revision')), reason=changeReason(form.get('reason'));
  const raw=form.get('assistant'), assistant=raw===''?null:parseUuid(raw);
  if(!id||expected===null||!reason||(raw!==''&&!assistant)) returnTo(path,form,'invalid');
  let notice='failed';
  try {
    const client=await createClient();
    const {data,error}=await client.rpc('set_class_assistant',{p_class:id,p_expected:expected,p_assistant:assistant,p_reason:reason});
    if(!error)notice=data?'assistant-saved':'conflict';
  } catch {}
  returnTo(path,form,notice);
}
export async function createSession(form: FormData) {
  const path = await requireAdmin(form);
  const title = titleValue(form.get('title'));
  const classId = parseUuid(form.get('classId'));
  const start = malaysiaDateTime(form.get('start'));
  const end = malaysiaDateTime(form.get('end'));
  const rawInstructor=form.get('lessonInstructor'), rawAssistant=form.get('lessonAssistant');
  const instructor=parseUuid(rawInstructor), assistant=rawAssistant===''?null:parseUuid(rawAssistant);
  if (!title || !classId || !start || !end || end <= start || (rawInstructor!==null&&(!instructor||(rawAssistant!==''&&!assistant)||instructor===assistant))) redirect(path + '?notice=invalid');
  let saved = false;
  try {
    const client = await createClient();
    const { error } = await client.from('sessions').insert({
      title, class_id: classId, starts_at: start, ends_at: end,
      ...(instructor?{lesson_instructor_id:instructor,lesson_assistant_id:assistant}:{}),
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

async function requireManagement(form: FormData) {
  const path=await requireAdmin(form);
  if(!classManagementEnabled()||form.get('route')!=='super-admin') notFound();
  return path;
}
function revisionValue(value:unknown) {
  return typeof value==='string'&&/^\d{1,9}$/.test(value)?Number(value):null;
}
function changeReason(value:unknown) {
  return typeof value==='string'&&value.trim().length>0&&value.trim().length<=500?value.trim():null;
}
function returnTo(path:string,form:FormData,notice:string,day?:string):never {
  const date=validDay(day||form.get('date'));
  const q=new URLSearchParams({notice});
  if(date){q.set('date',date);q.set('day',date);}
  const view=form.get('view');
  if(view==='week')q.set('view','week');
  const page=form.get('page');
  if(typeof page==='string'&&/^\d{1,4}$/.test(page))q.set('page',page);
  const learners=form.get('learners');
  if(typeof learners==='string'&&/^\d{1,4}$/.test(learners))q.set('learners',learners);
  redirect(path+'?'+q.toString());
}
export async function editClass(form:FormData) {
  const path=await requireManagement(form);
  const id=parseUuid(form.get('classId')), expected=revisionValue(form.get('revision')),
    title=titleValue(form.get('title')), reason=changeReason(form.get('reason'));
  const rawTutor=form.get('instructor'), rawCapacity=form.get('capacity'), rawWindow=form.get('window');
  const tutor=rawTutor===''?null:parseUuid(rawTutor);
  const capacity=rawCapacity===''?null:capacityValue(rawCapacity);
  const window=rawWindow===null||rawWindow===''?null:titleValue(rawWindow);
  if(!id||expected===null||!title||!reason||(rawTutor!==''&&!tutor)||(rawCapacity!==''&&capacity===null)||
    (rawWindow!==null&&rawWindow!==''&&!window)||((tutor===null)!==(capacity===null))) returnTo(path,form,'invalid');
  let notice='failed';
  try{
    const client=await createClient();
    const {data,error}=await client.rpc('edit_class',{p_class:id!,p_expected:expected!,p_title:title!,p_window:window,p_tutor:tutor,p_capacity:capacity,p_reason:reason!});
    if(!error)notice=data?'class-edited':'conflict';
  }catch{}
  returnTo(path,form,notice);
}
export async function editSession(form:FormData) {
  const path=await requireManagement(form);
  const id=parseUuid(form.get('sessionId')),expected=revisionValue(form.get('revision')),reason=changeReason(form.get('reason'));
  const cancel=form.get('cancel')==='yes';
  const title=cancel?null:titleValue(form.get('title')),start=cancel?null:malaysiaDateTime(form.get('start')),end=cancel?null:malaysiaDateTime(form.get('end'));
  if(!id||expected===null||!reason||(!cancel&&(!title||!start||!end||end<=start)))returnTo(path,form,'invalid');
  let notice='failed';
  try{
    const client=await createClient();
    const {data,error}=await client.rpc('edit_session',{p_session:id!,p_expected:expected!,p_title:title,p_start:start,p_end:end,p_cancel:cancel,p_reason:reason!});
    if(!error)notice=data?(cancel?'session-cancelled':'session-edited'):'conflict';
  }catch{}
  returnTo(path,form,notice,notice==='session-edited'?String(form.get('start')).slice(0,10):undefined);
}
export async function approveClassLearner(form:FormData) {
  const path=await requireManagement(form);
  if(!onboardingEnabled())notFound();
  const email=emailValue(form.get('email'));
  if(!email)returnTo(path,form,'invalid');
  let notice='failed';
  try{
    const client=await createClient();
    const {error}=await client.from('learning_invitations').insert({email:email!,invited_role:'STUDENT'});
    notice=!error?'learner-approved':error.code==='23505'?'duplicate':'failed';
  }catch{}
  returnTo(path,form,notice);
}
export async function placeClassLearner(form:FormData) {
  const path=await requireManagement(form);
  if(!onboardingEnabled())notFound();
  const classId=parseUuid(form.get('classId')),studentId=parseUuid(form.get('studentId')),revision=revisionValue(form.get('revision'));
  if(!classId||!studentId||revision===null)returnTo(path,form,'invalid');
  let notice='failed';
  try{
    const client=await createClient();
    const {data,error}=await client.rpc('assign_breaking_barriers_placement',{p_student:studentId!,p_class:classId!,p_expected_revision:revision!});
    if(!error)notice=data?'placement-saved':'conflict';
  }catch{}
  returnTo(path,form,notice);
}

export async function publishSession(form:FormData) {
  const path=await requireManagement(form);
  if(!publicScheduleEnabled())notFound();
  const id=parseUuid(form.get('sessionId')),title=titleValue(form.get('publicTitle'));
  const action=form.get('publication');
  if(!id||!title||!['publish','unpublish'].includes(String(action)))returnTo(path,form,'invalid');
  let notice='failed';
  try {
    const client=await createClient();
    const {data,error}=await client.rpc('publish_class_session',{p_session:id!,p_title:title!,p_publish:action==='publish'});
    if (!error&&data) notice=action==='publish'?'session-published':'session-unpublished';
  } catch {}
  returnTo(path,form,notice);
}

export async function editLessonStaff(form:FormData) {
 const path=await requireManagement(form); const id=parseUuid(form.get('sessionId')), expected=revisionValue(form.get('revision')), instructor=parseUuid(form.get('lessonInstructor')), raw=form.get('lessonAssistant'), assistant=raw===''?null:parseUuid(raw), reason=changeReason(form.get('reason'));
 if(!id||expected===null||!instructor||(raw!==''&&!assistant)||instructor===assistant||!reason)returnTo(path,form,'invalid');
 let notice='failed'; try { const client=await createClient(); const {data,error}=await (client as any).rpc('edit_lesson_staff',{p_session:id,p_expected:expected,p_instructor:instructor,p_assistant:assistant,p_reason:reason}); if(!error)notice=data?'lesson-staff-saved':'conflict'; }catch{}
 returnTo(path,form,notice);
}
