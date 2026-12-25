import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { Brand } from '@/components/brand';
import { readAccount } from '@/lib/auth/account';
import { hasRoute } from '@/lib/auth/policy';
import { isAdminRoute } from '@/lib/admin/policy';
import { onboardingEnabled } from '@/lib/onboarding/config';
import { learningEnabled } from '@/lib/learning/config';
import { learningRoute } from '@/lib/learning/policy';
import { createClient } from '@/lib/supabase/server';
import { createClass, createSession } from './actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Classes and sessions', robots: { index: false, follow: false } };
const notices: Record<string, string> = {
  'class-saved': 'Class created.', 'session-saved': 'Session scheduled.',
  invalid: 'Check your class or session details.', failed: 'Unable to save. Check the details or try again.',
};
const malaysia = new Intl.DateTimeFormat('en-MY', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kuala_Lumpur' });
const displayDate = (value: string) => malaysia.format(new Date(value));

export default async function ClassesPage({ params, searchParams }: {
  params: Promise<{role: string}>;
  searchParams: Promise<{notice?: string; page?: string}>;
}) {
  const {role} = await params;
  if (!learningEnabled() || !(learningRoute(role) || (onboardingEnabled() && role==='student'))) notFound();
  const result = await readAccount();
  if (result.status === 'signed-out') redirect('/login');
  if (result.status !== 'active' || !hasRoute(result.account.roles, role)) notFound();
  const admin = isAdminRoute(role);
  const query = await searchParams;
  const notice = typeof query.notice === 'string' && Object.hasOwn(notices, query.notice) ? notices[query.notice] : null;
  const page = typeof query.page === 'string' && /^\d{1,4}$/.test(query.page) ? Math.max(1, Number(query.page)) : 1;
  const base = '/dashboard/' + role + '/classes';
  const client = await createClient();
  const classesResponse = await client.from('classes').select('id,title,programme_slug,instructor_id,capacity').order('created_at', {ascending:false}).order('id').range((page-1)*25, page*25);
  const classes = (classesResponse.data ?? []).slice(0,25);
  const more = (classesResponse.data?.length ?? 0) > 25;
  const ids = classes.map(c => c.id);
  const sessionsResponse = ids.length
    ? await client.from('sessions').select('id,class_id,title,starts_at,ends_at').in('class_id', ids).order('starts_at').order('id').limit(251)
    : { data: [], error: null };
  const sessions = (sessionsResponse.data ?? []).slice(0,250);
  const programsResponse = admin ? await client.from('programmes').select('slug,name').order('slug') : { data:[], error:null };
  const instructorsResponse = admin ? await client.from('user_roles').select('user_id').eq('role','INSTRUCTOR').order('user_id').limit(101) : { data:[], error:null };
  const instructorIds = (instructorsResponse.data ?? []).slice(0,100).map(row => row.user_id);
  const instructorResponse = instructorIds.length
    ? await client.from('profiles').select('id,display_name').in('id', instructorIds).eq('account_status','ACTIVE').order('id')
    : { data:[], error:null };
  const options = instructorResponse.data ?? [];
  const error = classesResponse.error || sessionsResponse.error || programsResponse.error || instructorsResponse.error || instructorResponse.error;
  return <div className="portal">
    <header className="portal-top"><Brand/><span className="portal-label">LEARNING / CLASSES</span><Link className="btn secondary" href={'/dashboard/'+role}>BACK TO DASHBOARD</Link></header>
    <main id="main-content" className="portal-main grid-bg learning-main">
      <p className="eyebrow">{admin ? 'Management workspace' : role==='student' ? 'My enrolled classes' : 'Assigned classes'}</p>
      <h1>Classes &amp; sessions.</h1>
      <p className="lead">Private schedule · Malaysia time (UTC+8)</p>
      {notice && <p role="status" className="portal-card">{notice}</p>}
      {error ? <section role="alert" className="portal-card"><h2>Schedule unavailable.</h2><p>Unable to retrieve the database records. <Link href={base}>Try again</Link>.</p></section> : <>
        {admin && <div className="learning-forms">
          <section className="portal-card"><h2>Create class</h2>
            {!options.length ? <p>No active instructor accounts available. Assign an instructor role through the approved account workflow first.</p> :
              <form className="learning-form" action={createClass}>
                <input type="hidden" name="route" value={role}/>
                <label>Class title<input name="title" required maxLength={120}/></label>
                <label>Programme<select name="programme" required>{(programsResponse.data ?? []).map(p=><option key={p.slug} value={p.slug}>{p.name}</option>)}</select></label>
                <label>Tutor<select name="instructor" required><option value="">Select tutor</option>{options.map(p=><option key={p.id} value={p.id}>{p.display_name || p.id}</option>)}</select></label>
                {(instructorsResponse.data?.length ?? 0) > 100 && <p>Showing the first 100 instructor assignments.</p>}
                <label>Capacity<input name="capacity" type="number" min={1} max={500} required/></label>
                {onboardingEnabled()&&<label><span><input type="checkbox" name="manual" value="yes" style={{width:'auto'}}/> Allow manual unpaid Adult enrolment (no paid entitlement)</span></label>}
                <button className="btn primary" type="submit">CREATE CLASS</button>
              </form>}
          </section>
          <section className="portal-card"><h2>Schedule session</h2>
            {!classes.length ? <p>Create a class before scheduling a session.</p> : <form className="learning-form" action={createSession}>
              <input type="hidden" name="route" value={role}/>
              <label>Class<select name="classId" required>{classes.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
              <label>Session title<input name="title" required maxLength={120}/></label>
              <label>Start (MYT)<input name="start" type="datetime-local" required/></label>
              <label>End (MYT)<input name="end" type="datetime-local" required/></label>
              <button className="btn primary" type="submit">SCHEDULE SESSION</button>
            </form>}
          </section>
        </div>}
        {!classes.length ? <section className="portal-card"><h2>No classes yet.</h2><p>{admin ? 'Create your first class when a verified tutor is available.' : 'Classes assigned to you will appear here.'}</p></section> :
          <div className="learning-list">
            {classes.map(c=><section className="portal-card" key={c.id}>
              <div className="learning-card-heading"><div><p className="eyebrow">{c.programme_slug}</p><h2>{c.title}</h2></div><span>Capacity: {c.capacity}</span></div>
              {admin && <p>Tutor: {options.find(p=>p.id===c.instructor_id)?.display_name || c.instructor_id}</p>}
              <ul className="learning-sessions">{sessions.filter(s=>s.class_id===c.id).map(s=><li key={s.id}><strong>{s.title}</strong><span>{displayDate(s.starts_at)} — {displayDate(s.ends_at)}</span></li>)}</ul>
              {!sessions.some(s=>s.class_id===c.id) && <p>No sessions listed.</p>}
            </section>)}
          </div>}
        {(sessionsResponse.data?.length ?? 0) > 250 && <p>Showing the first 250 sessions for this class page.</p>}
        <nav aria-label="Class pages" className="actions">{page > 1 && <Link className="btn secondary" href={base+'?page='+(page-1)}>Previous</Link>}<span>Page {page}</span>{more && <Link className="btn secondary" href={base+'?page='+(page+1)}>Next</Link>}</nav>
      </>}
    </main>
  </div>;
}
