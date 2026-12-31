import { adminFinanceDocuments, financeTotals } from './stripe/finance-records';
import { stripeWebhookEnabled } from '@/lib/billing/stripe-live';
import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { Brand } from '@/components/brand';
import { readAccount } from '@/lib/auth/account';
import {
  hasRoute,
  roleRoutes,
  roleLabels,
} from '@/lib/auth/policy';
import { signOut } from '@/app/auth/actions';
import { AdminWorkspace } from '@/components/admin-workspace';
import { managementEnabled } from '@/lib/admin/config';
import {
  isAdminRoute,
  parseSection,
} from '@/lib/admin/policy';
import { trackingEnabled } from '@/lib/tracking/config';
import { trackingRoute } from '@/lib/tracking/policy';
import { onboardingEnabled } from '@/lib/onboarding/config';
import { admissionsRoute } from '@/lib/onboarding/policy';
import { learningEnabled, programmeDraftsEnabled, learningWorkspaceEnabled } from '@/lib/learning/config';
import { learningRoute } from '@/lib/learning/policy';
import { billingEnabled, billingRoute, manualPaymentSurfaceEnabled } from '@/lib/billing/config';
import { rolePreviews } from '@/lib/dashboard-previews';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Account dashboard',
  robots: {
    index: false,
    follow: false,
  },
};


type InstructorClass = { id:string; title:string; instructor_id:string|null; trainer_assistant_id:string|null; capacity:number };
type InstructorLesson = { id:string; class_id:string; title:string; starts_at:string; ends_at:string; lesson_instructor_id:string|null;lesson_assistant_id:string|null };
type InstructorStudent = { student_id:string; display_name:string|null };

async function InstructorOverview({ accountId }: { accountId:string }) {
  const client = await createClient();
  const assigned = await client.from('classes').select('id,title,instructor_id,trainer_assistant_id,capacity')
    .order('title');
  if (assigned.error) return <section className="portal-card wide"><h2>Teaching overview</h2><p>Assigned classes could not be loaded. Please try again.</p></section>;
  const classes = (assigned.data ?? []) as unknown as InstructorClass[];
  const ids = classes.map(c => c.id);
  const upcoming = ids.length ? await (client as any).from('sessions').select('id,class_id,title,starts_at,ends_at,lesson_instructor_id,lesson_assistant_id')
    .in('class_id',ids).is('cancelled_at',null).gte('starts_at',new Date().toISOString()).order('starts_at').limit(250) : null;
  const lessons = ((upcoming?.data ?? []) as InstructorLesson[]).filter(s=>{const c=classes.find(c=>c.id===s.class_id);return s.lesson_instructor_id?[s.lesson_instructor_id,s.lesson_assistant_id].includes(accountId):[c?.instructor_id,c?.trainer_assistant_id].includes(accountId);}).slice(0,20);
  const rosterResult=await (client as any).rpc('class_assignment_roster');
  const rosterRows=(rosterResult.data??[]) as (InstructorStudent & {class_id:string})[];
  const rosters=classes.filter(c=>c.instructor_id===accountId||c.trainer_assistant_id===accountId||lessons.some(s=>s.class_id===c.id)).map(c=>({...c,students:rosterRows.filter(r=>r.class_id===c.id),unavailable:!!rosterResult.error}));
  const format = (value:string) => new Intl.DateTimeFormat('en-MY',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kuala_Lumpur'}).format(new Date(value));
  return <section className="portal-card wide" aria-label="Teaching overview">
    <p className="eyebrow">TEACHING OVERVIEW</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,280px),1fr))',gap:'1rem'}}>
      <div className="portal-card" style={{minWidth:0,margin:0}}>
        <h2>Upcoming lessons</h2>
        {upcoming?.error ? <p>Schedule unavailable. Please try again.</p> : !lessons.length ? <p>No upcoming assigned lessons.</p> : lessons.map(s => <div key={s.id} style={{borderTop:'1px solid #333',padding:'0.8rem 0'}}>
          <strong>{s.title}</strong><p>{classes.find(c=>c.id===s.class_id)?.title} · {format(s.starts_at)} MYT · {s.lesson_instructor_id===accountId||(!s.lesson_instructor_id&&classes.find(c=>c.id===s.class_id)?.instructor_id===accountId)?'Instructor':'Trainer Assistant'}</p>
        </div>)}
        <Link className="btn secondary" href="/dashboard/instructor/classes">View schedule</Link>
      </div>
      <div className="portal-card" style={{minWidth:0,margin:0}}>
        <h2>Assigned students</h2>
        {!rosters.length ? <p>No classes assigned.</p> : rosters.map(c => <details key={c.id} style={{borderTop:'1px solid #333',padding:'0.8rem 0'}}>
          <summary style={{cursor:'pointer',overflowWrap:'anywhere'}}>{c.title} · {c.instructor_id===accountId?'Cohort instructor':c.trainer_assistant_id===accountId?'Cohort assistant':'Lesson staff'}{!c.unavailable ? ` · ${c.students.length} / ${c.capacity} enrolled` : ''}</summary>
          {c.unavailable ? <p>Roster access unavailable for this assignment.</p> : !c.students.length ? <p>No enrolled students yet.</p> : <ul>{c.students.map(s=><li key={s.student_id}>{s.display_name?.trim() || 'Name not set'}</li>)}</ul>}
        </details>)}
      </div>
    </div>
  </section>;
}

