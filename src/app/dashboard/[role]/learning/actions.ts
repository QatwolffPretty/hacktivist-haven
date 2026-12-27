'use server';
import {notFound,redirect} from 'next/navigation';
import {readAccount} from '@/lib/auth/account';
import {hasRoute,emailValue} from '@/lib/auth/policy';
import {parseUuid} from '@/lib/admin/policy';
import {learningWorkspaceEnabled} from '@/lib/learning/config';
import {createClient} from '@/lib/supabase/server';
const bucket='hh-learning-pdfs';
function value(f:FormData,k:string,max:number){const v=f.get(k);return typeof v==='string'&&v.length<=max?v.trim():null;}
function integer(f:FormData,k:string,min:number,max:number){const t=value(f,k,10);return t!==null&&/^\d+$/.test(t)&&Number(t)>=min&&Number(t)<=max?Number(t):null;}
async function context(f:FormData,roles:string[]){
 const role=f.get('role');
 if(!(await learningWorkspaceEnabled())||typeof role!=='string'||!roles.includes(role))notFound();
 const a=await readAccount();if(a.status!=='active'||!hasRoute(a.account.roles,role))notFound();
 const db=await createClient(),c=parseUuid(f.get('class'));
 const path='/dashboard/'+role+'/learning'+(c?'?class='+c+'&':'?')+'notice=';
 // Verify selected class is within current route, even for accounts also holding another role.
 if(c&&role==='tutor'){const r=await db.from('classes').select('id').eq('id',c).eq('instructor_id',a.account.id).maybeSingle();if(r.error||!r.data)notFound();}
 return {db,c,path,role,id:a.account.id};
}
const staff=['super-admin','admin','tutor'];
export async function saveModule(f:FormData){
 const {db,c,path}=await context(f,staff),id=parseUuid(f.get('module')),seq=integer(f,'sequence',1,500),rev=integer(f,'revision',0,2147483646),title=value(f,'title',150),objectives=value(f,'objectives',4000),instructions=value(f,'instructions',8000);
 if(!c||(!id&&f.get('module'))||seq===null||rev===null||!title||objectives===null||instructions===null)redirect(path+'invalid');
 const r=await db.rpc('save_learning_module',{p_class:c,p_id:id,p_expected:rev,p_title:title,p_sequence:seq,p_objectives:objectives,p_instructions:instructions,p_publish:f.get('publish')==='yes',p_archive:f.get('intent')==='archive'});
 redirect(path+(r.error?'failed':'saved'));
}
export async function uploadResource(f:FormData){
 const {db,c,path}=await context(f,staff),moduleId=parseUuid(f.get('module')),title=value(f,'title',150),file=f.get('file');
 if(!c||!moduleId||!title||!(file instanceof File)||file.type!=='application/pdf'||!file.name.toLowerCase().endsWith('.pdf')||file.size<5||file.size>3145728||new TextDecoder().decode(await file.slice(0,5).arrayBuffer())!=='%PDF-')redirect(path+'invalid');
 const m=await db.from('learning_modules').select('id').eq('id',moduleId).eq('class_id',c).is('archived_at',null).maybeSingle();if(!m.data||m.error)notFound();
 const reserve=await db.rpc('reserve_learning_resource',{p_module:moduleId,p_title:title});
 if(reserve.error||!reserve.data)redirect(path+'failed');
 const u=await db.storage.from(bucket).upload(reserve.data+'.pdf',file,{contentType:'application/pdf',upsert:false});
 if(u.error)redirect(path+'upload-failed');
 const done=await db.rpc('finish_learning_resource',{p_id:reserve.data,p_archive:false});
 redirect(path+(done.error||!done.data?'upload-failed':'saved'));
}
export async function archiveResource(f:FormData){
 const {db,c,path}=await context(f,staff),id=parseUuid(f.get('resource')),moduleId=parseUuid(f.get('module'));
 if(!c||!id||!moduleId||f.get('confirm')!=='yes')redirect(path+'invalid');
 const m=await db.from('learning_modules').select('id').eq('id',moduleId).eq('class_id',c).maybeSingle();const r=await db.from('learning_resources').select('id').eq('id',id).eq('module_id',moduleId).maybeSingle();if(!m.data||!r.data)notFound();
 const done=await db.rpc('finish_learning_resource',{p_id:id,p_archive:true});redirect(path+(!done.error&&done.data?'saved':'failed'));
}
export async function downloadResource(f:FormData){
 const {db,c,path,role}=await context(f,[...staff,'student']),id=parseUuid(f.get('resource')),moduleId=parseUuid(f.get('module'));
 if(!c||!id||!moduleId)notFound();
 if(role==='student'){const own=await db.rpc('own_learning_classes');if(own.error||!own.data.some(r=>r.id===c))notFound();}
 const m=await db.from('learning_modules').select('id,published,archived_at').eq('class_id',c).eq('id',moduleId).maybeSingle();
 const r=await db.from('learning_resources').select('object_path,status').eq('module_id',moduleId).eq('id',id).maybeSingle();
 if(m.error||r.error||!m.data||!r.data||!r.data.object_path||r.data.status!=='READY'||(role==='student'&&(!m.data.published||m.data.archived_at)))notFound();
 const signed=await db.storage.from(bucket).createSignedUrl(r.data.object_path,60,{download:true});
 if(signed.error||!signed.data)redirect(path+'failed');
 redirect(signed.data.signedUrl);
}
export async function markModule(f:FormData){
 const {db,c,path}=await context(f,staff),moduleId=parseUuid(f.get('module')),student=parseUuid(f.get('student')),rev=integer(f,'revision',0,2147483646),reason=value(f,'reason',500);
 if(!c||!moduleId||!student||rev===null||reason===null||!['yes','no'].includes(String(f.get('completed'))))redirect(path+'invalid');
 const m=await db.from('learning_modules').select('id').eq('id',moduleId).eq('class_id',c).maybeSingle();if(!m.data)notFound();
 const r=await db.rpc('mark_module_completion',{p_module:moduleId,p_student:student,p_completed:f.get('completed')==='yes',p_expected:rev,p_reason:reason});
 redirect(path+(!r.error&&r.data?'saved':'failed'));
}
export async function addNote(f:FormData){
 const {db,c,path}=await context(f,staff),student=parseUuid(f.get('student')),note=value(f,'note',2000);
 if(!c||!student||!note)redirect(path+'invalid');
 const r=await db.rpc('add_instructor_note',{p_class:c,p_student:student,p_note:note});redirect(path+(!r.error&&r.data?'saved':'failed'));
}
export async function enrolPaid(f:FormData){
 const {db,c,path}=await context(f,['super-admin','admin']),student=parseUuid(f.get('student'));
 if(!c||!student||f.get('confirm')!=='yes')redirect(path+'invalid');
 const result=await db.from('enrolments').insert({class_id:c,student_id:student});
 redirect(path+(result.error?'failed':'saved'));
}
export async function linkGuardian(f:FormData){
 const {db}=await context(f,['super-admin']),path='/dashboard/super-admin/learning?view=guardians&notice=',guardian=emailValue(f.get('guardian')),student=emailValue(f.get('student'));
 if(!guardian||!student||f.get('verified')!=='yes')redirect(path+'invalid');
 const r=await db.rpc('link_guardian_email',{p_guardian_email:guardian,p_student_email:student,p_verified:true});redirect(path+(r.error?'failed':'saved'));
}
export async function revokeGuardian(f:FormData){
 const {db}=await context(f,['super-admin']),path='/dashboard/super-admin/learning?view=guardians&notice=',id=parseUuid(f.get('relationship'));
 if(!id||f.get('confirm')!=='yes')redirect(path+'invalid');
 const r=await db.rpc('revoke_guardian_link',{p_id:id});redirect(path+(!r.error&&r.data?'saved':'failed'));
}
