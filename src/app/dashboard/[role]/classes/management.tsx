import Link from 'next/link';
import { SubmitButton } from '@/components/submit-button';
import { createClient } from '@/lib/supabase/server';
import { approveClassLearner, editClass, editSession, placeClassLearner } from './actions';
import { malaysiaDay, type calendarPeriod } from '@/lib/learning/calendar';
import type { Tables } from '@/lib/supabase/database.types';

export type ClassRow=Pick<Tables<'classes'>,'id'|'title'|'programme_slug'|'instructor_id'|'capacity'|'cohort_code'|'preferred_window'|'revision'>;
export type SessionRow=Pick<Tables<'sessions'>,'id'|'class_id'|'title'|'starts_at'|'ends_at'|'revision'|'cancelled_at'>;
type Context={base:string;period:ReturnType<typeof calendarPeriod>;page:number;learnerPage:number;day?:string;now:number};
type Tutor={id:string;display_name:string|null};
const wallTime=(instant:string)=>new Date(+new Date(instant)+8*3600000).toISOString().slice(0,16);
export function managementUrl(ctx:Context,extra:Record<string,string>={}) {
 return ctx.base+'?'+new URLSearchParams({view:ctx.period.view,date:ctx.period.anchor,page:String(ctx.page),learners:String(ctx.learnerPage),...(ctx.day?{day:ctx.day}:{}),...extra}).toString();
}
function Hidden({ctx}:{ctx:Context}) {
 return <><input type="hidden" name="route" value="super-admin"/><input type="hidden" name="date" value={ctx.day??ctx.period.anchor}/><input type="hidden" name="view" value={ctx.period.view}/><input type="hidden" name="page" value={ctx.page}/><input type="hidden" name="learners" value={ctx.learnerPage}/></>;
}
export function EditClassForm({row,tutors,ctx}:{row:ClassRow;tutors:Tutor[];ctx:Context}) {
 return <section className="portal-card" id="edit-class"><h2>Edit class</h2>
  <p>Changes are recorded in the schedule audit. Instructor changes are restricted once a class has enrolled students or past sessions.</p>
  <form className="learning-form" action={editClass}>
    <Hidden ctx={ctx}/><input type="hidden" name="classId" value={row.id}/><input type="hidden" name="revision" value={row.revision}/>
    <label>Class title<input name="title" defaultValue={row.title} required maxLength={120}/></label>
    {row.cohort_code&&<label>Preferred timing<input name="window" defaultValue={row.preferred_window??''} required maxLength={120}/></label>}
    <label>Instructor<select name="instructor" defaultValue={row.instructor_id??''} required={!!row.instructor_id}>
      <option value="" disabled={!!row.instructor_id}>Unassigned draft</option>
      {row.instructor_id&&!tutors.some(t=>t.id===row.instructor_id)&&<option value={row.instructor_id}>Current instructor (not available for new assignments)</option>}
      {tutors.map(t=><option key={t.id} value={t.id}>{t.display_name||t.id}</option>)}
    </select></label>
    <label>Capacity<input name="capacity" type="number" min={1} max={500} defaultValue={row.capacity??''} required={!!row.instructor_id}/></label>
    {!row.instructor_id&&<p>For an unassigned draft, leave both instructor and capacity blank, or set both to make the assignment.</p>}
    <label>Reason for change<textarea name="reason" required maxLength={500}/></label>
    <div className="actions"><SubmitButton>SAVE CLASS</SubmitButton><Link className="btn secondary" href={managementUrl(ctx)}>Back</Link></div>
  </form></section>;
}
export function EditSessionForm({row,ctx}:{row:SessionRow;ctx:Context}) {
 const future=+new Date(row.starts_at)>ctx.now&&!row.cancelled_at;
 return <section className="portal-card" id="edit-session"><h2>Edit session</h2>
 {!future?<p>Cancelled and started sessions are read-only to preserve the attendance history.</p>:<>
  <form className="learning-form" action={editSession}><Hidden ctx={ctx}/><input type="hidden" name="sessionId" value={row.id}/><input type="hidden" name="revision" value={row.revision}/>
    <label>Session title<input name="title" required maxLength={120} defaultValue={row.title}/></label>
    <label>Start (MYT)<input name="start" type="datetime-local" required defaultValue={wallTime(row.starts_at)}/></label>
    <label>End (MYT)<input name="end" type="datetime-local" required defaultValue={wallTime(row.ends_at)}/></label>
    <label>Reason for reschedule<textarea name="reason" required maxLength={500}/></label>
    <SubmitButton>SAVE SESSION</SubmitButton>
  </form>
  <details><summary>Cancel this session</summary>
   <p>Cancellation removes the session from the active calendar but retains its history. No refunds or membership changes occur.</p>
   <form className="learning-form" action={editSession}><Hidden ctx={{...ctx,day:malaysiaDay(row.starts_at)}}/><input type="hidden" name="sessionId" value={row.id}/><input type="hidden" name="revision" value={row.revision}/><input type="hidden" name="cancel" value="yes"/>
    <label>Cancellation reason<textarea name="reason" required maxLength={500}/></label><SubmitButton>CONFIRM CANCELLATION</SubmitButton>
   </form>
  </details>
 </>}
 <Link className="btn secondary" href={managementUrl(ctx)}>Back to schedule</Link>
 </section>;
}
export async function ClassRosters({ctx}:{ctx:Context}) {
 const client=await createClient();
 const offset=(ctx.learnerPage-1)*100;
 const [cohorts,admissions]=await Promise.all([
   client.from('classes').select('id,title,capacity,cohort_code').eq('programme_slug','special-breaking-barriers-2027').not('cohort_code','is',null).order('cohort_code'),
   client.from('learner_admissions').select('student_id,invitation_id').order('student_id').range(offset,offset+100),
 ]);
 const learners=(admissions.data??[]).slice(0,100);
 const ids=learners.map(a=>a.student_id);
 const [profiles,invitations,placements]=await Promise.all([
   ids.length?client.from('profiles').select('id,display_name,account_status').in('id',ids):{data:[],error:null},
   ids.length?client.from('learning_invitations').select('id,email').in('id',learners.map(a=>a.invitation_id)):{data:[],error:null},
   ids.length?client.from('breaking_barriers_placements').select('student_id,class_id,revision').in('student_id',ids):{data:[],error:null},
 ]);
 const error=cohorts.error||admissions.error||profiles.error||invitations.error||placements.error;
 const eligible=learners.map(a=>({id:a.student_id,name:profiles.data?.find(p=>p.id===a.student_id)?.display_name,
   email:invitations.data?.find(i=>i.id===a.invitation_id)?.email,
   active:profiles.data?.find(p=>p.id===a.student_id)?.account_status==='ACTIVE',
   placement:placements.data?.find(p=>p.student_id===a.student_id)}));
 const unplaced=eligible.filter(p=>p.active&&!p.placement);
 return <section className="portal-card" id="class-roster">
  <h2>Breaking Barriers · Student management</h2>
  <p>Approve an adult learner email, ask them to register, verify and claim access, then assign a group. Group planning does not activate a membership, reserve a paid seat or grant lesson access.</p>
  <form className="learning-form" action={approveClassLearner}><Hidden ctx={ctx}/>
   <label>New student email<input name="email" type="email" required maxLength={254}/></label>
   <SubmitButton>APPROVE STUDENT EMAIL</SubmitButton>
  </form>
  <p>Approval does not send an email. Share the registration link privately. <Link href="/dashboard/super-admin/admissions">Open approval history</Link>.</p>
  {error?<p role="alert">Cannot load student rosters. Retry before assigning students.</p>:<>
   {(cohorts.data??[]).map(c=>{
      const roster=eligible.filter(p=>p.placement?.class_id===c.id);
      return <details key={c.id} open><summary><strong>{c.title}</strong> · {roster.length} planned on this page · Capacity {c.capacity??'TBC'}</summary>
      {unplaced.length>0?<form className="learning-form" action={placeClassLearner}><Hidden ctx={ctx}/><input type="hidden" name="classId" value={c.id}/><input type="hidden" name="revision" value="0"/>
       <label>Add approved student<select name="studentId" required><option value="">Select student</option>{unplaced.map(p=><option key={p.id} value={p.id}>{p.name||p.email||p.id}{p.name&&p.email?' · '+p.email:''}</option>)}</select></label><SubmitButton>ADD TO GROUP</SubmitButton>
      </form>:<p>No unassigned approved students on this page.</p>}
      {roster.length===0?<p>No planned students on this page.</p>:<ul className="learning-sessions">{roster.map(p=><li key={p.id}><div><strong>{p.name||p.email||p.id}</strong>{p.name&&p.email&&<p>{p.email}</p>}<p>{p.active?'Verified admission · Planned':'Inactive account'} · Pending enrolment</p></div>
       {p.active&&<form className="learning-form" action={placeClassLearner}><Hidden ctx={ctx}/><input type="hidden" name="studentId" value={p.id}/><input type="hidden" name="revision" value={p.placement!.revision}/>
        <label>Move to group<select name="classId" defaultValue={c.id}>{(cohorts.data??[]).map(g=><option key={g.id} value={g.id}>{g.title}</option>)}</select></label><SubmitButton>SAVE GROUP</SubmitButton>
       </form>}</li>)}</ul>}
      </details>;
   })}
   <nav className="actions" aria-label="Student roster pages">{ctx.learnerPage>1&&<Link href={managementUrl(ctx,{learners:String(ctx.learnerPage-1)})+'#class-roster'}>Previous learners</Link>}<span>Learner page {ctx.learnerPage}</span>{(admissions.data?.length??0)>100&&<Link href={managementUrl(ctx,{learners:String(ctx.learnerPage+1)})+'#class-roster'}>Next learners</Link>}</nav>
  </>}
 </section>;
}
