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
}: {
  params: Promise<{ role: string }>;
}) {
  const { role: route } = await params;

  const result = await readAccount();

  if (result.status === 'disabled') {
    notFound();
  }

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
    r => roleRoutes[r] === route
  )!;

  const config = rolePreviews[roleRoutes[role]];

  return (
    <div className="portal">

      <header className="portal-top">
        <Brand />

        <span className="portal-label">
          {roleLabels[role].toUpperCase()} / ACCOUNT
        </span>

        <form action={signOut}>
          <button
            className="btn secondary"
            type="submit"
          >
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
            {account.roles.map(r => (
              <Link
                key={r}
                href={'/dashboard/' + roleRoutes[r]}
                aria-current={
                  r === role ? 'page' : undefined
                }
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
              aria-current="page"
            >
              Overview
              <span>›</span>
            </Link>

            <Link href="/">
              Public website
              <span>↗</span>
            </Link>
          </nav>

        </aside>

        <main
          id="main-content"
          className="portal-main grid-bg"
        >

          <p className="eyebrow">
            {roleLabels[role].toUpperCase()} / OVERVIEW
          </p>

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
                    .map(r => roleLabels[r])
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
              database. Learning, billing and management
              modules are not yet available.
            </p>

          </section>

        </main>

      </div>

    </div>
  );
}
