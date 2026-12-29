import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Brand } from '@/components/brand';
import { readAccount } from '@/lib/auth/account';
import { hasRoute, roleRoutes, roleLabels } from '@/lib/auth/policy';
import { signOut } from '@/app/auth/actions';
import { managementEnabled } from '@/lib/admin/config';
import { isAdminRoute } from '@/lib/admin/policy';
import { trackingEnabled } from '@/lib/tracking/config';
import { trackingRoute } from '@/lib/tracking/policy';
import { onboardingEnabled } from '@/lib/onboarding/config';
import { admissionsRoute } from '@/lib/onboarding/policy';
import { learningEnabled, programmeDraftsEnabled, learningWorkspaceEnabled } from '@/lib/learning/config';
import { learningRoute } from '@/lib/learning/policy';
import { billingEnabled, billingRoute, manualPaymentSurfaceEnabled } from '@/lib/billing/config';
import { stripeWebhookEnabled } from '@/lib/billing/stripe-live';

export const dynamic = 'force-dynamic';

// Individual pages retain their existing authorization and database RLS checks.
export default async function DashboardLayout({children, params}: {
  children: React.ReactNode; params: Promise<{role: string}>;
}) {
  const {role: route} = await params;
  const result = await readAccount();
  if (result.status === 'disabled') notFound();
  if (result.status === 'signed-out') redirect('/login');
  if (result.status !== 'active') redirect('/login?notice=' + result.status);
  const {account} = result;
  if (!hasRoute(account.roles, route)) notFound();
  const role = account.roles.find(r => roleRoutes[r] === route)!;
  const workspaceEnabled = await learningWorkspaceEnabled();
  const management = managementEnabled() && isAdminRoute(route);
  const base = '/dashboard/' + route;
  return <div className="portal hh-dashboard-shell">
    <style>{`
      .hh-dashboard-shell > .portal-top { position: sticky; top: 0; z-index: 20; }
      .hh-dashboard-shell > .portal-layout { min-height: calc(100dvh - 75px); }
      .hh-dashboard-shell > .portal-layout > .portal-side { min-width: 0; }
      .hh-dashboard-content { min-width: 0; }
      .hh-dashboard-content > .portal { min-height: 0; min-width: 0; }
      .hh-dashboard-content > .portal > .portal-top { display: none; }
      .hh-dashboard-content > .portal > .portal-layout { display: block; min-height: 0; }
      .hh-dashboard-content > .portal > .portal-layout > .portal-side { display: none; }
      .hh-dashboard-content .portal-main { width: 100%; min-width: 0; }
      .hh-dashboard-content .learning-main { max-width: 1280px; }
      @media (min-width: 821px) {
        .hh-dashboard-shell > .portal-layout > .portal-side { position: sticky; top: 75px; align-self: start; max-height: calc(100dvh - 75px); overflow-y: auto; }
      }
      @media (max-width: 820px) {
        .hh-dashboard-shell > .portal-top { position: static; }
        .hh-dashboard-shell > .portal-layout > .portal-side { padding: 12px 16px; }
        .hh-dashboard-shell > .portal-layout > .portal-side .portal-menu,
        .hh-dashboard-shell > .portal-layout > .portal-side .role-links { display: flex; flex-flow: row nowrap; overflow-x: auto; }
        .hh-dashboard-shell > .portal-layout > .portal-side a { flex: 0 0 auto; }
        .hh-dashboard-content .portal-main { padding-inline: 16px; }
      }
    `}</style>
    <header className="portal-top"><Brand/><span className="portal-label">{roleLabels[role].toUpperCase()} / ACCOUNT</span><form action={signOut}><button type="submit" className="btn secondary">SIGN OUT</button></form></header>
    <div className="portal-layout">
      <aside className="portal-side">
        <p className="eyebrow">YOUR WORKSPACES</p>
        <nav className="role-links" aria-label="Assigned workspaces">
          {account.roles.map(r => <Link key={r} href={'/dashboard/'+roleRoutes[r]} aria-current={r===role?'page':undefined}>{roleLabels[r]}<span>→</span></Link>)}
        </nav>
        <p className="eyebrow">NAVIGATION</p>
        <nav className="portal-menu" aria-label="Account navigation">
          <Link href={base}>Overview<span>›</span></Link>
          {management && ([['pricing','Pricing'],['accounts','Accounts'],['audit','Price audit']] as const).map(([key,label]) => <Link key={key} href={base+'?section='+key}>{label}<span>›</span></Link>)}
          {management && route==='super-admin' && programmeDraftsEnabled() && <Link href={base+'/programmes'}>Programmes<span>›</span></Link>}
          {learningEnabled() && (learningRoute(route) || (onboardingEnabled() && route==='student')) && <Link href={base+'/classes'}>Classes &amp; sessions<span>›</span></Link>}
          {onboardingEnabled() && admissionsRoute(route) && <Link href={base+'/admissions'}>Learning admissions<span>›</span></Link>}
          {workspaceEnabled && <Link href={base+'/learning'}>{route==='guardian'?'Linked learners':'Syllabus & resources'}<span>›</span></Link>}
          {workspaceEnabled && route!=='guardian' && <Link href={base+'/labs'}>Cyber Lab<span>›</span></Link>}
          {workspaceEnabled && <Link href={base+'/assessments'}>Assessments & certificates<span>›</span></Link>}
          {workspaceEnabled && route!=='guardian' && <Link href={base+'/events'}>Events & CTF<span>›</span></Link>}
          {workspaceEnabled && <Link href={base+'/notifications'}>Notifications<span>›</span></Link>}
          {workspaceEnabled && ['super-admin','admin'].includes(route) && <Link href={base+'/reports'}>Reports & analytics<span>›</span></Link>}
          {trackingEnabled() && trackingRoute(route) && <Link href={base+'/tracking'}>Attendance &amp; progress<span>›</span></Link>}
          {stripeWebhookEnabled() && billingRoute(route) && <Link href={base+'/stripe'}>Stripe payments<span>›</span></Link>}
          {billingEnabled() && billingRoute(route) && <Link href={base+'/payments'}>Payments &amp; invoices<span>›</span></Link>}
          {manualPaymentSurfaceEnabled() && billingRoute(route) && <Link href={base+'/reconciliation'}>Recorded payments<span>›</span></Link>}
          <Link href="/">Public website<span>↗</span></Link>
        </nav>
      </aside>
      <div className="hh-dashboard-content">{children}</div>
    </div>
  </div>;
}
