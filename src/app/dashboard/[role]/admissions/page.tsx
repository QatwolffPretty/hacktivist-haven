import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { Brand } from '@/components/brand';
import { SubmitButton } from '@/components/submit-button';
import { readAccount } from '@/lib/auth/account';
import { hasRoute } from '@/lib/auth/policy';
import { createClient } from '@/lib/supabase/server';
import { onboardingEnabled } from '@/lib/onboarding/config';
import { admissionsRoute } from '@/lib/onboarding/policy';
import { approveInvitation, revokeInvitation, claimInvitation, enrolStudent, assignBreakingBarriersPlacement } from './actions';

export const dynamic='force-dynamic';
export const metadata: Metadata = {title:'Learning admissions',robots:{index:false,follow:false}};
const notices: Record<string,string> = {
  approved:'Email approved. Share the registration or login link privately. No email has been sent.',
  revoked:'Pending approval revoked.',
  claimed:'Access approved. Return to your dashboard to see your assigned workspaces.',
  enrolled:'Student enrolled.',
  'placement-saved':'Breaking Barriers group saved. No paid access or seat reservation granted.',
  'placement-conflict':'Placement changed. Refresh and try again.',
  duplicate:'An approval or seat already exists, or another enrolment was submitted. Refresh before retrying.',
  invalid:'Check the information and try again.',
  failed:'Unable to complete the request. Check account eligibility, availability and class capacity.',
  'not-approved':'No valid approval was found for this account and access type.',
};
function date(value: string) {return new Intl.DateTimeFormat('en-MY',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kuala_Lumpur'}).format(new Date(value));}
export default async function AdmissionsPage({params,searchParams}:{
  params:Promise<{role:string}>, searchParams:Promise<{notice?:string; page?:string; learners?:string}>
}) {
  const {role}=await params;
  if(!onboardingEnabled() || !admissionsRoute(role)) notFound();
  const result=await readAccount();
  if(result.status==='signed-out') redirect('/login');
  if(result.status!=='active'||!hasRoute(result.account.roles,role)) notFound();
  const query=await searchParams;
  const notice=typeof query.notice==='string'&&Object.hasOwn(notices,query.notice)?notices[query.notice]:null;
  const page=typeof query.page==='string'&&/^\d{1,4}$/.test(query.page)?Math.max(1,Number(query.page)):1;
  const learnerPage=typeof query.learners==='string'&&/^\d{1,4}$/.test(query.learners)?Math.max(1,Number(query.learners)):1;
  const base='/dashboard/'+role+'/admissions';
  const client=await createClient();
  const superAdmin=role==='super-admin', student=role==='student';
  const invitations=superAdmin?await client.from('learning_invitations').select('id,email,invited_role,expires_at,claimed_at,revoked_at').order('created_at',{ascending:false}).order('id').range((page-1)*25,page*25):{data:[],error:null};
  const admissions=await client.from('learner_admissions').select('student_id,admitted_at').order('student_id').range(student?0:(learnerPage-1)*100,student?0:learnerPage*100);
  const learnerIds=(admissions.data??[]).slice(0,100).map(a=>a.student_id);
  const profiles=!student&&learnerIds.length?await client.from('profiles').select('id,display_name,account_status').in('id',learnerIds).order('id'):{data:[],error:null};
  const learners=(profiles.data??[]).filter(p=>p.account_status==='ACTIVE');
  const classes=!student?await client.from('classes').select('id,title,capacity').eq('manual_enrolment_allowed',true).order('id').limit(101):{data:[],error:null};
  const enrolments=!student?await client.from('enrolments').select('id,class_id,student_id,seat_no').order('created_at',{ascending:false}).limit(101):{data:[],error:null};
  const eligibleClasses=(classes.data??[]).slice(0,100);
  const cohortsResponse=!student?await client.from('classes').select('id,title,cohort_code,preferred_window').eq('programme_slug','special-breaking-barriers-2027').not('cohort_code','is',null).order('cohort_code'):{data:[],error:null};
  const placementResponse=!student&&learnerIds.length?await client.from('breaking_barriers_placements').select('student_id,class_id,revision,assigned_at').in('student_id',learnerIds):{data:[],error:null};
  const myPlacement=student?await client.rpc('my_breaking_barriers_placement'):{data:[],error:null};
  const cohorts=cohortsResponse.data??[];
  const placements=placementResponse.data??[];
  const placementMap=new Map(placements.map(p=>[p.student_id,p]));
  const unplaced=learners.filter(p=>!placementMap.has(p.id));
  const errored=invitations.error||admissions.error||profiles.error||classes.error||enrolments.error||cohortsResponse.error||placementResponse.error||myPlacement.error;
  return <div className="portal">
    <header className="portal-top"><Brand/><span className="portal-label">LEARNING / ADMISSIONS</span><Link className="btn secondary" href={'/dashboard/'+role}>BACK TO DASHBOARD</Link></header>
    <main id="main-content" className="portal-main learning-main grid-bg">
      <h1>Learning admissions.</h1>
      {notice&&<p role="status" className="portal-card">{notice}</p>}
      {errored?<section className="portal-card" role="alert"><h2>Admissions unavailable.</h2><Link href={base}>Try again</Link></section>:<>
        {student?<><section className="portal-card">
          <h2>{admissions.data?.length?'Learner access approved':'Claim approved access'}</h2>
          <p>Signed in as {result.account.email}. Your verified email must match the approval from HH.</p>
          <form action={claimInvitation} className="learning-form">
            <label>Access type<select name="role"><option value="STUDENT">Adult learner</option><option value="INSTRUCTOR">Tutor</option></select></label>
            <SubmitButton>CLAIM ACCESS</SubmitButton>
          </form>
          {!!admissions.data?.length&&<Link href="/dashboard/student/classes" className="btn secondary">MY CLASSES</Link>}
        </section>
        <section className="portal-card"><h2>Breaking Barriers 2027</h2>
          {myPlacement.data?.length?<><h3>{myPlacement.data[0].class_title}</h3><p>{myPlacement.data[0].preferred_window}</p><p>Group planned · pending verified enrolment. A placement alone does not reserve a paid seat or unlock lessons. QA membership approval grants access to the assigned cohort schedule.</p></>:<p>Waiting for a Super Admin to confirm your programme group.</p>}
        </section></>:<>
          {superAdmin&&<>
            <section className="portal-card">
              <h2>Approve an email</h2>
              <p>Adult learners and tutors only. Send the registration or login link privately. The recipient sets their own password and verifies their email in Supabase. Approval expires in seven days.</p>
              <form action={approveInvitation} className="learning-form">
                <label>Email<input name="email" type="email" maxLength={254} required /></label>
                <label>Access type<select name="role"><option value="STUDENT">Adult learner</option><option value="INSTRUCTOR">Tutor</option></select></label>
                <SubmitButton>APPROVE EMAIL</SubmitButton>
              </form>
            </section>
            <section className="portal-card"><h2>Approval history</h2>
              {!invitations.data?.length?<p>No approvals yet.</p>:<ul className="learning-sessions">{invitations.data.slice(0,25).map(i=><li key={i.id}><div><strong>{i.email}</strong><p>{i.invited_role} · {i.claimed_at?'Claimed':i.revoked_at?'Revoked':'Unclaimed'} · Expires {date(i.expires_at)}</p></div>
                {!i.claimed_at&&!i.revoked_at&&<form action={revokeInvitation}><input type="hidden" name="id" value={i.id}/><SubmitButton>REVOKE</SubmitButton></form>}</li>)}</ul>}
              <nav aria-label="Approval history pages" className="actions">{page>1&&<Link href={base+'?page='+(page-1)}>Previous</Link>}<span>Page {page}</span>{(invitations.data?.length??0)>25&&<Link href={base+'?page='+(page+1)}>Next</Link>}</nav>
            </section>
          </>}
          <section className="portal-card"><h2>Breaking Barriers — Group planning</h2>
            <p>Place verified adult learners into a cohort before tutors and billing are ready. Planning only: no paid enrolment, guaranteed seat or learning entitlement.</p>
            {!cohorts.length?<p>No Breaking Barriers cohorts found.</p>:<ul className="learning-sessions">{cohorts.map(c=><li key={c.id}><div><strong>{c.title}</strong><p>{c.preferred_window}</p></div><span>{placements.filter(p=>p.class_id===c.id).length} planned on this learner page</span></li>)}</ul>}
            {superAdmin&&cohorts.length>0&&<>{unplaced.length===0?<p>No unplaced approved active learners on this page.</p>:<form action={assignBreakingBarriersPlacement} className="learning-form">
              <input name="revision" type="hidden" value="0"/>
              <label>Approved learner<select name="studentId" required><option value="">Select learner</option>{unplaced.map(p=><option key={p.id} value={p.id}>{p.display_name||p.id}</option>)}</select></label>
              <label>Breaking Barriers group<select name="classId" required><option value="">Select group</option>{cohorts.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
              <SubmitButton>ASSIGN GROUP</SubmitButton>
            </form>}
            </>}
            <h3>Current placements</h3>
            {!placements.length?<p>No placements on this page.</p>:<ul className="learning-sessions">{placements.map(p=><li key={p.student_id}><div><strong>{learners.find(l=>l.id===p.student_id)?.display_name||'Inactive learner'}</strong><p>{cohorts.find(c=>c.id===p.class_id)?.title||'Cohort unavailable'} · Pending enrolment</p></div>
              {superAdmin&&learners.some(l=>l.id===p.student_id)&&<form action={assignBreakingBarriersPlacement} className="learning-form">
                <input type="hidden" name="revision" value={p.revision}/><input type="hidden" name="studentId" value={p.student_id}/>
                <label>Move group<select name="classId" defaultValue={p.class_id}>{cohorts.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
                <SubmitButton>SAVE GROUP</SubmitButton>
              </form>}</li>)}</ul>}
            <nav aria-label="Learner pages" className="actions">{learnerPage>1&&<Link href={base+'?learners='+(learnerPage-1)+'&page='+page}>Previous learners</Link>}<span>Learner page {learnerPage}</span>{(admissions.data?.length??0)>100&&<Link href={base+'?learners='+(learnerPage+1)+'&page='+page}>Next learners</Link>}</nav>
          </section>
          <section className="portal-card"><h2>Assign adult learner to class</h2>
            <p>Only approved adult learners and explicitly manual-access classes. This does not activate any paid membership.</p>
            {!learners.length||!eligibleClasses.length?<p>Complete a learner approval and create a manual-access Adult class first.</p>:<form action={enrolStudent} className="learning-form">
              <input type="hidden" name="route" value={role}/>
              <label>Learner<select name="studentId" required>{learners.map(p=><option key={p.id} value={p.id}>{p.display_name||p.id}</option>)}</select></label>
              <label>Class<select name="classId" required>{eligibleClasses.map(c=><option key={c.id} value={c.id}>{c.title} · capacity {c.capacity}</option>)}</select></label>
              <SubmitButton>ENROL LEARNER</SubmitButton>
            </form>}
            {(admissions.data?.length??0)>100||(classes.data?.length??0)>100?<p>Showing up to 100 learners per page and 100 manual-access class options.</p>:null}
          </section>
          <section className="portal-card"><h2>Recent enrolments</h2>
            {!enrolments.data?.length?<p>No enrolments yet.</p>:<ul className="learning-sessions">{enrolments.data.slice(0,100).map(e=><li key={e.id}><span>{eligibleClasses.find(c=>c.id===e.class_id)?.title||e.class_id}</span><span>{learners.find(p=>p.id===e.student_id)?.display_name||e.student_id} · Seat {e.seat_no}</span></li>)}</ul>}
            {(enrolments.data?.length??0)>100&&<p>Showing the latest 100 enrolments.</p>}
          </section>
        </>}
      </>}
    </main>
  </div>;
}
