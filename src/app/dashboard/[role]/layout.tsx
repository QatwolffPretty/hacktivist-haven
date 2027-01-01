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
  const classes = learningEnabled() && (learningRoute(route) || (onboardingEnabled() && route==='student'));
  const admissions = onboardingEnabled() && admissionsRoute(route);
  const programmes = management && route==='super-admin' && programmeDraftsEnabled();
  const tracking = trackingEnabled() && trackingRoute(route);
  const stripe = stripeWebhookEnabled() && billingRoute(route);
  const payments = billingEnabled() && billingRoute(route);
  const reconciliation = manualPaymentSurfaceEnabled() && billingRoute(route);
  const reports = workspaceEnabled && ['super-admin','admin'].includes(route);
  const groups = [
    { label:'Finance', items:[
      route==='tutor' && {href:base+'/payroll',label:'My Salary'},
      route==='tutor' && {href:base+'/payroll?view=history',label:'Payment History'},
      route==='tutor' && {href:base+'/payroll?view=statement',label:'Salary Statements'},
      management && {href:base+'?section=pricing',label:'Pricing'},
      management && {href:base+'?section=audit',label:'Price audit'},
      stripe && {href:base+'/stripe',label:'Stripe payments'},
      stripe && ['student','super-admin'].includes(route) && {href:base+'/stripe?view=documents',label:'Invoice & Receipt'},
      route==='super-admin' && {href:base+'/manual-transfer',label:'Manual Transfer'}, route==='super-admin' && {href:base+'/payroll',label:'Payroll'},
      payments && {href:base+'/payments',label:'Payments & invoices'},
      reconciliation && {href:base+'/reconciliation',label:'Recorded payments'},
    ]},
    { label:'Merchandise', items:[
      route==='super-admin' && {href:base+'/merchandise',label:'Store overview'},
      route==='super-admin' && {href:base+'/merchandise?view=products',label:'Products & inventory'},
      route==='super-admin' && {href:base+'/merchandise?view=orders',label:'Customer orders'},
      route==='super-admin' && {href:base+'/merchandise?view=settings',label:'Shipping & settings'},
    ]},
    { label:'Education', items:[
      programmes && {href:base+'/programmes',label:'Programmes'},
      classes && {href:base+'/classes',label:'Classes & lessons'},
      admissions && {href:base+'/admissions',label:'Learning admissions'},
      workspaceEnabled && {href:base+'/learning',label:route==='guardian'?'Linked learners':'Syllabus & resources'},
      workspaceEnabled && {href:base+'/assessments',label:'Assessments & certificates'},
      tracking && {href:base+'/tracking',label:'Attendance & progress'},
    ]},
    { label:'Cyber activities', items:[
      workspaceEnabled && route!=='guardian' && {href:base+'/labs',label:'Cyber Lab'},
      workspaceEnabled && route!=='guardian' && {href:base+'/events',label:'Events & CTF'},
    ]},
    { label:'Administration', items:[
      route==='super-admin' && {href:base+'/leadership',label:'Leadership & Founder Profile'},
      management && {href:base+'?section=accounts',label:'Accounts'},
      workspaceEnabled && {href:base+'/notifications',label:'Notifications'},
      reports && {href:base+'/reports',label:'Reports & analytics'},
    ]},
  ];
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
      .hh-dashboard-shell .portal-menu { display: grid; gap: 3px; overflow: visible; }
      .hh-dashboard-shell .hh-nav-group { min-width: 0; }
      .hh-dashboard-shell .hh-nav-group summary { list-style: none; display: flex; align-items: center; justify-content: space-between; gap: 8px; cursor: pointer; padding: 10px 12px; font: 600 12px/1.45 var(--mono); color: #ddd; border-left: 2px solid transparent; }
      .hh-dashboard-shell .hh-nav-group summary::-webkit-details-marker { display: none; }
      .hh-dashboard-shell .hh-nav-group summary::after { content: '›'; color: #999; font-size: 17px; line-height: 1; transition: transform .15s ease; }
      .hh-dashboard-shell .hh-nav-group[open] summary::after { transform: rotate(90deg); color: #ff5156; }
      .hh-dashboard-shell .hh-nav-group[open] summary, .hh-dashboard-shell .hh-nav-group summary:hover { color: #fff; background: #201011; border-left-color: var(--red); }
      .hh-dashboard-shell .hh-nav-items { display: grid; margin: 3px 0 6px 14px; padding-left: 4px; border-left: 1px solid #343434; }
      .hh-dashboard-shell .hh-nav-items a { padding: 8px 10px; font-size: 11px; white-space: normal; }
      .hh-dashboard-content .portal-card:has(> form.learning-form):not(.wide) { max-width: 880px; }
      .hh-dashboard-content .learning-form { max-width: 100%; min-width: 0; }
      .hh-dashboard-content .learning-form label { min-width: 0; }
      .hh-dashboard-content .learning-form input:not([type=checkbox]):not([type=radio]), .hh-dashboard-content .learning-form select, .hh-dashboard-content .learning-form textarea { box-sizing: border-box; width: 100%; max-width: 100%; min-width: 0; }
      .hh-dashboard-content .learning-form > .btn { justify-self: start; width: auto; max-width: 100%; }
      .hh-dashboard-content .learning-form:has(> label > input[name=slug]):has(> label > input[name=price]) { grid-template-columns: repeat(2,minmax(0,1fr)); gap: 14px 18px; }
      .hh-dashboard-content .learning-form:has(> label > input[name=slug]):has(> label > input[name=price]) > label:has(input[name=name]),
      .hh-dashboard-content .learning-form:has(> label > input[name=slug]):has(> label > input[name=price]) > label:has(input[name=slug]),
      .hh-dashboard-content .learning-form:has(> label > input[name=slug]):has(> label > input[name=price]) > p,
      .hh-dashboard-content .learning-form:has(> label > input[name=slug]):has(> label > input[name=price]) > .btn { grid-column: 1 / -1; }
      .hh-dashboard-content .learning-form:has(> label > input[name=slug]):has(> label > input[name=price]) > label:has(input[name=price]) { grid-column: 1 / -1; max-width: 240px; }
      @media (max-width: 560px) {
        .hh-dashboard-content .learning-form:has(> label > input[name=slug]):has(> label > input[name=price]) { grid-template-columns: minmax(0,1fr); }
        .hh-dashboard-content .learning-form > .btn { width: 100%; }
      }
      @media (min-width: 821px) {
        .hh-dashboard-shell > .portal-layout > .portal-side { position: sticky; top: 75px; align-self: start; max-height: calc(100dvh - 75px); overflow-y: auto; }
      }
      @media (max-width: 820px) {
        .hh-dashboard-shell > .portal-top { position: static; }
        .hh-dashboard-shell > .portal-layout > .portal-side { padding: 12px 16px; }
        .hh-dashboard-shell > .portal-layout > .portal-side .role-links { display: flex; flex-flow: row nowrap; overflow-x: auto; }
        .hh-dashboard-shell > .portal-layout > .portal-side .portal-menu { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); align-items: start; gap: 4px; overflow: visible; }
        .hh-dashboard-shell .hh-nav-group summary { padding: 9px 10px; }
        .hh-dashboard-shell .hh-nav-items { margin-left: 6px; }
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
          <Link href={base+'/profile'}>My profile<span>›</span></Link>
          {groups.map(group=>{
            const items=group.items.filter((item): item is {href:string;label:string}=>Boolean(item));
            return items.length>0&&<details key={group.label} className="hh-nav-group">
              <summary>{group.label}</summary>
              <div className="hh-nav-items">{items.map(item=><Link key={item.href} href={item.href}>{item.label}<span>›</span></Link>)}</div>
            </details>;
          })}
          <Link href="/">Public website<span>↗</span></Link>
        </nav>
      </aside>
      <div className="hh-dashboard-content">{children}</div>
    </div>
  </div>;
}


