import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';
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
import { learningEnabled, programmeDraftsEnabled } from '@/lib/learning/config';
import { learningRoute } from '@/lib/learning/policy';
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
            {trackingEnabled() && trackingRoute(route) && <Link href={'/dashboard/' + route + '/tracking'}>Attendance &amp; progress<span>›</span></Link>}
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

              <section className="portal-card account-panel">
                <p className="eyebrow">ACCOUNT</p>

                <h2>
                  {account.profile.display_name ||
                    'Your profile'}
                </h2>

                <dl className="account-details">
                  <div>
                    <dt>Verified email</dt>
                    <dd>{account.email}</dd>
                  </div>

                  <div>
                    <dt>Account status</dt>
                    <dd>{account.profile.account_status}</dd>
                  </div>

                  <div>
                    <dt>Assigned roles</dt>
                    <dd>
                      {account.roles
                        .map((r) => roleLabels[r])
                        .join(', ')}
                    </dd>
                  </div>
                </dl>
              </section>

              <section className="portal-card wide">
                <p className="eyebrow">WORKSPACE STATUS</p>

                <h2>Account access active.</h2>

                <p>
                  Your profile and roles are read from the
                  database. Billing is not yet available. {learningEnabled() ? 'The learning schedule is enabled for review.' : 'Learning modules remain disabled.'}{' '}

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
