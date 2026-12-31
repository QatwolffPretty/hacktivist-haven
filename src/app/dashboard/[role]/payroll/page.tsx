import Image from 'next/image';
import {PrintDocument} from '../stripe/print-document';
import {notFound,redirect} from 'next/navigation';
import {readAccount} from '@/lib/auth/account';
import {hasRoute} from '@/lib/auth/policy';
import {createClient} from '@/lib/supabase/server';
import type {Database} from '@/lib/supabase/database.types';
export const dynamic='force-dynamic';
export const metadata={title:'Payroll',robots:{index:false,follow:false}};
const path='/dashboard/super-admin/payroll';
type Entry=Database['public']['Functions']['payroll_month']['Returns'][number];
const money=(sen:number)=>new Intl.NumberFormat('en-MY',{style:'currency',currency:'MYR'}).format(sen/100);
const date=(value:string)=>new Intl.DateTimeFormat('en-MY',{timeZone:'Asia/Kuala_Lumpur',dateStyle:'medium',timeStyle:'short'}).format(new Date(value));
const currentMonth=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit'}).format(new Date());
const validMonth=(s:string)=>/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(s)&&s.slice(0,4)!=='0000';
const field=(form:FormData,key:string)=>String(form.get(key)??'').trim();
const uuid=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
async function admin(){
 const a=await readAccount();
 if(a.status==='signed-out')redirect('/login');
 if(a.status!=='active'||!hasRoute(a.account.roles,'super-admin'))notFound();
 return createClient();
}
async function record(form:FormData){
 'use server';
 const db=await admin(), month=field(form,'month'), session=field(form,'session'),staff=field(form,'staff'),duty=field(form,'duty'),reference=field(form,'reference');
 const target=path+'?month='+encodeURIComponent(validMonth(month)?month:currentMonth());
 if(!uuid(session)||!uuid(staff)||!['INSTRUCTOR','TRAINER_ASSISTANT'].includes(duty)||!reference||reference.length>250||field(form,'confirm')!=='on')redirect(target+'&notice=invalid');
 const result=await db.rpc('record_payroll_payment',{p_session:session,p_staff:staff,p_duty:duty,p_reference:reference});
 redirect(target+'&notice='+(result.error?'error':result.data?'saved':'changed'));
}
const td={padding:'12px 10px',borderBottom:'1px solid #333',verticalAlign:'top'} as const;
const messages:Record<string,string>={saved:'Payment recorded.',invalid:'Enter the transfer reference and confirm the lesson was delivered and paid.',error:'Payment could not be recorded.',changed:'No payment recorded. The assignment may have changed, the session may not have ended, or payment is already recorded.'};
async function MySalary({query}:{query:{month?:string;view?:string}}){
 const account=await readAccount();
 if(account.status==='signed-out')redirect('/login');
 if(account.status!=='active'||!account.account.roles.includes('INSTRUCTOR'))notFound();
 const db=await createClient(), month=typeof query.month==='string'&&validMonth(query.month)?query.month:currentMonth();
 const result=await db.rpc('payroll_month',{p_month:month+'-01'});
 const rows=(result.data??[]).filter(row=>row.staff_id===account.account.id);
 const view=query.view==='history'?'history':query.view==='statement'?'statement':'overview';
 const visible=view==='history'?rows.filter(row=>row.status==='PAID'):rows;
 const total=(status:string)=>rows.filter(r=>r.status===status).reduce((sum,r)=>sum+r.amount_sen,0);
 const base='/dashboard/tutor/payroll';
 const monthName=new Intl.DateTimeFormat('en-MY',{month:'long',year:'numeric',timeZone:'Asia/Kuala_Lumpur'}).format(new Date(month+'-01T00:00:00+08:00'));
 const label=(r:Entry)=>r.duty==='INSTRUCTOR'?'Instructor':'Trainer Assistant';
 return <main className="portal-main grid-bg" style={{maxWidth:1100,margin:'auto',minWidth:0}}>
 <style>{`
  .salary-nav{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0}.salary-nav a[aria-current=page]{color:#fff;background:#8d2026}
  .salary-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:16px 0}
  .salary-kpi{padding:16px;min-width:0}.salary-kpi p{font-size:12px;color:#aaa;margin:0 0 8px}.salary-kpi strong{font-size:clamp(18px,2.5vw,27px);font-variant-numeric:tabular-nums}
  .salary-line{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:start;padding:13px 0;border-top:1px solid #333;font-size:14px}
  .salary-list{display:grid;gap:10px}.salary-item{border:1px solid #333;background:#151515;padding:14px 16px;display:grid;grid-template-columns:minmax(0,1fr) minmax(95px,auto);gap:12px}
  .salary-item h3{font-size:16px;margin:5px 0;overflow-wrap:anywhere}.salary-item p{font-size:12px;color:#aaa;margin:3px 0;overflow-wrap:anywhere}
  .salary-tag{font-size:11px;border:1px solid currentColor;padding:4px 7px;display:inline-block}.salary-paid{color:#81cea2}.salary-pending{color:#efbc7a}.salary-scheduled{color:#aaa}
  .salary-amount{text-align:right;white-space:nowrap;display:grid;gap:6px;justify-items:end}
  .salary-doc-head{display:flex;align-items:center;gap:12px;padding-bottom:16px;border-bottom:1px solid #333;margin-bottom:16px}.salary-doc-head img{width:42px;height:auto}
  @media(max-width:500px){.salary-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.salary-kpi{padding:12px}.salary-item{padding:12px}.salary-nav .btn{padding:9px;font-size:11px}}
  @media print{body,.portal,.portal-layout,.hh-dashboard-content,.portal-main,.portal-card,.salary-item{background:white!important;color:#111!important;box-shadow:none!important}.portal-top,.portal-side,.salary-controls,.salary-nav,.salary-footer{display:none!important}.portal-layout{display:block!important}.portal-main{padding:0!important;max-width:none!important}.salary-grid{grid-template-columns:repeat(4,minmax(0,1fr))}.salary-item{break-inside:avoid}.salary-item p,.salary-kpi p,.salary-tag{color:#333!important}.salary-doc-head img{print-color-adjust:exact} .salary-kpi,.salary-item{border:1px solid #ddd!important}}
 `}</style>
 <p className="eyebrow salary-controls">FINANCE / INSTRUCTOR</p><h1 style={{fontSize:'clamp(2rem,4vw,3rem)'}}>{view==='history'?'Payment history':view==='statement'?'Salary statement':'My salary'}</h1>
 <div className="salary-nav" aria-label="Salary navigation">{[['overview','My Salary'],['history','Payment History'],['statement','Salary Statement']].map(([v,name])=><a className="btn secondary" aria-current={view===v?'page':undefined} key={v} href={base+'?month='+month+'&view='+v}>{name}</a>)}</div>
 <form className="salary-controls" method="get" action={base} style={{display:'flex',alignItems:'end',gap:12,flexWrap:'wrap',marginBottom:18}}><input type="hidden" name="view" value={view}/><label style={{display:'grid',gap:6}}>Salary month (MYT)<input name="month" type="month" defaultValue={month} required/></label><button className="btn secondary" type="submit">View month</button></form>
 {result.error?<p role="alert">Salary records could not be loaded. Please try again.</p>:<>
 {view==='statement'&&<section className="salary-doc-head"><Image src="/brand/hh.png" width={42} height={39} alt="Hacktivist Haven"/><div><strong>HACKTIVIST HAVEN</strong><p style={{fontSize:13,margin:0}}>Monthly session earnings · {monthName}</p><p style={{fontSize:13,margin:0}}>{account.account.profile.display_name||'Instructor'}</p></div></section>}
 <div className="salary-grid">{[['Estimated total',total('SCHEDULED')+total('PENDING')+total('PAID')],['Paid',total('PAID')],['Pending payment',total('PENDING')],['Upcoming sessions',total('SCHEDULED')]].map(([title,amount])=><section className="portal-card salary-kpi" key={title}><p>{title}</p><strong>{money(Number(amount))}</strong></section>)}</div>
 {view!=='history'&&<section className="portal-card wide" style={{padding:18,marginBottom:18}}><h2 style={{fontSize:'1.2rem',margin:'0 0 12px'}}>Monthly earnings breakdown</h2>{['INSTRUCTOR','TRAINER_ASSISTANT'].map(duty=>{const sessions=rows.filter(r=>r.duty===duty);return <div className="salary-line" key={duty}><div>{duty==='INSTRUCTOR'?'Instructor':'Trainer Assistant'}<p style={{fontSize:12,color:'#aaa',margin:3}}>{sessions.length} sessions × {money(duty==='INSTRUCTOR'?4000:2500)}</p></div><strong>{money(sessions.reduce((sum,r)=>sum+r.amount_sen,0))}</strong></div>;})}<p style={{fontSize:12,color:'#aaa',marginBottom:0}}>Scheduled earnings are estimates. Pending payments are not yet confirmed paid.</p></section>}
 <section className="portal-card wide" style={{padding:18}}><h2 style={{fontSize:'1.2rem',margin:'0 0 12px'}}>{view==='history'?'Paid sessions':'Session statement'}</h2>
 {visible.length===0?<p>No {view==='history'?'paid':'assigned'} sessions for {monthName}.</p>:<div className="salary-list">{visible.map(r=><article key={r.session_id+'-'+r.duty} className="salary-item"><div><p>{r.class_title}</p><h3>{r.lesson_title}</h3><p>{date(r.starts_at)} MYT</p><p>{label(r)}</p>{r.status==='PAID'&&<><p>Paid: {r.paid_at?date(r.paid_at)+' MYT':'Recorded'}</p>{r.payment_reference&&<p>Reference: {r.payment_reference}</p>}</>}</div><div className="salary-amount"><strong>{money(r.amount_sen)}</strong><span className={'salary-tag salary-'+r.status.toLowerCase()}>{r.status==='PAID'?'Paid':r.status==='PENDING'?'Pending':'Scheduled'}</span></div></article>)}</div>}
 </section>
 <div className="salary-footer" style={{display:'flex',flexWrap:'wrap',gap:12,marginTop:18}}>{view==='statement'&&<PrintDocument/>}<a className="btn secondary" href={'mailto:kitten@nexaris.my?subject='+encodeURIComponent('HH salary discrepancy - '+month)}>Report discrepancy</a></div></>}
 </main>;
}
export default async function Payroll({params,searchParams}:{params:Promise<{role:string}>;searchParams:Promise<{month?:string;notice?:string;status?:string;view?:string}>}){
 const role=(await params).role;
 if(role==='tutor')return <MySalary query={await searchParams}/>;
 if(role!=='super-admin')notFound();
 const db=await admin(), query=await searchParams;
 const month=typeof query.month==='string'&&validMonth(query.month)?query.month:currentMonth();
 const result=await db.rpc('payroll_month',{p_month:month+'-01'});
 const rows=result.data??[];
 const requested=typeof query.status==='string'?query.status.toUpperCase():'ALL';
 const filter=['PENDING','SCHEDULED','PAID'].includes(requested)?requested:'ALL';
 const sessions=new Map<string,Entry[]>();
 for(const row of rows){if(filter!=='ALL'&&row.status!==filter)continue; const groups=sessions.get(row.session_id)??[];groups.push(row);sessions.set(row.session_id,groups);}
 const total=(status:string)=>rows.filter(r=>r.status===status).reduce((sum,r)=>sum+r.amount_sen,0);
 const summaries=new Map<string,{name:string;instructor:number;assistant:number;scheduled:number;pending:number;paid:number}>();
 for(const r of rows){
  const s=summaries.get(r.staff_id)??{name:r.staff_name,instructor:0,assistant:0,scheduled:0,pending:0,paid:0};
  if(r.duty==='INSTRUCTOR')s.instructor++;else s.assistant++;
  if(r.status==='PAID')s.paid+=r.amount_sen;else if(r.status==='PENDING')s.pending+=r.amount_sen;else s.scheduled+=r.amount_sen;
  summaries.set(r.staff_id,s);
 }
 const summary=[...summaries.values()].sort((a,b)=>a.name.localeCompare(b.name));
 const dutyLabel=(r:Entry)=>r.duty==='INSTRUCTOR'?'Instructor':'Trainer Assistant';
 const heading=(title:string)=><h2 style={{fontSize:'1.3rem',marginBottom:12}}>{title}</h2>;
 return <main className="portal-main grid-bg" style={{maxWidth:1200,margin:'auto',minWidth:0}}>
  <style>{`
   .payroll-statement-heading{display:flex;justify-content:space-between;align-items:start;gap:12px;margin-bottom:18px}
   .payroll-statement-heading h2{margin:0 0 4px!important}
   .payroll-count{color:#aaa;font:12px var(--mono);white-space:nowrap}
   .payroll-filters{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 14px}
   .payroll-filters a{display:flex;align-items:center;gap:8px;border:1px solid #353535;padding:8px 10px;font-size:12px;color:#bbb;text-decoration:none}
   .payroll-filters a span{font:11px var(--mono);color:#aaa}
   .payroll-filters a[aria-current=page]{border-color:#d34b50;background:#251416;color:#fff}
   .payroll-statements{display:grid;gap:12px}
   .payroll-session{border:1px solid #343434;background:#111;min-width:0}
   .payroll-session-head{display:flex;justify-content:space-between;align-items:start;gap:16px;padding:14px 16px;background:#171717;border-bottom:1px solid #343434}
   .payroll-class{font:11px/1.5 var(--mono);color:#e57175;margin:0 0 5px}
   .payroll-session-head h3{font-size:16px;line-height:1.4;margin:0 0 5px;overflow-wrap:anywhere}
   .payroll-date{font-size:12px;color:#aaa}
   .payroll-session-total{display:grid;gap:5px;text-align:right;white-space:nowrap}
   .payroll-session-total small{font-size:11px;color:#aaa}
   .payroll-session-total strong{font-size:18px;font-variant-numeric:tabular-nums}
   .payroll-assignment{display:grid;grid-template-columns:minmax(100px,1fr) minmax(80px,auto) 90px minmax(115px,auto);gap:12px;align-items:center;padding:12px 16px;font-size:13px}
   .payroll-assignment+.payroll-assignment{border-top:1px solid #292929}
   .payroll-person{display:grid;gap:3px;min-width:0;overflow-wrap:anywhere}
   .payroll-person small{color:#aaa;font-size:11px}
   .payroll-value{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
   .payroll-status{font-size:11px;padding:4px 7px;border:1px solid currentColor;justify-self:start;white-space:nowrap}
   .payroll-paid{color:#81cea2}.payroll-pending{color:#efbc7a}.payroll-scheduled{color:#aaa}
   .payroll-action{font-size:12px;min-width:0}
   .payroll-action summary{cursor:pointer;color:#ddd;white-space:normal}
   .payroll-action[open]{grid-column:1/-1;border-top:1px solid #333;padding-top:10px}
   .payroll-payment-form{max-width:440px;margin-top:12px;font-size:13px}
   .payroll-receipt{display:grid;gap:5px;margin-top:8px;overflow-wrap:anywhere;color:#aaa}
   @media(max-width:680px){.payroll-session-head{padding:12px;gap:8px}.payroll-session-total strong{font-size:15px}.payroll-assignment{padding:12px;grid-template-columns:minmax(0,1fr) auto auto;gap:8px}.payroll-action{grid-column:1/-1}.payroll-session-head h3{font-size:14px}.payroll-class{font-size:10px}}
  `}</style>
  <p className="eyebrow">FINANCE</p><h1 style={{fontSize:'clamp(2rem,4vw,3rem)'}}>Payroll</h1>
  <p>Instructor RM40 / session · Trainer Assistant RM25 / session</p>
  <form method="get" action={path} style={{display:'flex',gap:12,alignItems:'end',flexWrap:'wrap',margin:'20px 0'}}><label style={{display:'grid',gap:6}}>Payroll month (MYT)<input name="month" type="month" defaultValue={month} required/></label><button className="btn secondary" type="submit">View month</button></form>
  {query.notice&&messages[query.notice]&&<p role="status">{messages[query.notice]}</p>}
  {result.error?<p role="alert">Payroll records could not be loaded. Please retry.</p>:<>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(165px,1fr))',gap:12,marginBottom:20}}>
    {[['Scheduled',total('SCHEDULED')],['Pending payment',total('PENDING')],['Paid',total('PAID')],['Total estimated payroll',total('SCHEDULED')+total('PENDING')+total('PAID')]].map(([title,amount])=><section className="portal-card" key={title} style={{padding:18,minWidth:0}}><p style={{fontSize:13,color:'#aaa',margin:0}}>{title}</p><strong style={{fontSize:'1.6rem'}}>{money(Number(amount))}</strong></section>)}
   </div>
   <section className="portal-card wide" style={{padding:20,marginBottom:20}}>
    {heading('Staff summary')}{summary.length===0?<p>No payroll assignments in this month.</p>:<div style={{overflowX:'auto'}}><table style={{width:'100%',minWidth:650,borderCollapse:'collapse',fontSize:14}}><thead><tr>{['Staff','Instructor sessions','Assistant sessions','Scheduled','Pending','Paid','Total'].map(h=><th key={h} style={{...td,textAlign:'left',fontSize:12}}>{h}</th>)}</tr></thead><tbody>{summary.map((s,i)=><tr key={i}><td style={td}>{s.name}</td><td style={td}>{s.instructor}</td><td style={td}>{s.assistant}</td><td style={td}>{money(s.scheduled)}</td><td style={td}>{money(s.pending)}</td><td style={td}>{money(s.paid)}</td><td style={td}><strong>{money(s.scheduled+s.pending+s.paid)}</strong></td></tr>)}</tbody></table></div>}
   </section>
   <section id="session-statement" className="portal-card wide" style={{padding:20,scrollMarginTop:90}}>
    <div className="payroll-statement-heading">
     <div>{heading('Session statement')}<p style={{fontSize:13,margin:'0',color:'#aaa'}}>Verify completed lessons before recording payment.</p></div>
     <span className="payroll-count">{sessions.size} sessions</span>
    </div>
    <div className="payroll-filters" aria-label="Filter session statement">
     {['ALL','PENDING','SCHEDULED','PAID'].map(status=><a key={status} href={path+'?month='+month+'&status='+status.toLowerCase()+'#session-statement'} aria-current={filter===status?'page':undefined}>{status==='ALL'?'All':status==='PENDING'?'Pending':status==='SCHEDULED'?'Scheduled':'Paid'} <span>{status==='ALL'?rows.length:rows.filter(r=>r.status===status).length}</span></a>)}
    </div>
    {sessions.size===0?<p style={{fontSize:14,padding:'16px 0'}}>No matching session payments for this month.</p>:<div className="payroll-statements">{[...sessions.entries()].map(([id,entries])=>{
     const first=entries[0], amount=entries.reduce((sum,r)=>sum+r.amount_sen,0);
     return <article className="payroll-session" key={id}>
      <header className="payroll-session-head"><div><p className="payroll-class">{first.class_title}</p><h3>{first.lesson_title}</h3><span className="payroll-date">{date(first.starts_at)} MYT</span></div><div className="payroll-session-total"><small>{filter==='ALL'?'Session total':'Filtered total'}</small><strong>{money(amount)}</strong></div></header>
      <div>{entries.map(r=><div className="payroll-assignment" key={r.duty}>
       <div className="payroll-person"><strong>{r.staff_name}</strong><small>{dutyLabel(r)}</small></div>
       <strong className="payroll-value">{money(r.amount_sen)}</strong>
       <span className={'payroll-status payroll-'+r.status.toLowerCase()}>{r.status==='PENDING'?'Pending':r.status==='PAID'?'Paid':'Scheduled'}</span>
       {r.status==='PAID'?<details className="payroll-action"><summary>Payment details</summary><div className="payroll-receipt"><small>{r.paid_at?date(r.paid_at)+' MYT':''}</small><span>{r.payment_reference}</span></div></details>:r.status==='PENDING'?<details className="payroll-action"><summary>Record payment</summary><form className="learning-form payroll-payment-form" action={record}><input type="hidden" name="month" value={month}/><input type="hidden" name="session" value={r.session_id}/><input type="hidden" name="staff" value={r.staff_id}/><input type="hidden" name="duty" value={r.duty}/><label>Transfer reference<input name="reference" maxLength={250} required/></label><label style={{display:'flex',alignItems:'start',gap:8}}><input name="confirm" type="checkbox" required/>Lesson delivered and payment transferred.</label><button className="btn primary" type="submit">Mark paid</button></form></details>:<small className="payroll-action payroll-date">Not due</small>}
      </div>)}</div>
     </article>;
    })}</div>}
   </section></>}
 </main>;
}
