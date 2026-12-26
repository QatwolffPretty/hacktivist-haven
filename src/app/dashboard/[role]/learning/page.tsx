import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {Brand} from '@/components/brand';
import {readAccount} from '@/lib/auth/account';
import {hasRoute} from '@/lib/auth/policy';
import {parseUuid} from '@/lib/admin/policy';
import {learningWorkspaceEnabled} from '@/lib/learning/config';
import {createClient} from '@/lib/supabase/server';
import type {Tables} from '@/lib/supabase/database.types';
import {saveModule,uploadResource,archiveResource,downloadResource,markModule,addNote,enrolPaid,linkGuardian,revokeGuardian} from './actions';
export const dynamic='force-dynamic';
export const metadata={title:'Learning workspace',robots:{index:false,follow:false}};
const messages:Record<string,string>={saved:'Changes saved.',invalid:'Check the required fields, file format or size.',failed:'Change could not be saved. Check eligibility, capacity, permissions or revision.', 'upload-failed':'Upload incomplete. Archive the pending resource before retrying.'};
function Hidden({role,c,module}:{role:string;c?:string;module?:string}){return <><input type="hidden" name="role" value={role}/>{c&&<input type="hidden" name="class" value={c}/>} {module&&<input type="hidden" name="module" value={module}/>}</>;}
function ModuleForm({role,c,m}:{role:string;c:string;m?:Tables<'learning_modules'>}){
 return <form action={saveModule} className="learning-form">
 <Hidden role={role} c={c} module={m?.id}/><input type="hidden" name="revision" value={m?.revision??0}/>
 <label>Module title<input name="title" defaultValue={m?.title??''} required maxLength={150}/></label>
 <label>Module order<input type="number" name="sequence" min={1} max={500} required defaultValue={m?.sequence_no??''}/></label>
 <label>Learning objectives<textarea name="objectives" defaultValue={m?.objectives??''} rows={3} maxLength={4000}/></label>
 <label>Lesson notes and practice instructions<textarea name="instructions" defaultValue={m?.instructions??''} rows={5} maxLength={8000}/></label>
 <label className="hh-check"><input type="checkbox" name="publish" value="yes" defaultChecked={m?.published??false}/> Publish to eligible learners</label>
 <button className="btn primary" type="submit">{m?'SAVE MODULE':'CREATE MODULE'}</button>
 {m&&<details><summary>Archive module</summary><p>Archive removes the module from learner access; history remains.</p><button className="btn secondary" type="submit" name="intent" value="archive">ARCHIVE MODULE</button></details>}
 </form>;
}
export default async function Learning({params,searchParams}:{params:Promise<{role:string}>;searchParams:Promise<{class?:string;student?:string;notice?:string;view?:string;page?:string}>}){
 const {role}=await params;if(!(await learningWorkspaceEnabled())||!['super-admin','admin','tutor','student','guardian'].includes(role))notFound();
 const auth=await readAccount();if(auth.status==='signed-out')redirect('/login');if(auth.status!=='active'||!hasRoute(auth.account.roles,role))notFound();
 const query=await searchParams,db=await createClient(),student=role==='student',superAdmin=role==='super-admin',staff=!student&&role!=='guardian',admin=superAdmin||role==='admin';
 const base='/dashboard/'+role+'/learning',notice=typeof query.notice==='string'&&Object.hasOwn(messages,query.notice)?messages[query.notice]:null;
 const shell=(child:React.ReactNode)=><div className="portal hh-learning"><header className="portal-top"><Brand/><span className="portal-label">LEARNING / WORKSPACE</span><Link className="btn secondary" href={'/dashboard/'+role}>BACK TO DASHBOARD</Link></header><main className="portal-main learning-main grid-bg"><h1>{role==='guardian'?'Linked learners.':'Syllabus & resources.'}</h1><p className="lead">Private learning workspace · QA only · use synthetic accounts and files.</p>{notice&&<p className="portal-card" role="status">{notice}</p>}{superAdmin&&<nav className="actions"><Link className="btn secondary" href={base}>SYLLABUS</Link><Link className="btn secondary" href={base+'?view=guardians'}>GUARDIAN LINKS</Link></nav>}{child}</main></div>;
 if(role==='guardian'){
 const r=await db.rpc('guardian_summary');
 return shell(r.error?<section className="portal-card" role="alert">Linked learner records unavailable.</section>:!r.data?.length?<section className="portal-card"><h2>No linked learners.</h2><p>Contact HH to verify your guardian relationship.</p></section>:<div className="learning-forms">{r.data.slice(0,100).map((g,i)=><section className="portal-card" key={g.student_id+(g.class_id??i)}><h2>{g.display_name||'Linked learner'}</h2><p>{g.class_title||'No confirmed class yet'}</p><p>Attendance: {g.present_count} present/late · {g.marked_count} marked sessions</p><p>Progress: {g.progress_percent===null?'Not recorded':g.progress_percent+'%'}</p><p>Completed modules: {g.completed_modules}</p></section>)}</div>);
 }
 if(superAdmin&&query.view==='guardians'){
 const links=await db.from('guardian_relationships').select('*').order('verified_at',{ascending:false}).limit(101);
 const ids=[...new Set((links.data??[]).flatMap(l=>[l.guardian_id,l.student_id]))];
 const names=ids.length?await db.from('profiles').select('id,display_name').in('id',ids):{data:[],error:null};
 const name=(id:string)=>names.data?.find(n=>n.id===id)?.display_name||id;
 return shell(<><section className="portal-card"><h2>Verify guardian relationship</h2><p>Both accounts must already be email-verified. Only link a verified guardian to the approved learner after independently verifying identity, authority and consent. Do not enter real child data in QA.</p><form action={linkGuardian} className="learning-form"><Hidden role={role}/><label>Guardian account email<input required type="email" name="guardian" maxLength={254}/></label><label>Approved learner account email<input required name="student" type="email" maxLength={254}/></label><label className="hh-check"><input type="checkbox" name="verified" value="yes" required/> I verified guardian authority and consent outside this system.</label><button className="btn primary" type="submit">LINK VERIFIED GUARDIAN</button></form></section>
 <section className="portal-card wide"><h2>Relationship history</h2>{links.error||names.error?<p role="alert">Relationships unavailable.</p>:!links.data?.length?<p>No verified links.</p>:links.data.slice(0,100).map(l=><article className="hh-learning-item" key={l.id}><p>{name(l.guardian_id)} → {name(l.student_id)} · {l.revoked_at?'REVOKED':'ACTIVE'}</p>{!l.revoked_at&&<form action={revokeGuardian} className="learning-form"><Hidden role={role}/><input type="hidden" name="relationship" value={l.id}/><label className="hh-check"><input type="checkbox" name="confirm" value="yes" required/> Revoke this relationship and access</label><button className="btn secondary" type="submit">REVOKE LINK</button></form>}</article>)}{(links.data?.length??0)>100&&<p>Showing newest 100 links.</p>}</section></>);
 }
 let classQuery=db.from('classes').select('id,title,programme_slug,capacity').order('title').limit(101);
 if(role==='tutor')classQuery=classQuery.eq('instructor_id',auth.account.id);
 const classes=student?await db.rpc('own_learning_classes'):await classQuery;
 const list=(classes.data??[]).slice(0,100),classId=query.class===undefined?list[0]?.id:parseUuid(query.class);
 if(classes.error)return shell(<section className="portal-card" role="alert">Class records unavailable.</section>);
 if(query.class!==undefined&&(!classId||!list.some(c=>c.id===classId)))notFound();
 if(!classId)return shell(<section className="portal-card"><h2>No eligible classes.</h2><p>{student?'Your eligible classes will appear after enrolment or payment verification.':'Assign or create classes first.'}</p></section>);
 const current=list.find(x=>x.id===classId)!;
 let mq=db.from('learning_modules').select('*').eq('class_id',classId).order('sequence_no').limit(101);
 if(student)mq=mq.eq('published',true).is('archived_at',null);
 const modules=await mq,items=(modules.data??[]).slice(0,100),ids=items.map(m=>m.id);
 let rq=db.from('learning_resources').select('*').in('module_id',ids).order('created_at').limit(501);
 if(student)rq=rq.eq('status','READY');
 const resources=ids.length?await rq:{data:[],error:null};
 const roster=staff?await db.rpc('learning_roster',{p_class:classId}):{data:[],error:null};
 const rosterList=(roster.data??[]).slice(0,100);
 const learner=student?auth.account.id:query.student===undefined?rosterList[0]?.student_id:parseUuid(query.student);
 if(staff&&query.student!==undefined&&!rosterList.some(r=>r.student_id===learner))notFound();
 const completions=learner?await db.from('module_completions').select('*').eq('class_id',classId).eq('student_id',learner).limit(501):{data:[],error:null};
 const notes=staff&&learner?await db.from('instructor_notes').select('*').eq('class_id',classId).eq('student_id',learner).order('created_at',{ascending:false}).limit(50):{data:[],error:null};
 const placements=admin&&'programme_slug' in current&&current.programme_slug==='special-breaking-barriers-2027'?await db.from('breaking_barriers_placements').select('student_id').eq('class_id',classId).limit(101):{data:[],error:null};
 const remaining=(placements.data??[]).filter(p=>!rosterList.some(r=>r.student_id===p.student_id));
 const names=remaining.length?await db.from('profiles').select('id,display_name').in('id',remaining.map(p=>p.student_id)):{data:[],error:null};
 const audit=staff?await db.from('learning_workspace_audit').select('id,event,revision,created_at,reason').eq('class_id',classId).order('created_at',{ascending:false}).limit(20):{data:[],error:null};
 const failed=modules.error||resources.error||roster.error||completions.error||notes.error||placements.error||names.error||audit.error;
 const active=items.filter(m=>m.published&&!m.archived_at),completed=active.filter(m=>completions.data?.some(c=>c.module_id===m.id&&c.completed)).length;
 return shell(<><section className="portal-card"><form method="get" action={base} className="learning-form"><label>Class<select name="class" defaultValue={classId}>{list.map(c=><option value={c.id} key={c.id}>{c.title}</option>)}</select></label><button className="btn secondary" type="submit">VIEW CLASS</button></form>{(classes.data??[]).length>100&&<p>First 100 classes shown.</p>}</section>
 {failed?<section className="portal-card wide" role="alert"><h2>Learning data unavailable.</h2><p>Retry before making changes.</p></section>:<>
 <section className="metric-grid"><div className="metric"><span>Published modules</span><strong>{active.length}</strong></div><div className="metric"><span>{student?'My completed modules':'Selected learner completed'}</span><strong>{completed}/{active.length}</strong></div>{staff&&<div className="metric"><span>Active enrolments shown</span><strong>{rosterList.length}</strong></div>}<div className="metric"><span>Available PDFs shown</span><strong>{(resources.data??[]).filter(r=>r.status==='READY').length}</strong></div></section>
 {staff&&<div className="learning-forms"><section className="portal-card"><h2>Create syllabus module</h2><ModuleForm role={role} c={classId}/></section><section className="portal-card"><h2>Class operations</h2><Link className="work-link" href={'/dashboard/'+role+'/classes'}>Class schedule <span>→</span></Link><Link className="work-link" href={'/dashboard/'+role+'/tracking?class='+classId}>Attendance and progress <span>→</span></Link><form method="get" action={base} className="learning-form"><input type="hidden" name="class" value={classId}/><label>Enrolled learner<select name="student" defaultValue={learner??''}><option value="">Select learner</option>{rosterList.map(r=><option value={r.student_id} key={r.student_id}>{r.display_name||r.student_id}</option>)}</select></label><button type="submit" className="btn secondary" disabled={!rosterList.length}>LOAD LEARNER</button></form>{!rosterList.length&&<p>No confirmed enrolments.</p>}
 {remaining.length>0&&<form className="learning-form" action={enrolPaid}><Hidden role={role} c={classId}/><h3>Confirm paid enrolment</h3><label>Placed learner<select required name="student"><option value="">Select learner</option>{remaining.map(p=><option key={p.student_id} value={p.student_id}>{names.data?.find(n=>n.id===p.student_id)?.display_name||p.student_id}</option>)}</select></label><label className="hh-check"><input type="checkbox" name="confirm" value="yes" required/> Confirm paid placement (database checks payment and capacity)</label><button className="btn primary" type="submit">CONFIRM ENROLMENT</button></form>}
 {learner&&<form className="learning-form" action={addNote}><Hidden role={role} c={classId}/><input type="hidden" name="student" value={learner}/><label>Private instructor note<textarea required name="note" maxLength={2000} rows={3}/></label><p>Visible only to the author while assigned and administrators. Do not include sensitive personal information.</p><button type="submit" className="btn secondary">ADD PRIVATE NOTE</button></form>}{notes.data?.map(n=><article className="hh-learning-item" key={n.id}><p>{n.note}</p><p>{new Date(n.created_at).toLocaleString('en-MY',{timeZone:'Asia/Kuala_Lumpur'})}</p></article>)}</section></div>}
 <section className="portal-section"><h2>{current.title} — syllabus</h2>{items.length===0&&<section className="portal-card"><p>No {student?'published ':''}modules yet.</p></section>}
 {items.map(m=>{const status=completions.data?.find(c=>c.module_id===m.id);return <article className="portal-card wide" key={m.id}><p className="eyebrow">MODULE {m.sequence_no} / {m.archived_at?'ARCHIVED':m.published?'PUBLISHED':'DRAFT'}{student||learner?' / '+(status?.completed?'COMPLETED':'NOT COMPLETED'):''}</p><h2>{m.title}</h2>{m.objectives&&<><h3>Learning objectives</h3><p className="hh-prewrap">{m.objectives}</p></>}{m.instructions&&<><h3>Lesson notes &amp; practice</h3><p className="hh-prewrap">{m.instructions}</p></>}
 {staff&&!m.archived_at&&<details className="hh-learning-item"><summary>Edit module</summary><ModuleForm role={role} c={classId} m={m}/></details>}
 <h3>Resources</h3>{(resources.data??[]).filter(r=>r.module_id===m.id).map(r=><div className="hh-learning-item" key={r.id}><p>{r.title} · {r.status}</p>{r.status==='READY'&&<form action={downloadResource}><Hidden role={role} c={classId} module={m.id}/><input type="hidden" name="resource" value={r.id}/><button className="btn secondary" type="submit">DOWNLOAD PDF</button></form>}{staff&&r.status!=='ARCHIVED'&&<details><summary>Archive resource</summary><form action={archiveResource} className="learning-form"><Hidden role={role} c={classId} module={m.id}/><input type="hidden" name="resource" value={r.id}/><label className="hh-check"><input type="checkbox" name="confirm" value="yes" required/> Remove learner access</label><button className="btn secondary" type="submit">ARCHIVE PDF</button></form></details>}</div>)}
 {!(resources.data??[]).some(r=>r.module_id===m.id)&&<p>No resources uploaded yet.</p>}
 {staff&&!m.archived_at&&<details className="hh-learning-item"><summary>Upload resource</summary><form action={uploadResource} className="learning-form"><Hidden role={role} c={classId} module={m.id}/><label>Resource title<input required name="title" maxLength={150}/></label><label>PDF file (up to 3 MiB)<input required name="file" type="file" accept=".pdf,application/pdf"/></label><button type="submit" className="btn primary">UPLOAD PDF</button></form></details>}
 {staff&&learner&&m.published&&!m.archived_at&&<details className="hh-learning-item"><summary>Mark learner completion</summary><form action={markModule} className="learning-form"><Hidden role={role} c={classId} module={m.id}/><input type="hidden" name="student" value={learner}/><input type="hidden" name="revision" value={status?.revision??0}/><label>Completion<select name="completed" defaultValue={status?.completed?'yes':'no'}><option value="yes">Completed</option><option value="no">Not completed</option></select></label><label>Correction reason<textarea name="reason" maxLength={500} rows={2}/></label><button className="btn secondary" type="submit">SAVE COMPLETION</button></form></details>}</article>;})}{(modules.data?.length??0)>100&&<p>First 100 modules shown.</p>}{(resources.data?.length??0)>500&&<p>Resource list truncated.</p>}</section>
 {staff&&<section className="portal-card wide"><h2>Recent learning changes</h2>{!audit.data?.length?<p>No changes recorded.</p>:audit.data.map(a=><p key={a.id}>{a.event} · {new Date(a.created_at).toLocaleString('en-MY',{timeZone:'Asia/Kuala_Lumpur'})}{a.reason?' · '+a.reason:''}</p>)}</section>}
 </>}</>);
}
