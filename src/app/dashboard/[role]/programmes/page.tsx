import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import type {Metadata} from 'next';
import {Brand} from '@/components/brand';
import {readAccount} from '@/lib/auth/account';
import {hasRoute} from '@/lib/auth/policy';
import {managementEnabled} from '@/lib/admin/config';
import {learningEnabled,programmeDraftsEnabled} from '@/lib/learning/config';
import {createClient} from '@/lib/supabase/server';
import {formatPrice} from '@/lib/programmes';
import {createProgrammeDraft} from './actions';

export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Programme management',robots:{index:false,follow:false}};
const notices={saved:'Programme draft created. No public offer or entitlement has been activated.',failed:'Unable to create the draft. Check for an existing programme with this slug.',invalid:'Check the name, slug, price and dates.'};
export default async function ProgrammesPage({params,searchParams}:{params:Promise<{role:string}>;searchParams:Promise<{notice?:string}>}) {
  const {role}=await params;
  if(role!=='super-admin'||!managementEnabled()||!programmeDraftsEnabled())notFound();
  const result=await readAccount();
  if(result.status==='signed-out')redirect('/login');
  if(result.status!=='active'||!hasRoute(result.account.roles,role))notFound();
  const {notice}=await searchParams;
  const client=await createClient();
  const [programmes,plans]=await Promise.all([
    client.from('programmes').select('slug,name,audience,active,application_closes_on,planned_start_on').order('slug').limit(101),
    client.from('membership_plans').select('programme_slug,kind,price_sen,active').eq('kind','MONTHLY').order('programme_slug').limit(101)
  ]);
  const msg=notice&&Object.hasOwn(notices,notice)?notices[notice as keyof typeof notices]:null;
  return <div className="portal"><header className="portal-top"><Brand/><span className="portal-label">PROGRAMMES / SUPER ADMIN</span><Link className="btn secondary" href="/dashboard/super-admin">BACK TO DASHBOARD</Link></header>
    <main id="main-content" className="portal-main grid-bg learning-main">
      <p className="eyebrow">CATALOGUE MANAGEMENT</p><h1>Programmes.</h1><p className="lead">Create a private adult programme draft with its own monthly plan. Existing prices remain unchanged.</p>
      {msg&&<p className="portal-card" role="status">{msg}</p>}
      {programmes.error||plans.error?<section role="alert" className="portal-card"><h2>Programme data unavailable.</h2><p>The programme draft migration must be applied and verified before this feature can be used.</p></section>:<>
        <section className="portal-card"><h2>Create programme draft</h2>
          <form className="learning-form" action={createProgrammeDraft}>
            <label>Programme name<input name="name" defaultValue="Breaking Barriers: Women in Cybersecurity 2027" required maxLength={100}/></label>
            <label>Programme slug<input name="slug" defaultValue="special-breaking-barriers-2027" required maxLength={64} pattern="special-[a-z0-9]+(-[a-z0-9]+)*"/></label>
            <label>Monthly price (RM)<input name="price" type="number" min=".01" max="21474836.47" step=".01" defaultValue="15.00" required/></label>
            <label>Application closes (MYT)<input type="date" name="closes" defaultValue="2026-12-30"/></label>
            <label>Planned start (optional)<input type="date" name="start"/></label>
            <p>Adult programme · private draft. Dates and price can be confirmed before creation. No enrolment, billing or public publication yet.</p>
            <button className="btn primary" type="submit">CREATE PRIVATE DRAFT</button>
          </form>
        </section>
        <div className="learning-list">{(programmes.data??[]).slice(0,100).map(p=>{
          const plan=plans.data?.find(x=>x.programme_slug===p.slug);
          return <section className="portal-card" key={p.slug}><div className="learning-card-heading"><div><p className="eyebrow">{p.active?'PUBLISHED':'PRIVATE / INACTIVE'}</p><h2>{p.name}</h2></div><strong>{formatPrice(plan?.price_sen)} / month</strong></div>
            <p>{p.audience} {p.application_closes_on?' · Applications close '+p.application_closes_on:''} {p.planned_start_on?' · Planned start '+p.planned_start_on:''}</p>
            {learningEnabled()&&<Link className="btn secondary" href="/dashboard/super-admin/classes">CREATE CLASS / VIEW CALENDAR</Link>}
          </section>;
        })}</div>
        {((programmes.data?.length??0)>100||(plans.data?.length??0)>100)&&<p>Showing up to 100 programmes and plans; pagination pending.</p>}
      </>}
    </main>
  </div>;
}
