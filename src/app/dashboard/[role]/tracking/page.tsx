import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import type {Metadata} from 'next';
import {Brand} from '@/components/brand';
import {SubmitButton} from '@/components/submit-button';
import {readAccount} from '@/lib/auth/account';
import {hasRoute} from '@/lib/auth/policy';
import {parseUuid} from '@/lib/admin/policy';
import {trackingEnabled} from '@/lib/tracking/config';
import {trackingRoute,attendanceStatuses} from '@/lib/tracking/policy';
import {createClient} from '@/lib/supabase/server';
import {markAttendance,saveProgress} from './actions';

export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Attendance and progress',robots:{index:false,follow:false}};
const notices:Record<string,string>={saved:'Record saved.',invalid:'Check the entered values.',denied:'This record is unavailable or the session has not started, or the learner was not enrolled at its start.',stale:'The record changed. Review the latest value before retrying.',unchanged:'No change to save.','reason-required':'A correction reason is required.',failed:'Unable to save the record.'};
function date(value:string){return new Intl.DateTimeFormat('en-MY',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kuala_Lumpur'}).format(new Date(value));}
export default async function TrackingPage({params,searchParams}:{params:Promise<{role:string}>,searchParams:Promise<{class?:string;learner?:string;session?:string;notice?:string}>}){
 const {role}=await params;
 if(!trackingEnabled()||!trackingRoute(role))notFound();
 const result=await readAccount();
 if(result.status==='signed-out')redirect('/login');
 if(result.status!=='active'||!hasRoute(result.account.roles,role))notFound();
 const query=await searchParams,student=role==='student',client=await createClient();
 const base='/dashboard/'+role+'/tracking';
 const notice=typeof query.notice==='string'&&Object.hasOwn(notices,query.notice)?notices[query.notice]:null;
 const own=student?await client.from('enrolments').select('class_id').eq('student_id',result.account.id).limit(101):{data:[],error:null};
 let classQuery=client.from('classes').select('id,title').order('title').order('id').limit(101);
 if(student)classQuery=classQuery.in('id',(own.data??[]).map(e=>e.class_id));
 if(role==='tutor')classQuery=classQuery.eq('instructor_id',result.account.id);
 const classes=student&&!own.data?.length?{data:[],error:null}:await classQuery;
 const list=(classes.data??[]).slice(0,100);
 const classId=query.class===undefined?list[0]?.id:parseUuid(query.class);
 if(query.class!==undefined&&(!classId||(!classes.error&&!list.some(c=>c.id===classId))))notFound();
 const roster=classId&&!student?await client.rpc('learning_roster',{p_class:classId}):{data:[],error:null};
 const sessionList=classId?await client.from('sessions').select('id,title,starts_at').eq('class_id',classId).is('cancelled_at',null).order('starts_at',{ascending:false}).order('id').limit(101):{data:[],error:null};
 const sessions=(sessionList.data??[]).slice(0,100);
 const sessionId=query.session===undefined?sessions[0]?.id:parseUuid(query.session);
 const studentId=student?result.account.id:query.learner===undefined?roster.data?.[0]?.student_id:parseUuid(query.learner);
 if(!student&&query.learner!==undefined&&!roster.error&&!roster.data?.some(r=>r.student_id===studentId))notFound();
 if(!student&&query.session!==undefined&&!sessionList.error&&!sessions.some(s=>s.id===sessionId))notFound();
 const attendance=classId&&studentId?await client.from('attendance').select('id,session_id,status,revision,updated_at').eq('class_id',classId).eq('student_id',studentId).order('updated_at',{ascending:false}).limit(101):{data:[],error:null};
 const progress=classId&&studentId?await client.from('latest_learning_progress').select('progress_percent,feedback,revision,recorded_at').eq('class_id',classId).eq('student_id',studentId).maybeSingle():{data:null,error:null};
 const audit=classId&&!student?await client.from('attendance_audit').select('id,old_status,new_status,revision,reason,changed_at,attendance_id,actor_id').eq('class_id',classId).order('changed_at',{ascending:false}).limit(50):{data:[],error:null};
 const current=attendance.data?.find(r=>r.session_id===sessionId);
 const failed=own.error||classes.error||roster.error||sessionList.error||attendance.error||progress.error||audit.error;
 return <div className="portal">
  <header className="portal-top"><Brand/><span className="portal-label">LEARNING / TRACKING</span><Link href={'/dashboard/'+role} className="btn secondary">BACK TO DASHBOARD</Link></header>
  <main id="main-content" className="portal-main learning-main grid-bg">
   <h1>Attendance &amp; progress.</h1>
   {notice&&<p role="status" className="portal-card">{notice}</p>}
   {failed?<section role="alert" className="portal-card"><h2>Records unavailable.</h2><Link href={base}>Try again</Link></section>:!list.length?<section className="portal-card"><h2>No eligible classes.</h2><p>Assigned or enrolled classes will appear here.</p></section>:<>
    <section className="portal-card"><form method="get" action={base} className="learning-form">
     <label>Class<select name="class" defaultValue={classId??''}>{list.map(c=><option value={c.id} key={c.id}>{c.title}</option>)}</select></label>
     <button className="btn secondary" type="submit">VIEW CLASS</button>
    </form>{(classes.data?.length??0)>100&&<p>Showing the first 100 classes.</p>}</section>
    {!student&&<section className="portal-card"><h2>Select learner and session</h2>
     {!roster.data?.length?<p>No active enrolled learners.</p>:<form method="get" action={base} className="learning-form">
      <input type="hidden" name="class" value={classId??''}/>
      <label>Learner<select name="learner" defaultValue={studentId??''}>{roster.data.map(r=><option key={r.student_id} value={r.student_id}>{r.display_name||r.student_id}</option>)}</select></label>
      {!!sessions.length&&<label>Session<select name="session" defaultValue={sessionId??''}>{sessions.map(s=><option key={s.id} value={s.id}>{s.title} · {date(s.starts_at)}</option>)}</select></label>}
      <button type="submit" className="btn secondary">LOAD RECORDS</button>
     </form>}
    </section>}
    <div className="learning-forms">
     <section className="portal-card"><h2>{student?'Attendance history':'Mark attendance'}</h2>
      {!student&&studentId&&sessionId&&<form action={markAttendance} className="learning-form" key={sessionId+studentId+(current?.revision??0)}>
       <input type="hidden" name="route" value={role}/><input type="hidden" name="classId" value={classId??''}/><input type="hidden" name="studentId" value={studentId}/><input type="hidden" name="sessionId" value={sessionId}/><input type="hidden" name="revision" value={current?.revision??0}/>
       <p>{current?'Current: '+current.status+' · revision '+current.revision:'Not recorded. An unmarked session is not an absence.'}</p>
       <label>Attendance status<select name="status" defaultValue={current?.status??''} required><option value="">Choose status</option>{attendanceStatuses.map(s=><option key={s} value={s}>{s}</option>)}</select></label>
       <label>Correction reason<textarea name="reason" maxLength={500} rows={2}/></label>
       <p>Reason required for a changed status. Only sessions that have started and learners enrolled by the start are eligible.</p>
       <SubmitButton>SAVE ATTENDANCE</SubmitButton>
      </form>}
      {!attendance.data?.length?<p>No attendance recorded.</p>:<ul className="learning-sessions">{attendance.data.slice(0,100).map(a=><li key={a.id}><span>{sessions.find(s=>s.id===a.session_id)?.title||a.session_id}</span><strong>{a.status}</strong></li>)}</ul>}
      {(attendance.data?.length??0)>100&&<p>Showing latest 100 records.</p>}
     </section>
     <section className="portal-card"><h2>Learning progress</h2>
      <p>Instructor-reported progress, not an assessment score or certificate eligibility.</p>
      {progress.data?<><h3>{progress.data.progress_percent}%</h3><p style={{overflowWrap:'anywhere',whiteSpace:'pre-wrap'}}>{progress.data.feedback||'No feedback provided.'}</p><p>Updated {date(progress.data.recorded_at)}</p></>:<p>Not recorded yet.</p>}
      {!student&&studentId&&<form action={saveProgress} className="learning-form" key={studentId+(progress.data?.revision??0)}>
       <input type="hidden" name="route" value={role}/><input type="hidden" name="classId" value={classId??''}/><input type="hidden" name="studentId" value={studentId}/><input type="hidden" name="sessionId" value={sessionId??''}/><input type="hidden" name="revision" value={progress.data?.revision??0}/>
       <label>Progress (%)<input name="progress" type="number" min={0} max={100} defaultValue={progress.data?.progress_percent??''} required/></label>
       <label>Feedback visible to learner<textarea name="feedback" maxLength={1000} rows={4} defaultValue={progress.data?.feedback??''}/></label>
       <SubmitButton>SAVE PROGRESS</SubmitButton>
      </form>}
     </section>
    </div>
    {!student&&<section className="portal-card"><h2>Attendance audit</h2>
     {!audit.data?.length?<p>No audit entries.</p>:<ul className="learning-sessions">{audit.data.map(a=><li key={a.id}><div><strong>{a.old_status??'Unmarked'} → {a.new_status}</strong><p>{a.reason||'Initial record'} · {date(a.changed_at)}</p></div><div><span>Revision {a.revision}</span><p style={{overflowWrap:"anywhere"}}>Record {a.attendance_id} · Actor {a.actor_id}</p></div></li>)}</ul>}
     <p>Latest 50 entries for the selected class.</p>
    </section>}
   </>}
  </main>
 </div>;
}
