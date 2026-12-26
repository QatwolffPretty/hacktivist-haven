'use server';
import {notFound,redirect} from 'next/navigation';
import {readAccount} from '@/lib/auth/account';
import {hasRoute} from '@/lib/auth/policy';
import {learningWorkspaceEnabled} from '@/lib/learning/config';
import {createClient} from '@/lib/supabase/server';
import {parseUuid} from '@/lib/admin/policy';
const staff=['super-admin','admin','tutor'];
function value(f:FormData,k:string,max:number){const v=f.get(k);return typeof v==='string'&&v.length<=max?v.trim():null;}
function integer(f:FormData,k:string,min:number,max:number){const v=value(f,k,3);return v!==null&&/^\d+$/.test(v)&&+v>=min&&+v<=max?+v:null;}
async function context(f:FormData,roles:string[]){
 const role=f.get('role'),c=parseUuid(f.get('class'));
 if(!(await learningWorkspaceEnabled())||typeof role!=='string'||!roles.includes(role)||!c)notFound();
 const auth=await readAccount();if(auth.status!=='active'||!hasRoute(auth.account.roles,role))notFound();
 const db=await createClient();return {db,c,path:'/dashboard/'+role+'/assessments?class='+c+'&notice='};
}
export async function createAssessment(f:FormData){
 const {db,c,path}=await context(f,staff),title=value(f,'title',150),instructions=value(f,'instructions',8000),mode=value(f,'mode',10),pass=integer(f,'pass',1,100),max=integer(f,'max',1,10),answer=value(f,'key',500);
 if(!title||!instructions||!mode||!['AUTOMATIC','MANUAL','HYBRID'].includes(mode)||pass===null||max===null||answer===null||(mode!=='MANUAL'&&!answer))redirect(path+'invalid');
 const r=await db.rpc('create_assessment',{p_class:c,p_title:title,p_instructions:instructions,p_mode:mode,p_pass:pass,p_max:max,p_mandatory:f.get('mandatory')==='yes',p_answer:answer});
 redirect(path+(r.error?'failed':'saved'));
}
export async function publishAssessment(f:FormData){
 const {db,path}=await context(f,staff),id=parseUuid(f.get('assessment'));if(!id)notFound();
 const r=await db.rpc('publish_assessment',{p_id:id});redirect(path+(r.error||!r.data?'failed':'saved'));
}
export async function submitAssessment(f:FormData){
 const {db,path}=await context(f,['student']),id=parseUuid(f.get('request')),assessment=parseUuid(f.get('assessment')),answer=value(f,'answer',500)??'',evidence=value(f,'evidence',8000)??'';
 if(!id||!assessment)notFound();
 const r=await db.rpc('submit_assessment',{p_id:id,p_assessment:assessment,p_answer:answer,p_evidence:evidence});redirect(path+(r.error?'failed':'submitted'));
}
export async function reviewAssessment(f:FormData){
 const {db,path}=await context(f,staff),id=parseUuid(f.get('submission')),score=integer(f,'score',0,100),feedback=value(f,'feedback',2000);
 if(!id||score===null||!feedback)redirect(path+'invalid');
 const r=await db.rpc('review_assessment',{p_submission:id,p_score:score,p_feedback:feedback});redirect(path+(r.error||!r.data?'failed':'saved'));
}
export async function saveRule(f:FormData){
 const {db,c,path}=await context(f,['super-admin']),attendance=integer(f,'attendance',1,100),progress=integer(f,'progress',1,100);
 if(attendance===null||progress===null)redirect(path+'invalid');
 const r=await db.rpc('set_certificate_rule',{p_class:c,p_attendance:attendance,p_progress:progress});redirect(path+(r.error||!r.data?'failed':'saved'));
}
export async function issueCertificate(f:FormData){
 const {db,c,path}=await context(f,['super-admin']),student=parseUuid(f.get('student'));if(!student)notFound();
 const r=await db.rpc('issue_certificate',{p_class:c,p_student:student});redirect(path+(r.error?'failed':'issued'));
}
export async function revokeCertificate(f:FormData){
 const {db,path}=await context(f,['super-admin']),id=parseUuid(f.get('certificate')),reason=value(f,'reason',500);if(!id||!reason)redirect(path+'invalid');
 const r=await db.rpc('revoke_certificate',{p_id:id,p_reason:reason});redirect(path+(r.error||!r.data?'failed':'revoked'));
}
