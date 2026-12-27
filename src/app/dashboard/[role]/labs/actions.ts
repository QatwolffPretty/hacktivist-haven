'use server';
import {notFound,redirect} from 'next/navigation';
import {readAccount} from '@/lib/auth/account';
import {hasRoute} from '@/lib/auth/policy';
import {parseUuid} from '@/lib/admin/policy';
import {learningWorkspaceEnabled} from '@/lib/learning/config';
import {createClient} from '@/lib/supabase/server';
const staff=['super-admin','admin','tutor'];
function field(f:FormData,k:string,max:number){const x=f.get(k);return typeof x==='string'&&x.length<=max?x.trim():null;}
async function context(f:FormData,allowed:string[]){
 const role=f.get('role'),c=parseUuid(f.get('class'));
 if(!(await learningWorkspaceEnabled())||typeof role!=='string'||!allowed.includes(role)||!c)notFound();
 const a=await readAccount();if(a.status!=='active'||!hasRoute(a.account.roles,role))notFound();
 const db=await createClient();
 if(role==='tutor'){const r=await db.from('classes').select('id').eq('id',c).eq('instructor_id',a.account.id).maybeSingle();if(r.error||!r.data)notFound();}
 return {db,c,id:a.account.id,path:'/dashboard/'+role+'/labs?class='+c+'&notice='};
}
export async function saveLab(f:FormData){
 const {db,c,path}=await context(f,staff),id=parseUuid(f.get('lab')),title=field(f,'title',150),instructions=field(f,'instructions',8000),kind=field(f,'kind',10),max=field(f,'max',2),rev=field(f,'revision',10),due=field(f,'due',16);
 if(!title||!instructions||!kind||!['GUIDED','CHALLENGE'].includes(kind)||!max||!/^\d+$/.test(max)||+max<1||+max>10||rev===null||!/^\d+$/.test(rev)||+rev>2147483646||(!id&&f.get('lab'))||due===null||(due!==''&&!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(due)))redirect(path+'invalid');
 const date=due?new Date(due+':00+08:00'):null;
 if(date&&!Number.isFinite(date.getTime()))redirect(path+'invalid');
 const r=await db.rpc('save_lab',{p_class:c,p_id:id,p_expected:+rev,p_title:title,p_kind:kind,p_instructions:instructions,p_max:+max,p_publish:f.get('publish')==='yes',p_due:date?.toISOString()??null,p_archive:f.get('intent')==='archive'});
 redirect(path+(r.error?'failed':'saved'));
}
export async function startLab(f:FormData){
 const {db,c,path}=await context(f,['student']),lab=parseUuid(f.get('lab'));
 if(!lab)notFound();
 const own=await db.rpc('own_learning_classes');if(own.error||!own.data.some(x=>x.id===c))notFound();
 const l=await db.from('lab_assignments').select('id').eq('id',lab).eq('class_id',c).eq('published',true).is('archived_at',null).maybeSingle();if(l.error||!l.data)notFound();
 const r=await db.rpc('start_lab',{p_lab:lab});redirect(path+(r.error?'failed':'started'));
}
export async function submitLab(f:FormData){
 const {db,c,path,id}=await context(f,['student']),attempt=parseUuid(f.get('attempt')),evidence=field(f,'evidence',8000),abandon=f.get('intent')==='abandon';
 if(!attempt||(!abandon&&!evidence))redirect(path+'invalid');
 const a=await db.from('lab_attempts').select('id').eq('id',attempt).eq('class_id',c).eq('student_id',id).maybeSingle();if(a.error||!a.data)notFound();
 const r=await db.rpc('submit_lab',{p_attempt:attempt,p_evidence:evidence??'',p_abandon:abandon});redirect(path+(r.error||!r.data?'failed':abandon?'abandoned':'submitted'));
}
export async function reviewLab(f:FormData){
 const {db,c,path}=await context(f,staff),attempt=parseUuid(f.get('attempt')),outcome=field(f,'outcome',20),feedback=field(f,'feedback',2000);
 if(!attempt||!outcome||!['COMPLETED','NEEDS_REVISION'].includes(outcome)||!feedback)redirect(path+'invalid');
 const a=await db.from('lab_attempts').select('id').eq('id',attempt).eq('class_id',c).maybeSingle();if(a.error||!a.data)notFound();
 const r=await db.rpc('review_lab',{p_attempt:attempt,p_outcome:outcome,p_feedback:feedback});redirect(path+(r.error||!r.data?'failed':'reviewed'));
}
