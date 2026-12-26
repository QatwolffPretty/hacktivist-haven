'use server';
import {notFound,redirect} from 'next/navigation';
import {readAccount} from '@/lib/auth/account';
import {hasRoute} from '@/lib/auth/policy';
import {learningWorkspaceEnabled} from '@/lib/learning/config';
import {createClient} from '@/lib/supabase/server';
import {parseUuid} from '@/lib/admin/policy';
const staff=['super-admin','admin','tutor'];
const field=(f:FormData,k:string,max:number)=>{const x=f.get(k);return typeof x==='string'&&x.length<=max?x.trim():null;};
function number(f:FormData,k:string,min:number,max:number){const v=field(f,k,4);return v!==null&&/^\d+$/.test(v)&&+v>=min&&+v<=max?+v:null;}
function date(f:FormData,key:string){const v=field(f,key,16);if(!v||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v))return null;const d=new Date(v+':00+08:00');return Number.isFinite(d.getTime())?d.toISOString():null;}
async function context(f:FormData,roles:string[]){
 const role=f.get('role');if(!(await learningWorkspaceEnabled())||typeof role!=='string'||!roles.includes(role))notFound();
 const auth=await readAccount();if(auth.status!=='active'||!hasRoute(auth.account.roles,role))notFound();
 const db=await createClient(),event=parseUuid(f.get('event')),base='/dashboard/'+role+'/events';
 return {db,event,base,path:base+'?'+(event?'event='+event+'&':'')+'notice='};
}
export async function saveEvent(f:FormData){
 const {db,event,base,path}=await context(f,staff),c=parseUuid(f.get('class')),title=field(f,'title',150),description=field(f,'description',4000),kind=field(f,'kind',20),participation=field(f,'participation',10),start=date(f,'start'),end=date(f,'end'),close=date(f,'close'),capacity=number(f,'capacity',1,500),teams=number(f,'team_limit',2,5);
 if(!c||!title||!description||!kind||!['WORKSHOP','HACKATHON','CTF'].includes(kind)||!participation||!['SOLO','TEAM'].includes(participation)||!start||!end||!close||capacity===null||(participation==='TEAM'&&teams===null))redirect(path+'invalid');
 const r=await db.rpc('save_event',{p_id:event,p_class:c,p_title:title,p_description:description,p_kind:kind,p_participation:participation,p_start:start,p_end:end,p_close:close,p_capacity:capacity,p_team_limit:participation==='SOLO'?1:teams!});
 redirect(r.error||!r.data?path+'failed':base+'?event='+r.data+'&notice=saved');
}
export async function transitionEvent(f:FormData){
 const {db,event,path}=await context(f,staff),state=field(f,'state',15);if(!event||!state||!['PUBLISHED','CANCELLED'].includes(state))notFound();
 const r=await db.rpc('event_transition',{p_event:event,p_state:state});redirect(path+(r.error||!r.data?'failed':'saved'));
}
export async function createChallenge(f:FormData){
 const {db,event,path}=await context(f,staff),title=field(f,'title',150),description=field(f,'description',8000),category=field(f,'category',20),points=number(f,'points',1,1000),penalty=number(f,'penalty',0,1000),hint=field(f,'hint',2000),flag=field(f,'flag',256);
 if(!event||!title||!description||!category||points===null||penalty===null||penalty>points||hint===null||!flag||flag.length<8||!['FORENSICS','CRYPTOGRAPHY','NETWORKING','WEB_SECURITY','GENERAL'].includes(category))redirect(path+'invalid');
 const r=await db.rpc('create_challenge',{p_event:event,p_title:title,p_description:description,p_category:category,p_points:points,p_penalty:penalty,p_hint:hint,p_flag:flag});redirect(path+(r.error?'failed':'saved'));
}
export async function registerEvent(f:FormData){
 const {db,event,path}=await context(f,['student']),alias=field(f,'alias',40)??'',join=field(f,'join',36)??'',team=join?parseUuid(join):null;
 if(!event||(join&&!team)||(!team&&!alias))redirect(path+'invalid');
 const r=await db.rpc('register_event',{p_event:event,p_alias:alias,p_join:team});redirect(path+(r.error?'failed':'registered'));
}
export async function unlockHint(f:FormData){
 const {db,path}=await context(f,['student']),id=parseUuid(f.get('challenge'));if(!id)notFound();
 const r=await db.rpc('unlock_ctf_hint',{p_challenge:id});redirect(path+(r.error?'failed':'hint'));
}
export async function submitFlag(f:FormData){
 const {db,path}=await context(f,['student']),id=parseUuid(f.get('challenge')),request=parseUuid(f.get('request')),flag=field(f,'flag',256);
 if(!id||!request||!flag)redirect(path+'invalid');
 const r=await db.rpc('submit_ctf_flag',{p_request:request,p_challenge:id,p_flag:flag});
 redirect(path+(r.error?'failed':r.data==='CORRECT'?'correct':r.data==='ALREADY_SOLVED'?'already':'incorrect'));
}