async function MonthlySales(){
 try{
  const data=financeTotals(await adminFinanceDocuments());
  const money=(sen:number)=>new Intl.NumberFormat('en-MY',{style:'currency',currency:'MYR'}).format(sen/100);
  const monthLabel=new Intl.DateTimeFormat('en-MY',{year:'numeric',month:'long',timeZone:'Asia/Kuala_Lumpur'}).format(new Date());
  return <section className="portal-card wide" aria-label="Monthly sales" style={{marginBottom:20}}><p className="eyebrow">FINANCE / {monthLabel.toUpperCase()} (MYT)</p><h2>Total sales this month</h2><strong style={{fontSize:'clamp(2rem,5vw,3.6rem)',color:'#83c79e'}}>{money(data.total)}</strong><p>{data.count} dated paid transactions · gross recorded receipts, before Stripe fees</p><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,180px),1fr))',gap:12}}>{[['Stripe',money(data.stripe)],['Manual transfers',money(data.manual)],['Recorded for this billing month',money(data.billingMonth)],['Manual payments without dates',money(data.undated)]].map(([label,value])=><div key={label} style={{border:'1px solid #333',padding:14,minWidth:0}}><small>{label}</small><div style={{fontSize:20,fontWeight:700,marginTop:8}}>{value}</div></div>)}</div>{data.undatedCount>0&&<p style={{fontSize:13,color:'#aaa'}}>{data.undatedCount} recorded payments have no receipt date. They are excluded from monthly cash sales and still appear in Invoice &amp; Receipt. Billing-month totals are separate from cash received this month.</p>}<Link className="btn secondary" href="/dashboard/super-admin/stripe?view=documents">VIEW INVOICES &amp; RECEIPTS</Link></section>;
 }catch{return <section className="portal-card wide"><h2>Total sales this month</h2><p role="alert">Finance records unavailable. No incomplete total is displayed.</p></section>;}
}
export default async function DashboardRole({
  params,
  searchParams,
}: {
  params: Promise<{ role: string }>;
  searchParams: Promise<
    Record<string, string | string[] | undefined>
  >;
}) {
  const { role: route } = await params;
  const result = await readAccount();

  if (result.status === 'disabled') notFound();

  if (result.status === 'signed-out') {
    redirect('/login');
  }

  if (result.status !== 'active') {
    redirect('/login?notice=' + result.status);
  }

  const { account } = result;

  if (!hasRoute(account.roles, route)) {
    notFound();
  }

  const role = account.roles.find(
    (r) => roleRoutes[r] === route
  )!;

  const config = rolePreviews[roleRoutes[role]];
  // Role is read from protected user_roles and checked above, never user metadata.
  // Foundation is the entry designation, not assessed attainment.
  const workspaceEnabled = await learningWorkspaceEnabled();
  const isLearner = role === 'STUDENT';
  const rankResult = isLearner && workspaceEnabled ? await (await createClient()).rpc('my_learning_rank') : null;
  const rank = isLearner ? (rankResult?.error ? 'Unavailable' : rankResult?.data ?? 'Foundation') : roleLabels[role];
  const displayName = account.profile.display_name?.trim() || 'Your profile';
  const date = new Date(account.profile.created_at);
  const joined = Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('en-MY', {
        dateStyle: 'medium', timeZone: 'Asia/Kuala_Lumpur',
      }).format(date)
    : 'Unavailable';
  const query = await searchParams;
  const section = parseSection(query.section);

  const management =
    managementEnabled() && isAdminRoute(route);

  if (!section || (section !== 'overview' && !management)) {
    notFound();
  }

  return (
    <div className="portal">
      <header className="portal-top">
        <Brand />

        <span className="portal-label">
          {roleLabels[role].toUpperCase()} / ACCOUNT
        </span>

        <form action={signOut}>
          <button className="btn secondary" type="submit">
            SIGN OUT
          </button>
        </form>
      </header>

      <div className="portal-layout">
        <aside className="portal-side">
          <p className="eyebrow">YOUR WORKSPACES</p>

          <nav
            className="role-links"
            aria-label="Assigned workspaces"
          >
            {account.roles.map((r) => (
              <Link
                key={r}
                href={'/dashboard/' + roleRoutes[r]}
                aria-current={r === role ? 'page' : undefined}
              >
                {roleLabels[r]}
                <span>→</span>
              </Link>
            ))}
          </nav>

          <p className="eyebrow">NAVIGATION</p>

          <nav
            className="portal-menu"
            aria-label="Account navigation"
          >
            <Link
              href={'/dashboard/' + route}
              aria-current={
                section === 'overview' ? 'page' : undefined
              }
            >
              Overview<span>›</span>
            </Link>

            {management &&
              (
                [
                  ['pricing', 'Pricing'],
                  ['accounts', 'Accounts'],
                  ['audit', 'Price audit'],
                ] as const
              ).map(([key, label]) => (
                <Link
                  key={key}
                  href={
                    '/dashboard/' + route + '?section=' + key
                  }
                  aria-current={
                    section === key ? 'page' : undefined
                  }
                >
                  {label}<span>›</span>
                </Link>
              ))}

            {management && route==='super-admin' && programmeDraftsEnabled() && <Link href='/dashboard/super-admin/programmes'>Programmes<span>›</span></Link>}
            {learningEnabled() && (learningRoute(route) || (onboardingEnabled() && route==='student')) && <Link href={'/dashboard/' + route + '/classes'}>Classes &amp; sessions<span>›</span></Link>}
            {onboardingEnabled() && admissionsRoute(route) && <Link href={'/dashboard/' + route + '/admissions'}>Learning admissions<span>›</span></Link>}
            {workspaceEnabled && <Link href={'/dashboard/'+route+'/learning'}>{route==='guardian'?'Linked learners':'Syllabus & resources'}<span>›</span></Link>}
            {workspaceEnabled && route!=='guardian' && <Link href={'/dashboard/'+route+'/labs'}>Cyber Lab<span>›</span></Link>}
            {workspaceEnabled && <Link href={'/dashboard/'+route+'/assessments'}>Assessments & certificates<span>›</span></Link>}
            {workspaceEnabled && route!=='guardian' && <Link href={'/dashboard/'+route+'/events'}>Events & CTF<span>›</span></Link>}
            {workspaceEnabled && <Link href={'/dashboard/'+route+'/notifications'}>Notifications<span>›</span></Link>}
            {workspaceEnabled && ['super-admin','admin'].includes(route) && <Link href={'/dashboard/'+route+'/reports'}>Reports & analytics<span>›</span></Link>}
            {trackingEnabled() && trackingRoute(route) && <Link href={'/dashboard/' + route + '/tracking'}>Attendance &amp; progress<span>›</span></Link>}
            {stripeWebhookEnabled() && billingRoute(route) && <Link href={'/dashboard/'+route+'/stripe'}>Stripe payments<span>›</span></Link>}
            {billingEnabled() && billingRoute(route) && <Link href={'/dashboard/'+route+'/payments'}>Payments &amp; invoices<span>›</span></Link>}
            {manualPaymentSurfaceEnabled() && billingRoute(route) && <Link href={'/dashboard/'+route+'/reconciliation'}>Recorded payments<span>›</span></Link>}
            <Link href="/">
              Public website<span>↗</span>
            </Link>
          </nav>
        </aside>

        <main
          id="main-content"
          className="portal-main grid-bg"
        >
          <p className="eyebrow">
            {roleLabels[role].toUpperCase()} /{' '}
            {section.toUpperCase()}
          </p>

          {section === 'overview' ? (
            <>
              <h1>{config.heading}</h1>

              <p className="lead">
                Signed in to your authorised HH workspace.
              </p>

              {role==='SUPER_ADMIN'&&<MonthlySales/>}
              <section className="hh-profile" aria-labelledby="hh-profile-name">
                <div className="hh-profile-identity">
                  <div className="hh-profile-header">
                    <span>HACKTIVIST HAVEN / PROFILE</span>
                    <span className="hh-profile-status">
                      <span aria-hidden="true" />
                      {account.profile.account_status}
                    </span>
                  </div>
                  <div className="hh-profile-person">
                    <div className="hh-profile-emblem" aria-hidden="true">
                      <Image src="/brand/hh.png" alt="" width={96} height={89} />
                    </div>
                    <div className="hh-profile-name">
                      <h2 id="hh-profile-name">{displayName}</h2>
                      <span className="hh-profile-email">{account.email}</span>
                      <span className="hh-profile-role">{roleLabels[role]}</span>
                    </div>
                  </div>
                  <dl className="hh-profile-meta">
                    <div>
                      <dt>Member since (MYT)</dt>
                      <dd>{joined}</dd>
                    </div>
                    <div>
                      <dt>Assigned roles</dt>
                      <dd>{account.roles.map((r) => roleLabels[r]).join(', ')}</dd>
                    </div>
                  </dl>
                </div>
                <div className="hh-profile-rank">
                  <p className="hh-profile-rank-label">{isLearner ? 'LEARNING RANK' : 'ROLE DESIGNATION'}</p>
                  <div className="hh-profile-rank-mark" aria-hidden="true">
                    <span /><span /><span />
                  </div>
                  <h3>{rank}</h3>
                  <p className="hh-profile-rank-note">
                    {isLearner
                      ? 'Learning tier based on valid class certificates. Not an external accreditation.'
                      : 'Based on your verified workspace permissions.'}
                  </p>
                </div>
              </section>

              {role === 'INSTRUCTOR' ? <InstructorOverview accountId={account.id} /> : <section className="portal-card wide">
                <p className="eyebrow">WORKSPACE STATUS</p>

                <h2>Account access active.</h2>

                <p>
                  Your profile and roles are read from the
                  database. {billingEnabled()&&billingRoute(route)?'QA billing and membership history are available.':stripeWebhookEnabled()&&billingRoute(route)?'Live Stripe payments and records are available.':'Billing is not yet available.'} {learningEnabled() ? 'The learning schedule is enabled for review.' : 'Learning modules remain disabled.'}{' '}

                  {management
                    ? 'Pricing, accounts and price audit are available for review.'
                    : 'Management modules remain disabled.'}
                </p>
              </section>}
            </>
          ) : (
            <AdminWorkspace
              route={route}
              section={section}
              pageValue={query.page}
              notice={query.notice}
            />
          )}
        </main>
      </div>
    </div>
  );
}
