import {randomUUID} from 'node:crypto';
import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {Brand} from '@/components/brand';
import {readAccount} from '@/lib/auth/account';
import {hasRoute} from '@/lib/auth/policy';
import {parseUuid} from '@/lib/admin/policy';
import {learningWorkspaceEnabled} from '@/lib/learning/config';
import {createClient} from '@/lib/supabase/server';
import type {Tables} from '@/lib/supabase/database.types';
import {saveEvent,transitionEvent,createChallenge,registerEvent,unlockHint,submitFlag} from './actions';
export const dynamic='force-dynamic';
export const metadata={title:'Events & CTF',robots:{index:false,follow:false}};
const messages:Record<string,string>={saved:'Changes saved.',registered:'Registration confirmed.',hint:'Hint unlocked. Penalty applies once per challenge.',correct:'Correct flag. Score recorded.',incorrect:'Incorrect flag. Check your answer.',already:'Your entry has already solved this challenge.',invalid:'Check the required fields.',failed:'Action denied or unavailable. Check time, capacity, attempt limit and permissions.'};
const myt=(v:string)=>new Date(v).toLocaleString('en-MY',{timeZone:'Asia/Kuala_Lumpur'});
const local=(v?:string)=>v?new Date(new Date(v).getTime()+28800000).toISOString().slice(0,16):'';
function Hidden({role,event}:{role:string;event?:string}){return <><input type="hidden" name="role" value={role}/>{event&&<input type="hidden" name="event" value={event}/>}</>;}
function EventForm({role,classes,event}:{role:string;classes:{id:string;title:string}[];event?:Tables<'events'>}){
 return <form action={saveEvent} className="learning-form"><Hidden role={role} event={event?.id}/>{event?<input type="hidden" name="class" value={event.class_id}/>:<label>Class<select name="class" required>{classes.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>}
 <label>Event title<input name="title" required maxLength={150} defaultValue={event?.title}/></label><label>Description<textarea name="description" required maxLength={4000} rows={4} defaultValue={event?.description}/></label>
 <label>Event type<select name="kind" defaultValue={event?.kind??'CTF'}><option>CTF</option><option>HACKATHON</option><option>WORKSHOP</option></select></label><label>Participation<select name="participation" defaultValue={event?.participation??'SOLO'}><option>SOLO</option><option>TEAM</option></select></label>
 <label>Starts (Malaysia time)<input type="datetime-local" required name="start" defaultValue={local(event?.starts_at)}/></label><label>Ends (Malaysia time)<input type="datetime-local" required name="end" defaultValue={local(event?.ends_at)}/></label><label>Registration closes (Malaysia time)<input type="datetime-local" required name="close" defaultValue={local(event?.registration_closes_at)}/></label>
 <label>Maximum participants<input name="capacity" type="number" min={1} max={500} required defaultValue={event?.capacity??30}/></label><label>Maximum members per team (team mode only)<input name="team_limit" type="number" min={2} max={5} defaultValue={Math.max(event?.team_limit??3,2)} required/></label><button className="btn primary">{event?'SAVE DRAFT':'CREATE EVENT'}</button></form>;
}
export default async function Events({params,searchParams}:{params:Promise<{role:string}>;searchParams:Promise<{event?:string;notice?:string}>}){
 const {role}=await params;if(!(await learningWorkspaceEnabled())||!['super-admin','admin','tutor','student'].includes(role))notFound();
 const auth=await readAccount();if(auth.status==='signed-out')redirect('/login');if(auth.status!=='active'||!hasRoute(auth.account.roles,role))notFound();
 const db=await createClient(),q=await searchParams,student=role==='student',base='/dashboard/'+role+'/events';
 const shell=(child:React.ReactNode)=><div className="portal hh-learning"><header className="portal-top"><Brand/><span className="portal-label">COMMUNITY / EVENTS</span><Link className="btn secondary" href={'/dashboard/'+role}>BACK TO DASHBOARD</Link></header><main className="portal-main learning-main grid-bg"><h1>Events & CTF.</h1><p className="lead">Class-scoped events · Malaysia time · synthetic targets and artifacts only.</p>{q.notice&&Object.hasOwn(messages,q.notice)&&<p className="portal-card" role="status">{messages[q.notice]}</p>}{child}</main></div>;
 const gate=await db.rpc('events_open');if(gate.error||!gate.data)return shell(<p role="alert">Events workspace is disabled.</p>);
 let cq=db.from('classes').select('id,title').order('title').limit(101);if(role==='tutor')cq=cq.eq('instructor_id',auth.account.id);
 const classes=student?await db.rpc('own_learning_classes'):await cq;
 const list=classes.data??[];if(classes.error)return shell(<p role="alert">Classes unavailable.</p>);
 const events=list.length?await db.from('events').select('*').in('class_id',list.map(x=>x.id)).order('starts_at').limit(101):{data:[],error:null};
 if(events.error)return shell(<p role="alert">Events unavailable.</p>);
 const visible=(events.data??[]).filter(e=>!student||e.status==='PUBLISHED'),eid=q.event?parseUuid(q.event):undefined,e=eid?visible.find(v=>v.id===eid):undefined;
 if(q.event&&!e)notFound();
 if(!e)return shell(<>{!student&&list.length>0&&<section className="portal-card"><h2>Create free event</h2><EventForm role={role} classes={list}/></section>}<section className="portal-section"><h2>Event schedule</h2>{!visible.length&&<p>No events scheduled for your classes.</p>}{visible.map(v=><article key={v.id} className="portal-card"><p className="eyebrow">{v.kind} / {v.participation} / {v.status}</p><h3>{v.title}</h3><p>{myt(v.starts_at)} — {myt(v.ends_at)}</p><p>{v.description}</p><Link className="btn secondary" href={base+'?event='+v.id}>VIEW EVENT</Link></article>)}</section></>);
 const registrations=student?await db.from('event_registrations').select('*').eq('event_id',e.id).eq('student_id',auth.account.id):await db.from('event_registrations').select('*').eq('event_id',e.id).limit(500);
 const reg=student?registrations.data?.[0]:undefined,entry=reg?await db.from('ctf_entries').select('id,alias').eq('id',reg.entry_id).maybeSingle():null;
 const board=!student||reg?await db.rpc('ctf_scoreboard',{p_event:e.id}):null;
 const challenges=(!student||reg)?await db.from('challenges').select('*').eq('event_id',e.id).order('created_at').limit(101):{data:[],error:null};
 const progress=student&&reg?await db.rpc('my_ctf_progress',{p_event:e.id}):null;
 // eslint-disable-next-line react-hooks/purity -- force-dynamic Server Component: request-time UI snapshot; database enforces deadlines.
 const now=Date.now();
 const running=e.status==='PUBLISHED'&&Date.parse(e.starts_at)<=now&&Date.parse(e.ends_at)>now;
 if(registrations.error||entry?.error||board?.error||challenges.error||progress?.error)return shell(<p role="alert">Event records unavailable.</p>);
 return shell(<><Link className="btn secondary" href={base}>ALL EVENTS</Link><section className="portal-card"><p className="eyebrow">{e.kind} / {e.participation} / {e.status}</p><h2>{e.title}</h2><p className="hh-prewrap">{e.description}</p><p>Starts {myt(e.starts_at)} · Ends {myt(e.ends_at)}</p><p>Registration closes {myt(e.registration_closes_at)} · Capacity {e.capacity} participants</p>
 {!student&&<p>Registered {registrations.data?.length??0}/{e.capacity}</p>}
 {student&&!reg&&Date.parse(e.registration_closes_at)>now&&<form action={registerEvent} className="learning-form"><Hidden role={role} event={e.id}/><label>{e.participation==='SOLO'?'Competition alias':'New team alias'}<input name="alias" maxLength={40}/></label>{e.participation==='TEAM'&&<label>Or join team using invite code<input name="join" maxLength={36}/></label>}<button className="btn primary">REGISTER</button></form>}
 {student&&reg&&<><h3>Registered · {entry?.data?.alias}</h3>{e.participation==='TEAM'&&<p>Team invite code (share only with intended teammates): <code style={{overflowWrap:'anywhere'}}>{reg.entry_id}</code></p>}</>}
 {!student&&e.status==='DRAFT'&&<details><summary>Edit event draft</summary><EventForm role={role} classes={list} event={e}/></details>}
 {!student&&e.status!=='CANCELLED'&&<form action={transitionEvent} className="actions"><Hidden role={role} event={e.id}/>{e.status==='DRAFT'&&<button name="state" value="PUBLISHED" className="btn primary">PUBLISH EVENT</button>}<button name="state" value="CANCELLED" className="btn secondary">CANCEL EVENT</button></form>}</section>
 {!student&&e.status==='DRAFT'&&e.kind!=='WORKSHOP'&&<section className="portal-card"><h2>Create challenge</h2><form action={createChallenge} className="learning-form"><Hidden role={role} event={e.id}/><label>Challenge title<input name="title" required maxLength={150}/></label><label>Instructions and permitted scope<textarea name="description" required maxLength={8000} rows={4}/></label><label>Category<select name="category"><option>FORENSICS</option><option>CRYPTOGRAPHY</option><option>NETWORKING</option><option>WEB_SECURITY</option><option>GENERAL</option></select></label><label>Points<input type="number" name="points" required min={1} max={1000} defaultValue={100}/></label><label>Hint (optional)<textarea name="hint" maxLength={2000}/></label><label>Hint penalty<input type="number" name="penalty" min={0} max={1000} required defaultValue={0}/></label><label>Private flag (8–256 characters)<input type="password" autoComplete="off" name="flag" minLength={8} maxLength={256} required/></label><button className="btn primary">CREATE CHALLENGE</button></form><p>Flags are checked server-side. Published challenge settings are immutable.</p></section>}
 <section className="portal-section"><h2>Challenges</h2>{!challenges.data?.length&&<p>{student?'Challenges appear for registered learners when the event starts.':'No challenges yet.'}</p>}{challenges.data?.map(c=>{const p=progress?.data?.find(x=>x.challenge_id===c.id);return <article className="portal-card" key={c.id}><p className="eyebrow">{c.category} / {c.points} POINTS {p?.solved?' / SOLVED':''}</p><h3>{c.title}</h3><p className="hh-prewrap">{c.description}</p>{p?.solved&&<p>Earned {p.points_awarded} points</p>}{p?.hint_unlocked&&<p className="hh-prewrap">Hint: {p.hint_text}</p>}{student&&reg&&running&&!p?.solved&&<><form action={submitFlag} className="learning-form"><Hidden role={role} event={e.id}/><input type="hidden" name="challenge" value={c.id}/><input type="hidden" name="request" value={randomUUID()}/><label>Flag<input name="flag" maxLength={256} required autoComplete="off"/></label><button className="btn primary">SUBMIT FLAG</button></form>{c.has_hint&&!p?.hint_unlocked&&<form action={unlockHint}><Hidden role={role} event={e.id}/><input type="hidden" name="challenge" value={c.id}/><button className="btn secondary">UNLOCK HINT (−{c.hint_penalty} POINTS IF SOLVED)</button></form>}</>}</article>;})}</section>
 {board&&<section className="portal-card"><h2>Event scoreboard</h2><p>Aliases only · points descending, then earlier last solve.</p>{!board.data?.length&&<p>No registrations yet.</p>}{board.data?.map((r,i)=><div className="hh-learning-item" key={r.alias}><p>{i+1}. {r.alias} — {r.score} points · {r.solves} solves</p></div>)}</section>}</>);
}
