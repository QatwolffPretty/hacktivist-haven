import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {Brand} from '@/components/brand';
import {readAccount} from '@/lib/auth/account';
import {hasRoute} from '@/lib/auth/policy';
import {parseUuid} from '@/lib/admin/policy';
import {learningWorkspaceEnabled} from '@/lib/learning/config';
import {createClient} from '@/lib/supabase/server';
import {runtimeAvailability} from '@/lib/labs/runtime';
import type {Tables} from '@/lib/supabase/database.types';
import {saveLab,startLab,submitLab,reviewLab} from './actions';
export const dynamic='force-dynamic';
export const metadata={title:'Cyber Lab',robots:{index:false,follow:false}};
const messages:Record<string,string>={saved:'Lab saved.',started:'Attempt ready. Complete the exercise and submit evidence.',submitted:'Evidence submitted for tutor review.',abandoned:'Attempt abandoned.',reviewed:'Review recorded.',invalid:'Check required fields.',failed:'Action denied or unavailable. Check permissions, deadline, attempt limit and current state.'};
function date(v:string){return new Date(v).toLocaleString('en-MY',{timeZone:'Asia/Kuala_Lumpur'});}
function Hidden({role,c,lab,attempt}:{role:string;c:string;lab?:string;attempt?:string}){return <><input type="hidden" name="role" value={role}/><input type="hidden" name="class" value={c}/>{lab&&<input type="hidden" name="lab" value={lab}/>} {attempt&&<input type="hidden" name="attempt" value={attempt}/>}</>;}
function LabForm({role,c,l}:{role:string;c:string;l?:Tables<'lab_assignments'>}){
 const due=l?.due_at?new Date(new Date(l.due_at).getTime()+8*3600000).toISOString().slice(0,16):'';
 return <form action={saveLab} className="learning-form"><Hidden role={role} c={c} lab={l?.id}/><input type="hidden" name="revision" value={l?.revision??0}/>
 <label>Lab title<input required name="title" maxLength={150} defaultValue={l?.title??''}/></label><label>Lab type<select name="kind" defaultValue={l?.kind??'GUIDED'}><option value="GUIDED">Guided lab</option><option value="CHALLENGE">Challenge lab</option></select></label>
 <label>Exercise instructions and permitted synthetic scope<textarea required name="instructions" rows={6} maxLength={8000} defaultValue={l?.instructions??''}/></label>
 <label>Maximum attempts<input type="number" name="max" min={1} max={10} required defaultValue={l?.max_attempts??3}/></label><label>Deadline (Malaysia time, optional)<input name="due" type="datetime-local" defaultValue={due}/></label>
 <label className="hh-check"><input type="checkbox" name="publish" value="yes" defaultChecked={l?.published??false}/> Publish for eligible learners</label><button className="btn primary" type="submit">{l?'SAVE LAB':'CREATE LAB'}</button>
 {l&&<details><summary>Archive lab</summary><p>New attempts and submissions close; existing history remains.</p><button name="intent" value="archive" type="submit" className="btn secondary">ARCHIVE LAB</button></details>}</form>;
}
export default async function Labs({params,searchParams}:{params:Promise<{role:string}>;searchParams:Promise<{class?:string;notice?:string;page?:string}>}){
 const {role}=await params;if(!(await learningWorkspaceEnabled())||!['super-admin','admin','tutor','student'].includes(role))notFound();
 const auth=await readAccount();if(auth.status==='signed-out')redirect('/login');if(auth.status!=='active'||!hasRoute(auth.account.roles,role))notFound();
 const q=await searchParams,db=await createClient(),student=role==='student',base='/dashboard/'+role+'/labs',notice=typeof q.notice==='string'&&Object.hasOwn(messages,q.notice)?messages[q.notice]:null;
 const shell=(child:React.ReactNode)=><div className="portal hh-learning"><header className="portal-top"><Brand/><span className="portal-label">CYBER LAB / WORKSPACE</span><Link className="btn secondary" href={'/dashboard/'+role}>BACK TO DASHBOARD</Link></header><main className="portal-main learning-main grid-bg"><h1>Cyber Lab.</h1><p className="lead">Guided and challenge exercises · authorized synthetic environments only.</p><section className="portal-card"><h2>Interactive runtime unavailable</h2><p>{runtimeAvailability().reason} These are persisted text exercises, not live machines. Never target third-party systems or submit passwords, tokens or real personal data.</p></section>{notice&&<p className="portal-card" role="status">{notice}</p>}{child}</main></div>;
 const gate=await db.rpc('lab_workspace_open');if(gate.error||!gate.data)return shell(<p role="alert">Cyber Lab access is currently disabled.</p>);
 let cq=db.from('classes').select('id,title').order('title').limit(101);if(role==='tutor')cq=cq.eq('instructor_id',auth.account.id);
 const classes=student?await db.rpc('own_learning_classes'):await cq,list=(classes.data??[]).slice(0,100);
 const history=student?await db.from('lab_attempts').select('*').eq('student_id',auth.account.id).order('created_at',{ascending:false}).limit(101):{data:[],error:null};
 const cid=q.class===undefined?list[0]?.id:parseUuid(q.class);
 if(classes.error||history.error)return shell(<p role="alert">Lab records unavailable. Retry later.</p>);
 if(q.class!==undefined&&(!cid||!list.some(c=>c.id===cid)))notFound();
 const historyResults=student&&history.data?.length?await db.from('lab_results').select('*').in('attempt_id',history.data.map(a=>a.id)):{data:[],error:null};
 const historyPanel=student&&<section className="portal-card"><h2>My attempt history</h2>{historyResults.error?<p role="alert">Results unavailable.</p>:!history.data?.length?<p>No attempts recorded.</p>:history.data.slice(0,100).map(a=>{const r=historyResults.data?.find(x=>x.attempt_id===a.id);return <article className="hh-learning-item" key={a.id}><p>Attempt {a.attempt_no} · {a.status} · {date(a.created_at)}</p>{r&&<p>{r.outcome} — {r.feedback}</p>}</article>;})}{(history.data?.length??0)>100&&<p>Newest 100 attempts shown.</p>}</section>;
 if(!cid)return shell(<><section className="portal-card"><h2>No eligible classes.</h2><p>Labs are available after class assignment or verified access.</p></section>{historyPanel}</>);
 let lq=db.from('lab_assignments').select('*').eq('class_id',cid).order('updated_at',{ascending:false}).limit(101);
 if(student)lq=lq.eq('published',true).is('archived_at',null);
 const labs=await lq;const items=(labs.data??[]).slice(0,100);
 const page=typeof q.page==='string'&&/^\d{1,4}$/.test(q.page)?Math.max(1,+q.page):1;
 let aq=db.from('lab_attempts').select('*').eq('class_id',cid).order('created_at',{ascending:false}).order('id').range((page-1)*50,page*50);
 if(student)aq=aq.eq('student_id',auth.account.id);
 const attempts=await aq,rows=(attempts.data??[]).slice(0,50);
 const results=rows.length?await db.from('lab_results').select('*').in('attempt_id',rows.map(a=>a.id)):{data:[],error:null};
 const learners=!student&&rows.length?await db.from('profiles').select('id,display_name').in('id',[...new Set(rows.map(a=>a.student_id))]):{data:[],error:null};
 if(labs.error||attempts.error||results.error||learners.error)return shell(<p role="alert">Lab data unavailable.</p>);
 return shell(<><section className="portal-card"><form method="get" action={base} className="learning-form"><label>Class<select name="class" defaultValue={cid}>{list.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label><button className="btn secondary" type="submit">VIEW CLASS</button></form>{(classes.data??[]).length>100&&<p>First 100 classes shown.</p>}</section>
 {!student&&<section className="portal-card"><h2>Create lab assignment</h2><LabForm role={role} c={cid}/></section>}
 <section className="portal-section"><h2>Lab catalogue</h2>{!items.length&&<p>No lab assignments yet.</p>}{items.map(l=><article className="portal-card wide" key={l.id}><p className="eyebrow">{l.kind} / {l.archived_at?'ARCHIVED':l.published?'PUBLISHED':'DRAFT'}</p><h2>{l.title}</h2><p className="hh-prewrap">{l.instructions}</p><p>{l.max_attempts} attempts · {l.due_at?'Due '+date(l.due_at):'No deadline'}</p>{!student&&!l.archived_at&&<details><summary>Edit or archive lab</summary><LabForm role={role} c={cid} l={l}/></details>}
 {student&&<form action={startLab}><Hidden role={role} c={cid} lab={l.id}/><button className="btn primary" type="submit">START / RESUME ATTEMPT</button></form>}</article>)}{(labs.data?.length??0)>100&&<p>Newest 100 labs shown.</p>}</section>
 <section className="portal-section"><h2>{student?'My class attempts':'Learner submissions & review'}</h2>{!rows.length&&<p>No attempts yet.</p>}{rows.map(a=>{const r=results.data?.find(x=>x.attempt_id===a.id),l=items.find(x=>x.id===a.lab_id);return <article className="portal-card wide" key={a.id}><h3>{l?.title??'Historical lab'} · Attempt {a.attempt_no}</h3><p>{a.status} · {date(a.created_at)}{!student?' · '+(learners.data?.find(x=>x.id===a.student_id)?.display_name||a.student_id):''}</p>{a.evidence&&<p className="hh-prewrap">{a.evidence}</p>}{r&&<p>{r.outcome} — {r.feedback}</p>}
 {student&&a.status==='OPEN'&&<form action={submitLab} className="learning-form"><Hidden role={role} c={cid} attempt={a.id}/><label>Exercise evidence (text only)<textarea name="evidence" maxLength={8000} rows={5}/></label><button className="btn primary" type="submit">SUBMIT EVIDENCE</button><button className="btn secondary" type="submit" name="intent" value="abandon">ABANDON ATTEMPT</button></form>}
 {!student&&a.status==='SUBMITTED'&&!r&&a.student_id!==auth.account.id&&<form action={reviewLab} className="learning-form"><Hidden role={role} c={cid} attempt={a.id}/><label>Outcome<select name="outcome"><option value="COMPLETED">Completed</option><option value="NEEDS_REVISION">Needs revision</option></select></label><label>Tutor feedback<textarea required maxLength={2000} name="feedback" rows={3}/></label><button className="btn primary" type="submit">RECORD REVIEW</button></form>}</article>;})}<nav className="actions">{page>1&&<Link className="btn secondary" href={base+'?class='+cid+'&page='+(page-1)}>PREVIOUS</Link>}{(attempts.data?.length??0)>50&&<Link className="btn secondary" href={base+'?class='+cid+'&page='+(page+1)}>NEXT</Link>}</nav></section>{historyPanel}</>);
}
