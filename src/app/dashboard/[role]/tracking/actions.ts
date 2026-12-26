'use server';
import {notFound,redirect} from 'next/navigation';
import {readAccount} from '@/lib/auth/account';
import {hasRoute} from '@/lib/auth/policy';
import {parseUuid} from '@/lib/admin/policy';
import {trackingEnabled} from '@/lib/tracking/config';
import {attendanceValue,boundedInteger,boundedText} from '@/lib/tracking/policy';
import {createClient} from '@/lib/supabase/server';

async function staff(form:FormData){
 const role=form.get('route');
 if(!trackingEnabled()||(role!=='admin'&&role!=='super-admin'&&role!=='tutor'))notFound();
 const result=await readAccount();
 if(result.status!=='active'||!hasRoute(result.account.roles,role))notFound();
 const classId=parseUuid(form.get('classId')),student=parseUuid(form.get('studentId')),session=parseUuid(form.get('sessionId'));
 const query=new URLSearchParams();
 if(classId)query.set('class',classId);
 if(student)query.set('learner',student);
 if(session)query.set('session',session);
 return {classId,student,session,path:'/dashboard/'+role+'/tracking?'+query.toString()+(query.size?'&':'')+'notice='};
}
const outcomes=['saved','invalid','denied','stale','unchanged','reason-required'];
export async function markAttendance(form:FormData){
 const {classId,student,session,path}=await staff(form);
 const status=attendanceValue(form.get('status')),expected=boundedInteger(form.get('revision'),2147483646),reason=boundedText(form.get('reason'),500);
 if(!classId||!student||!session||!status||expected===null||reason===null)redirect(path+'invalid');
 let notice='failed';
 try{
  const client=await createClient();
  const {data,error}=await client.rpc('record_attendance',{p_session:session,p_student:student,p_status:status,p_expected:expected,p_reason:reason});
  if(!error&&data&&outcomes.includes(data)) notice=data;
 }catch{}
 redirect(path+notice);
}
export async function saveProgress(form:FormData){
 const {classId,student,path}=await staff(form);
 const percent=boundedInteger(form.get('progress'),100),expected=boundedInteger(form.get('revision'),2147483646),feedback=boundedText(form.get('feedback'),1000);
 if(!classId||!student||percent===null||expected===null||feedback===null)redirect(path+'invalid');
 let notice='failed';
 try{
  const client=await createClient();
  const {data,error}=await client.rpc('record_learning_progress',{p_class:classId,p_student:student,p_percent:percent,p_feedback:feedback,p_expected:expected});
  if(!error&&data&&outcomes.includes(data)) notice=data;
 }catch{}
 redirect(path+notice);
}
