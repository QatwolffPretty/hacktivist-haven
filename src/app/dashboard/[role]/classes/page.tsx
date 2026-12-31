import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { Brand } from '@/components/brand';
import { readAccount } from '@/lib/auth/account';
import { hasRoute } from '@/lib/auth/policy';
import { isAdminRoute } from '@/lib/admin/policy';
import { onboardingEnabled } from '@/lib/onboarding/config';
import { classManagementEnabled, learningEnabled } from '@/lib/learning/config';
import { learningRoute } from '@/lib/learning/policy';
import { createClient } from '@/lib/supabase/server';
import { ClassCalendar } from '@/components/class-calendar';
import { calendarPeriod, sessionsForDay, validDay } from '@/lib/learning/calendar';
import { createClassAndSession, createSession, assignCohortTutor, publishSession, setClassAssistant, editLessonStaff } from './actions';
import { ClassRosters, EditClassForm, EditSessionForm, managementUrl } from './management';
import { publicScheduleEnabled } from '@/lib/learning/public-schedule';
import { parseUuid } from '@/lib/admin/policy';
import { NewCohortFields } from './cohort-fields';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Classes and sessions', robots: { index: false, follow: false } };
type CohortChoice={class_id:string;title:string;cohort_code:string;preferred_window:string|null;instructor_name:string;capacity:number;remaining:number;selected:boolean};
type Assignment={class_id:string;class_title:string;student_id:string;display_name:string|null;assignment_type:string;assigned_at:string};
async function chooseClass(form:FormData){'use server';const a=await readAccount();if(a.status==='signed-out')redirect('/login');if(a.status!=='active'||!hasRoute(a.account.roles,'student'))notFound();const id=parseUuid(form.get('classId'));if(!id||form.get('confirmJoin')!=='yes')redirect('/dashboard/student/classes?notice=choice-unavailable');const db=await createClient();const r=await (db as any).rpc('choose_own_cohort',{p_class:id});const status=r.error?'unavailable':String(r.data);redirect('/dashboard/student/classes?notice=choice-'+(['selected','already-assigned','not-approved','full','unavailable'].includes(status)?status:'unavailable'));}
async function undoClass(form:FormData){'use server';const a=await readAccount();if(a.status==='signed-out')redirect('/login');if(a.status!=='active'||!hasRoute(a.account.roles,'student'))notFound();const id=parseUuid(form.get('classId'));if(!id||form.get('confirmUndo')!=='yes')redirect('/dashboard/student/classes?notice=choice-unavailable');const db=await createClient();const r=await (db as any).rpc('undo_own_cohort',{p_class:id});const status=r.error?'unavailable':String(r.data);redirect('/dashboard/student/classes?notice=choice-'+(['undone','locked','stale','not-approved'].includes(status)?status:'unavailable'));}
const notices: Record<string, string> = {
  'choice-undone':'Class selection undone. You can now choose another available class.', 'choice-locked':'This class has an official assignment or active enrolment. Contact HH to change it.', 'choice-stale':'Your class assignment changed. Refresh and try again.',
  'session-published':'Session published to storefront.', 'session-unpublished':'Session removed from storefront.',
  'class-session-saved':'Class created and first session scheduled.', 'assistant-saved':'Trainer Assistant updated.', 'class-saved': 'Class created.', 'tutor-assigned':'Instructor assigned successfully.', 'session-saved': 'Session scheduled.',
  'lesson-staff-saved':'Lesson instructor and assistant updated.', 'class-edited':'Class updated.', 'session-edited':'Session updated.', 'session-cancelled':'Session cancelled. History retained.',
  'conflict':'This record has changed. Refresh and try again.',
  'learner-approved':'Email approved. Share the registration link privately; no email was sent. Assign the group after the learner claims access.',
  'placement-saved':'Student group saved. No paid enrolment or entitlement granted.',
  'choice-selected':'Class selected successfully. Your instructor can now see your assignment.', 'choice-already-assigned':'You already have an assigned class. Contact HH to request a change.', 'choice-not-approved':'Only approved learners can choose a class.', 'choice-full':'This class is full. Choose another available class.', 'choice-unavailable':'Class selection unavailable. Refresh and try again.',
  'duplicate':'An approval already exists. Check approval history.',
  invalid: 'Check your class or session details.', failed: 'Unable to save. Check the details or try again.',
};
const malaysia = new Intl.DateTimeFormat('en-MY', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kuala_Lumpur' });
const displayDate = (value: string) => malaysia.format(new Date(value));

export default async function ClassesPage({ params, searchParams }: {
  params: Promise<{role: string}>;
  searchParams: Promise<{notice?: string; page?: string; view?: string; date?: string; day?: string; editClass?:string; editSession?:string; learners?:string;tab?:string}>;
}) {
  const {role} = await params;
  if (!learningEnabled() || !(learningRoute(role) || (onboardingEnabled() && role==='student'))) notFound();
  const result = await readAccount();
  if (result.status === 'signed-out') redirect('/login');
  if (result.status !== 'active' || !hasRoute(result.account.roles, role)) notFound();
  const admin = isAdminRoute(role);
  const manage=role==='super-admin'&&classManagementEnabled();
  const query = await searchParams;
  const tab=admin?(query.tab==='calendar'&&!query.editClass&&!query.editSession?'calendar':'classes'):'calendar';
  const notice = typeof query.notice === 'string' && Object.hasOwn(notices, query.notice) ? notices[query.notice] : null;
  const page = typeof query.page === 'string' && /^\d{1,4}$/.test(query.page) ? Math.max(1, Number(query.page)) : 1;
  const base = '/dashboard/' + role + '/classes';
  const client = await createClient();
  const choiceResponse=role==='student'?await (client as any).rpc('available_cohort_choices'):{data:[],error:null};
  const choices=(choiceResponse.data??[]) as CohortChoice[];
  const selectedChoice=choices.find(c=>c.selected);
  const rosterResponse=admin||(role==='tutor'||role==='instructor')?await (client as any).rpc('class_assignment_roster'):{data:[],error:null};
  const assignedRows=(rosterResponse.data??[]) as Assignment[];
  const period = calendarPeriod(query.view,query.date);
  const now=period.now;
  const learnerPage=typeof query.learners==='string'&&/^\d{1,4}$/.test(query.learners)?Math.max(1,Number(query.learners)):1;
  const day=validDay(query.day)&&period.days.includes(validDay(query.day)!)?validDay(query.day)!:undefined;
  const ctx={base,period,page,learnerPage,day,now};
  const editClassId=manage?parseUuid(query.editClass):null;
  const editSessionId=manage?parseUuid(query.editSession):null;
  const editClassRow=editClassId?await client.from('classes').select('id,title,programme_slug,instructor_id,trainer_assistant_id,capacity,cohort_code,preferred_window,revision').eq('id',editClassId).maybeSingle():null;
  const editSessionRow=editSessionId?await client.from('sessions').select('id,class_id,title,starts_at,ends_at,revision,cancelled_at').eq('id',editSessionId).maybeSingle():null;
  // Independently query the requested calendar period, not the paginated class list.
  // The cookie-bound client and existing sessions/classes RLS remain authoritative.
  const calendarResponse = await client.from('sessions').select('id,class_id,title,starts_at,ends_at')
    .is('cancelled_at',null).lt('starts_at',period.endInstant).gt('ends_at',period.startInstant).order('starts_at').order('id').limit(251);
  const calendarRows=(calendarResponse.data??[]).slice(0,250);
  const calendarIds=[...new Set(calendarRows.map(s=>s.class_id))];
  const calendarClasses=calendarIds.length?await client.from('classes').select('id,title,programme_slug,cohort_code,instructor_id,trainer_assistant_id').in('id',calendarIds):{data:[],error:null};
  const calendarNames=new Map((calendarClasses.data??[]).map(c=>[c.id,c]));
  const permittedSessions=calendarRows.flatMap(s=>{const c=calendarNames.get(s.class_id);return c?[{...s,classTitle:c.title,classLabel:c.cohort_code?'Class '+c.cohort_code:c.title,programme:c.programme_slug}]:[];});
  type PreviewSession={id:string;class_id:string;title:string;starts_at:string;ends_at:string;class_title:string;cohort_code:string;programme_slug:string};
  const previewResponse=role==='student'?await (client as any).rpc('cohort_calendar_preview',{p_start:period.startInstant,p_end:period.endInstant}):{data:[],error:null};
  const previewRows=(previewResponse.data??[]) as PreviewSession[];
  const permittedIds=new Set(permittedSessions.map(s=>s.id));
  const calendarSessions=[...permittedSessions,...previewRows.filter(s=>!permittedIds.has(s.id)).map(s=>({id:s.id,class_id:s.class_id,title:s.title,starts_at:s.starts_at,ends_at:s.ends_at,classTitle:s.class_title,classLabel:'Class '+s.cohort_code,programme:s.programme_slug}))].sort((a,b)=>a.starts_at.localeCompare(b.starts_at)).slice(0,250);
  // Private day-agenda details: use the same selected day and RLS-visible sessions as the calendar.
  const canViewRoster=admin||(role==='tutor'||role==='instructor');
  const agendaDay=day??(period.days.includes(period.today)?period.today:period.days.find(d=>sessionsForDay(calendarSessions,d).length>0)??period.days[0]);
  const agendaSessions=canViewRoster&&tab==='calendar'?permittedSessions.filter(s=>sessionsForDay([s],agendaDay).length>0):[];
  type LessonStaff={id:string;lesson_instructor_id:string|null;lesson_assistant_id:string|null};
  const staffResponse=calendarRows.length?await (client as any).from('sessions').select('id,lesson_instructor_id,lesson_assistant_id').in('id',calendarRows.map(s=>s.id)):{data:[],error:null};
  const calendarStaff=new Map<string,LessonStaff>(((staffResponse.data??[]) as LessonStaff[]).map(s=>[s.id,s]));
  const lessonStaff=(s:{id:string;class_id:string})=>{const saved=calendarStaff.get(s.id), c=calendarNames.get(s.class_id);return {instructor:saved?.lesson_instructor_id??c?.instructor_id,assistant:saved?.lesson_instructor_id?saved.lesson_assistant_id:c?.trainer_assistant_id};};
  const agendaStaffIds=[...new Set(agendaSessions.flatMap(s=>{const staff=lessonStaff(s);return [staff.instructor,staff.assistant].filter((id):id is string=>typeof id==='string');}))];
  const agendaStaffResponse=agendaStaffIds.length?await client.from('profiles').select('id,display_name').in('id',agendaStaffIds):{data:[],error:null};
  const agendaStaff=new Map((agendaStaffResponse.data??[]).map(p=>[p.id,p.display_name]));
  const attendanceResponse=agendaSessions.length?await client.from('attendance').select('session_id,student_id,status').in('session_id',agendaSessions.map(s=>s.id)).limit(1000):{data:[],error:null};
  const attendanceByStudent=new Map((attendanceResponse.data??[]).map(a=>[a.session_id+':'+a.student_id,a.status]));
  const classesResponse = await client.from('classes').select('id,title,programme_slug,instructor_id,trainer_assistant_id,capacity,cohort_code,preferred_window,revision').order('created_at', {ascending:false}).order('id').range((page-1)*25, page*25);
  const classes = (classesResponse.data ?? []).slice(0,25);
  const more = (classesResponse.data?.length ?? 0) > 25;
  const ids = classes.map(c => c.id);
  const sessionsResponse = ids.length
    ? await client.from('sessions').select('id,class_id,title,starts_at,ends_at,revision,cancelled_at').in('class_id', ids).order('starts_at').order('id').limit(251)
    : { data: [], error: null };
  const sessions = (sessionsResponse.data ?? []).slice(0,250);
  const staffIds=[...new Set([...sessions.map(s=>s.id),...(editSessionId?[editSessionId]:[])])];
  const lessonStaffResponse=staffIds.length?await (client as any).from('sessions').select('id,lesson_instructor_id,lesson_assistant_id').in('id',staffIds):{data:[],error:null};
  const lessonStaffMap=new Map<string,LessonStaff>(((lessonStaffResponse.data??[]) as LessonStaff[]).map(s=>[s.id,s]));
  const publishEnabled=manage&&publicScheduleEnabled();
  const publicationResponse=publishEnabled&&sessions.length?await client.from('session_publications').select('session_id,public_title,published').in('session_id',sessions.map(s=>s.id)):{data:[],error:null};
  const publications=new Map((publicationResponse.data??[]).map(p=>[p.session_id,p]));

  const programsResponse = admin ? await client.from('programmes').select('slug,name').order('slug') : { data:[], error:null };
  const instructorsResponse = admin ? await client.from('user_roles').select('user_id').eq('role','INSTRUCTOR').order('user_id').limit(101) : { data:[], error:null };
  const instructorIds = (instructorsResponse.data ?? []).slice(0,100).map(row => row.user_id);
  const instructorResponse = instructorIds.length
    ? await client.from('profiles').select('id,display_name').in('id', instructorIds).eq('account_status','ACTIVE').order('display_name')
    : { data:[], error:null };
  const options = instructorResponse.data ?? [];
  const scheduleOptionsResponse = admin ? await client.from('classes').select('id,title,programme_slug,cohort_code,instructor_id,trainer_assistant_id').order('programme_slug').order('cohort_code',{nullsFirst:false}).order('title').limit(1000) : {data:[],error:null};
  const allClassOptions = scheduleOptionsResponse.data ?? [];
  const scheduleOptions = allClassOptions.filter(c=>c.instructor_id).map(c=>({id:c.id,title:c.title,programme_slug:c.programme_slug,cohort_code:c.cohort_code,instructor_name: options.find(p=>p.id===c.instructor_id)?.display_name || 'Name unavailable',assistant_name:c.trainer_assistant_id?(options.find(p=>p.id===c.trainer_assistant_id)?.display_name||'Name unavailable'):'Not assigned'}));
  const staffSelect=(instructor?:string|null,assistant?:string|null)=><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,210px),1fr))',gap:12}}><label>Instructor<select name="lessonInstructor" required defaultValue={instructor??''}><option value="" disabled>Select instructor</option>{options.map(p=><option key={p.id} value={p.id}>{p.display_name||'Name unavailable'}</option>)}</select></label><label>Trainer Assistant (optional)<select name="lessonAssistant" defaultValue={assistant??''}><option value="">No assistant</option>{options.map(p=><option key={p.id} value={p.id}>{p.display_name||'Name unavailable'}</option>)}</select></label></div>;
  const error = classesResponse.error || sessionsResponse.error || programsResponse.error || instructorsResponse.error || instructorResponse.error;
  return <div className="portal">
    <header className="portal-top"><Brand/><span className="portal-label">LEARNING / CLASSES</span><Link className="btn secondary" href={'/dashboard/'+role}>BACK TO DASHBOARD</Link></header>
    <main id="main-content" className="portal-main grid-bg learning-main">
      <p className="eyebrow">{admin ? 'Management workspace' : role==='student' ? 'My enrolled classes' : 'Assigned classes'}</p>
      <h1>Classes &amp; lessons.</h1>
      <p className="lead">{admin?'A class is a learner group. A lesson is one scheduled teaching slot for that group.':'Your schedule · Malaysia time (UTC+8)'}</p>
      {admin&&<nav className="actions" aria-label="Learning management"><Link className={'btn '+(tab==='classes'?'primary':'secondary')} href={base+'?tab=classes'}>CLASSES</Link><Link className={'btn '+(tab==='calendar'?'primary':'secondary')} href={base+'?tab=calendar'}>CALENDAR</Link>{manage&&onboardingEnabled()&&<Link className="btn secondary" href={base+'#class-roster'}>STUDENTS</Link>}</nav>}
      {notice && <p role="status" className="portal-card">{notice}</p>}
      {role==='student'&&<section className="portal-card wide" style={{padding:20,marginBottom:20}}><h2 style={{fontSize:24}}>Choose your class</h2>{choiceResponse.error?<p role="alert">Class choices unavailable. Refresh and try again.</p>:selectedChoice?<><p><strong>{selectedChoice.title}</strong> · {selectedChoice.instructor_name}</p><p>{selectedChoice.preferred_window??'Schedule to be confirmed'}</p>{!previewResponse.error&&<div>{previewRows.filter(s=>s.class_id===selectedChoice.class_id).length?<ul className="learning-sessions">{previewRows.filter(s=>s.class_id===selectedChoice.class_id).map(s=><li key={s.id}><strong>{s.title}</strong><span>{displayDate(s.starts_at)} — {displayDate(s.ends_at)}</span></li>)}</ul>:<p>No lessons scheduled in this calendar period. Check back or navigate to another month.</p>}</div>}<p>Assigned successfully. You can undo your own selection before formal enrolment.</p><form action={undoClass} className="learning-form"><input type="hidden" name="classId" value={selectedChoice.class_id}/><label><input type="checkbox" name="confirmUndo" value="yes" required/> I want to release this seat and choose another class.</label><button type="submit" className="btn secondary">UNDO CLASS SELECTION</button></form></>:choices.length===0?<p>No available cohort choices. An approved learner account is required.</p>:<><p>Choose one Breaking Barriers cohort. Your class will appear in the instructor’s roster immediately. Learning access still requires valid payment.</p><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,235px),1fr))',gap:12}}>{choices.map(c=><article key={c.class_id} style={{border:'1px solid #383838',padding:16,minWidth:0}}><h3 style={{fontSize:17,marginTop:0}}>{c.title}</h3><p>{c.instructor_name}</p><p>{c.preferred_window??'Schedule to be confirmed'}</p><p>{c.remaining>0?c.remaining+' / '+c.capacity+' seats available':'Full'}</p><form action={chooseClass}><input type="hidden" name="classId" value={c.class_id}/><label style={{display:"block",fontSize:13,margin:"8px 0"}}><input type="checkbox" name="confirmJoin" value="yes" required disabled={c.remaining<=0}/> Confirm this group</label><button type="submit" className="btn primary" disabled={c.remaining<=0}>{c.remaining>0?'JOIN CLASS':'CLASS FULL'}</button></form></article>)}</div></>}</section>}
      {(admin||(role==='tutor'||role==='instructor'))&&<section className="portal-card wide" style={{padding:20,marginBottom:20}} id="assigned-students"><h2 style={{fontSize:24}}>Class assignments</h2>{rosterResponse.error?<p role="alert">Assignments unavailable.</p>:assignedRows.length===0?<p>No students assigned to your visible classes yet.</p>:<>{classes.map(c=>{const learners=assignedRows.filter(r=>r.class_id===c.id);return <details key={c.id} style={{borderBottom:'1px solid #383838',padding:'10px 0'}}><summary><strong>{c.title}</strong> · {learners.length} assigned</summary>{learners.length?<ul className="learning-sessions">{learners.map(r=><li key={r.student_id}><strong>{r.display_name||'Learner'}</strong><span>{r.assignment_type}</span></li>)}</ul>:<p>No assignments.</p>}</details>;})}<p style={{fontSize:12,color:'#aaa'}}>Cohort placement is not confirmation of payment. Up to 500 assigned learner records.</p></>}</section>}
      {role==='student'&&choices.length>0&&<p style={{fontSize:14,color:'#aaa'}}>{selectedChoice?'Calendar includes your selected class schedule.':'Calendar previews available groups before you join. Choose a group above; classes without a scheduled lesson will not appear on dates.'} Dates are for planning; learning access still requires valid payment.</p>}
      {tab==='calendar'&&<ClassCalendar base={base} period={period} sessions={calendarSessions} selectedValue={query.day} error={!!(calendarResponse.error||calendarClasses.error||previewResponse.error)} limited={(calendarResponse.data?.length??0)+previewRows.filter(s=>!permittedIds.has(s.id)).length>250} page={page} manage={manage} now={now}/>}
      {canViewRoster&&tab==='calendar'&&agendaSessions.length>0&&<section className="portal-card wide" aria-label="Session rosters" style={{padding:20,marginTop:16}}>
        <h2 style={{fontSize:24}}>Session details &amp; attendance</h2>
        {agendaSessions.map(s=>{const learners=[...new Map(assignedRows.filter(r=>r.class_id===s.class_id).map(r=>[r.student_id,r])).values()].sort((a,b)=>(a.display_name??'').localeCompare(b.display_name??''));
          const staff=(id:string|null|undefined)=>id?(agendaStaff.get(id)||'Name unavailable'):'Not assigned';
          return <article key={s.id} style={{border:'1px solid #383838',padding:16,marginTop:12}}>
            <h3 style={{marginTop:0,fontSize:18}}>{s.title}</h3><p>{s.classTitle} · {displayDate(s.starts_at)}</p>
            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,200px),1fr))',gap:8}}><p><strong>Instructor</strong><br/>{staff(lessonStaff(s).instructor)}</p><p><strong>Trainer Assistant</strong><br/>{staff(lessonStaff(s).assistant)}</p></div>
            {rosterResponse.error?<p role="alert">Student roster unavailable.</p>:<details><summary><strong>Students expected · {learners.length}{assignedRows.length>=500?'+':''}</strong></summary>
              {learners.length?<ul className="learning-sessions">{learners.map(r=><li key={r.student_id}><strong>{r.display_name||'Name not set'}</strong><span>{attendanceResponse.error||(attendanceResponse.data?.length??0)>=1000?'Attendance unavailable':attendanceByStudent.get(s.id+':'+r.student_id)||'Not marked'}</span></li>)}</ul>:<p>No students assigned to this class yet.</p>}
              <p style={{fontSize:12,color:'#aaa'}}>Expected students are based on current class assignments; attendance is confirmed only when marked.{assignedRows.length>=500?' Roster may be incomplete (500-record limit).':''}</p>
            </details>}
          </article>;
        })}
      </section>}
      {tab==='classes'&&admin&&!error&&(sessionsResponse.data?.length??0)<=250&&classes.some(c=>c.cohort_code&&!sessions.some(s=>s.class_id===c.id&&!s.cancelled_at))&&<section className="portal-card"><h2>Unscheduled cohorts</h2><p>These classes have no dated sessions yet. Schedule a session to display its label inside the calendar date.</p><ul className="learning-sessions">{classes.filter(c=>c.cohort_code&&!sessions.some(s=>s.class_id===c.id&&!s.cancelled_at)).map(c=><li key={c.id}><strong>{c.title}</strong><span>{c.preferred_window??'Time to confirm'}</span></li>)}</ul></section>}
      {(!admin||tab==='classes')&&(error ? <section role="alert" className="portal-card"><h2>Schedule unavailable.</h2><p>Unable to retrieve the database records. <Link href={base}>Try again</Link>.</p></section> : <>
        {manage&&editClassRow?.data&&<EditClassForm row={editClassRow.data} tutors={options} ctx={ctx}/>}
        {manage&&editSessionRow?.data&&<EditSessionForm row={editSessionRow.data} ctx={ctx}/>}
        {manage&&editSessionRow?.data&&!editSessionRow.data.cancelled_at&&+new Date(editSessionRow.data.starts_at)>now&&<section className="portal-card" style={{maxWidth:880}}><h2>Lesson staff</h2><form className="learning-form" action={editLessonStaff}><input type="hidden" name="route" value={role}/><input type="hidden" name="sessionId" value={editSessionRow.data.id}/><input type="hidden" name="revision" value={editSessionRow.data.revision}/><input type="hidden" name="date" value={period.anchor}/>{staffSelect(lessonStaffMap.get(editSessionRow.data.id)?.lesson_instructor_id??classes.find(c=>c.id===editSessionRow.data!.class_id)?.instructor_id,lessonStaffMap.get(editSessionRow.data.id)?.lesson_instructor_id?lessonStaffMap.get(editSessionRow.data.id)?.lesson_assistant_id:classes.find(c=>c.id===editSessionRow.data!.class_id)?.trainer_assistant_id)}<label>Reason for change<input name="reason" required maxLength={500}/></label><button className="btn primary">SAVE LESSON STAFF</button></form></section>}
        {manage&&((editClassId&&!editClassRow?.data)||(editSessionId&&!editSessionRow?.data))&&<p role="alert">Selected record unavailable.</p>}
        {admin && <section className="portal-card" id="schedule-session" style={{maxWidth:880}}><h2>Schedule a lesson</h2><p>Choose an existing cohort for weekly lessons. Create a new class only when you need a new student group.</p>
          <details open={!!scheduleOptions.length}><summary><strong>Add lesson to existing cohort / class</strong></summary>
            {scheduleOptionsResponse.error ? <p role="alert">Unable to load existing cohorts. Refresh and try again.</p> : !scheduleOptions.length ? <p>Create a class before scheduling a lesson.</p> : <form className="learning-form" action={createSession}>
              <input type="hidden" name="route" value={role}/>
              <label>Cohort / Class<select name="classId" required defaultValue=""><option value="" disabled>Select existing cohort / class</option>{[...new Set(scheduleOptions.map(c=>c.programme_slug))].map(slug=><optgroup key={slug} label={(programsResponse.data??[]).find(p=>p.slug===slug)?.name??slug}>{scheduleOptions.filter(c=>c.programme_slug===slug).map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</optgroup>)}</select></label>
              {staffSelect()}
              <label>Lesson / week title<input name="title" placeholder="Week 02 — Networking fundamentals" required maxLength={120}/></label>
              <label>Start (MYT)<input name="start" type="datetime-local" required defaultValue={manage&&day?day+'T09:00':undefined}/></label>
              <label>End (MYT)<input name="end" type="datetime-local" required defaultValue={manage&&day?day+'T10:00':undefined}/></label>
              <button className="btn primary" type="submit">SCHEDULE LESSON</button>
            </form>}
          </details>

          <details open={!scheduleOptions.length}><summary><strong>+ Create a new cohort / class</strong></summary>
            {!options.length ? <p>No active instructor accounts yet. Existing draft cohorts are listed below. Instructors must verify and claim their approved role before assignment.</p> :
              <form className="learning-form" action={createClassAndSession}>
                <input type="hidden" name="route" value={role}/>
                <NewCohortFields programmes={programsResponse.data??[]} classes={allClassOptions.map(c=>({title:c.title,programme_slug:c.programme_slug,cohort_code:c.cohort_code}))}/>
                <label>Instructor<select name="instructor" required><option value="">Select instructor</option>{options.map(p=><option key={p.id} value={p.id}>{p.display_name || "Name unavailable"}</option>)}</select></label>
                <label>Trainer Assistant (optional)<select name="assistant"><option value="">No assistant</option>{options.map(p=><option key={p.id} value={p.id}>{p.display_name || "Name unavailable"}</option>)}</select></label>
                {(instructorsResponse.data?.length ?? 0) > 100 && <p>Showing the first 100 instructor assignments.</p>}
                <label>Capacity<input name="capacity" type="number" min={1} max={500} required/></label>
                {onboardingEnabled()&&<label><span><input type="checkbox" name="manual" value="yes" style={{width:'auto'}}/> Allow manual unpaid Adult enrolment (no paid entitlement)</span></label>}
                <h3>First lesson for the new class</h3>
                <label>Lesson title<input name="sessionTitle" required maxLength={120}/></label>
                <label>Start (MYT)<input name="start" type="datetime-local" required defaultValue={manage&&day?day+'T09:00':undefined}/></label>
                <label>End (MYT)<input name="end" type="datetime-local" required defaultValue={manage&&day?day+'T10:00':undefined}/></label>
                <button className="btn primary" type="submit">CREATE CLASS &amp; FIRST LESSON</button>
              </form>}
          </details>

        </section>}
        {!classes.length ? <section className="portal-card"><h2>{role==='student'&&choices.length?'Learning access':'No classes yet.'}</h2><p>{role==='student'&&choices.length?(selectedChoice?'Your selected class and dates are shown above. Learning materials require payment verification.':'Choose your class above to reserve your group.'):admin?'No cohorts or classes have been created yet.':'Classes assigned to you will appear here.'}</p></section> :
          <div className="learning-list">
            {classes.map(c=><details className="portal-card" key={c.id} open={classes.length===1||editClassId===c.id}><summary><strong>{c.title}</strong> · {sessions.filter(s=>s.class_id===c.id&&!s.cancelled_at).length} lessons · Capacity {c.capacity??"TBC"}</summary>
              <div className="learning-card-heading"><div><p className="eyebrow">{c.programme_slug}</p><h3>{c.title}</h3></div><span>{c.instructor_id?'Assigned':'DRAFT · Unassigned'} · Capacity: {c.capacity??'To be set'}</span></div>
              {c.preferred_window&&<p>Preferred window: {c.preferred_window} (time to confirm)</p>}
              {admin && <><p>Instructor: {options.find(p=>p.id===c.instructor_id)?.display_name || (c.instructor_id?'Assigned instructor':'Not assigned')}</p><p>Trainer Assistant: {options.find(p=>p.id===c.trainer_assistant_id)?.display_name || (c.trainer_assistant_id?'Assigned assistant':'Not assigned')}</p></>}
              {manage&&c.instructor_id&&<details><summary>Manage Trainer Assistant</summary><form className="learning-form" action={setClassAssistant}>
                <input type="hidden" name="route" value={role}/><input type="hidden" name="classId" value={c.id}/><input type="hidden" name="revision" value={c.revision}/><input type="hidden" name="date" value={period.anchor}/><input type="hidden" name="view" value={period.view}/><input type="hidden" name="page" value={page}/>
                <label>Trainer Assistant<select name="assistant" defaultValue={c.trainer_assistant_id??''}><option value="">No assistant</option>{c.trainer_assistant_id&&!options.some(p=>p.id===c.trainer_assistant_id)&&<option value={c.trainer_assistant_id}>Current assistant (unavailable)</option>}{options.filter(p=>p.id!==c.instructor_id).map(p=><option key={p.id} value={p.id}>{p.display_name||p.id}</option>)}</select></label>
                <label>Reason for change<input name="reason" required maxLength={500}/></label><button className="btn secondary" type="submit">SAVE ASSISTANT</button>
              </form></details>}
              {manage&&<Link className="btn secondary" href={managementUrl(ctx,{editClass:c.id})+'#edit-class'}>EDIT CLASS</Link>}
              {role==='super-admin'&&!manage&&c.cohort_code&&!c.instructor_id&&<form className="learning-form" action={assignCohortTutor}>
                <input type="hidden" name="route" value={role}/>
                <input type="hidden" name="classId" value={c.id}/>
                <label>Assign instructor<select name="instructor" required disabled={!options.length}><option value="">Select verified instructor</option>{options.map(p=><option key={p.id} value={p.id}>{p.display_name||p.id}</option>)}</select></label>
                <label>Class capacity<input type="number" name="capacity" min={1} max={500} required disabled={!options.length}/></label>
                <button className="btn primary" disabled={!options.length}>ASSIGN INSTRUCTOR</button>
                {!options.length&&<p>Awaiting instructor account activation.</p>}
              </form>}
              {admin&&c.instructor_id&&<details><summary><strong>+ Schedule a lesson for this class</strong></summary><form className="learning-form" action={createSession}>
                <input type="hidden" name="route" value={role}/><input type="hidden" name="classId" value={c.id}/>
                {staffSelect(c.instructor_id,c.trainer_assistant_id)}
                <label>Lesson title<input name="title" required maxLength={120}/></label>
                <label>Start (MYT)<input name="start" type="datetime-local" required defaultValue={day?day+'T09:00':undefined}/></label>
                <label>End (MYT)<input name="end" type="datetime-local" required defaultValue={day?day+'T10:00':undefined}/></label>
                <button className="btn primary" type="submit">SCHEDULE LESSON</button>
              </form></details>}
              <h3>Lessons</h3>
              <ul className="learning-sessions">{sessions.filter(s=>s.class_id===c.id).map(s=>{const pub=publications.get(s.id);const future=!s.cancelled_at&&+new Date(s.starts_at)>now;
                return <li key={s.id}><div><strong>{s.title}{s.cancelled_at?' · CANCELLED':''}</strong><p>{displayDate(s.starts_at)} — {displayDate(s.ends_at)}</p>
                {admin&&<p>Instructor: {options.find(p=>p.id===(lessonStaffMap.get(s.id)?.lesson_instructor_id??c.instructor_id))?.display_name||'Name unavailable'} · Assistant: {options.find(p=>p.id===(lessonStaffMap.get(s.id)?.lesson_instructor_id?lessonStaffMap.get(s.id)?.lesson_assistant_id:c.trainer_assistant_id))?.display_name||'Not assigned'}</p>}{publishEnabled&&<p>{publicationResponse.error?'Publication status unavailable':pub?.published?'PUBLIC · Published':'PRIVATE · Not on storefront'}</p>}</div>
                {manage&&future&&<Link className="btn secondary" href={managementUrl(ctx,{editSession:s.id})+'#edit-session'}>EDIT LESSON</Link>}
                {publishEnabled&&!publicationResponse.error&&(future||pub?.published)&&<details><summary>{pub?.published?'Manage publication':'Publish to storefront'}</summary>
                  <form className="learning-form" action={publishSession}><input type="hidden" name="route" value={role}/><input type="hidden" name="sessionId" value={s.id}/><input type="hidden" name="date" value={period.anchor}/><input type="hidden" name="page" value={page}/>
                  <label>Public lesson title<input name="publicTitle" required maxLength={120} defaultValue={pub?.public_title??''}/></label><p>Use only a public-facing title. Do not include student names or meeting links.</p>
                  <div className="actions">{future&&<button className="btn primary" name="publication" value="publish">PUBLISH / UPDATE</button>}{pub?.published&&<button className="btn secondary" name="publication" value="unpublish">UNPUBLISH</button>}</div></form></details>}
                </li>})}</ul>
              {!sessions.some(s=>s.class_id===c.id) && <p>No lessons scheduled.</p>}
            </details>)}
          </div>}
        {manage&&!publishEnabled&&<p role="status">Public publishing is disabled in hosting settings.</p>}
        {(sessionsResponse.data?.length ?? 0) > 250 && <p>Showing the first 250 sessions for this class page.</p>}
        <nav aria-label="Class pages" className="actions">{page > 1 && <Link className="btn secondary" href={base+'?'+new URLSearchParams({page:String(page-1),view:period.view,date:period.anchor}).toString()}>Previous</Link>}<span>Page {page}</span>{more && <Link className="btn secondary" href={base+'?'+new URLSearchParams({page:String(page+1),view:period.view,date:period.anchor}).toString()}>Next</Link>}</nav>
      </>)}
      {tab==='classes'&&manage&&onboardingEnabled()&&<ClassRosters ctx={ctx}/>}
    </main>
  </div>;
}
