import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Brand } from '@/components/brand';
import { previewsEnabled } from '@/lib/preview';
import { rolePreviews, isPreviewRole, slug } from '@/lib/dashboard-previews';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title:'Development dashboard preview', robots:{index:false,follow:false} };
type Params={params:Promise<{role:string}>;searchParams:Promise<{view?:string|string[]}>};
export default async function DashboardPreview({params,searchParams}:Params){
 if (!previewsEnabled()) notFound();
 const {role}=await params;
 if(!isPreviewRole(role)) notFound();
 const config=rolePreviews[role];
 const requested=(await searchParams).view;
 const menu=config.menus.find(m=>slug(m)===requested)??'Overview';
 const link=(item:string)=>'/preview/'+role+(item==='Overview'?'':'?view='+slug(item));
 return <div className="portal">
  <header className="portal-top"><Brand/><span className="portal-label">{config.label.toUpperCase()} / DASHBOARD PREVIEW</span><Link className="btn secondary" href="/">PUBLIC WEBSITE ↗</Link></header>
  <div className="preview-warning">DEVELOPMENT PREVIEW — layout only. No accounts, personal records, real metrics or database writes.</div>
  <div className="portal-layout">
   <aside className="portal-side"><p className="eyebrow">PREVIEW ROLE</p><nav className="role-links" aria-label="Preview role">{Object.entries(rolePreviews).map(([key,value])=><Link key={key} href={'/preview/'+key} aria-current={key===role?'page':undefined}>{value.label}<span>→</span></Link>)}</nav>
    <p className="eyebrow">{config.label.toUpperCase()} NAVIGATION</p><nav className="portal-menu" aria-label={config.label+' navigation'}>{config.menus.map(item=><Link key={item} href={link(item)} aria-current={item===menu?'page':undefined}>{item}<span>›</span></Link>)}</nav></aside>
   <main id="main-content" className="portal-main grid-bg"><p className="eyebrow">{config.label.toUpperCase()} / {menu.toUpperCase()}</p>
    {menu==='Overview'?<>
      <h1>{config.heading}</h1><p className="lead">{config.subtitle}</p>
      <div className="metric-grid">{config.metrics.map(metric=><div className="metric" key={metric}><span>{metric}</span><strong>—</strong><small>NOT CONNECTED</small></div>)}</div>
      <div className="portal-panels"><section className="portal-card"><p className="eyebrow">RECORDS</p><h2>{config.panels[0]}</h2><div className="empty">No data fetched.<br/>Awaiting verified Supabase integration.</div></section>
      <section className="portal-card"><p className="eyebrow">WORKFLOWS</p><h2>{config.panels[1]}</h2><p>Preview the planned workflow screens. Actions that require a database are disabled.</p>{config.attention.map(item=><Link className="work-link" href={link(item)} key={item}>{item}<span>→</span></Link>)}</section></div>
      <section className="portal-card wide"><p className="eyebrow">RECORD HISTORY</p><h2>{config.panels[2]}</h2><p>Records will appear after the relevant module and authorisation tests are complete.</p></section>
    </>:<section className="portal-section"><h1>{menu.toUpperCase()}.</h1><p>Preview of the {menu.toLowerCase()} module for {config.label.toLowerCase()} access. This is not an authenticated dashboard.</p><div className="portal-card"><h2>Records</h2><div className="table-scroll"><table><thead><tr><th scope="col">Record</th><th scope="col">Status</th><th scope="col">Last updated</th></tr></thead><tbody><tr><td colSpan={3}>No records loaded. Database integration pending.</td></tr></tbody></table></div><Link className="btn secondary" style={{marginTop:24}} href={link('Overview')}>BACK TO OVERVIEW →</Link></div></section>}
   </main>
  </div>
 </div>;
}
