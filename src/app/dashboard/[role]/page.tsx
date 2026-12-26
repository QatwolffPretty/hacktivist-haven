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

              <section className="portal-card wide">
                <p className="eyebrow">WORKSPACE STATUS</p>

                <h2>Account access active.</h2>

                <p>
                  Your profile and roles are read from the
                  database. {billingEnabled()&&billingRoute(route)?'QA billing and membership history are available.':'Billing is not yet available.'} {learningEnabled() ? 'The learning schedule is enabled for review.' : 'Learning modules remain disabled.'}{' '}

                  {management
                    ? 'Pricing, accounts and price audit are available for review.'
                    : 'Management modules remain disabled.'}
                </p>
              </section>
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
