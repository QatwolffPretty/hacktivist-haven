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
export default async function Payroll({params,searchParams}:{params:Promise<{role:string}>;searchParams:Promise<{month?:string;notice?:string}>}){
 if((await params).role!=='super-admin')notFound();
 const db=await admin(), query=await searchParams;
 const month=typeof query.month==='string'&&validMonth(query.month)?query.month:currentMonth();
 const result=await db.rpc('payroll_month',{p_month:month+'-01'});
 const rows=result.data??[];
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
   <section className="portal-card wide" style={{padding:20}}>
    {heading('Session payments')}<p style={{fontSize:14}}>Only ended, non-cancelled sessions can be marked paid. Record a transfer after confirming the lesson was delivered. This does not send money.</p>
    {rows.length===0?<p>No sessions scheduled.</p>:<div style={{overflowX:'auto'}}><table style={{width:'100%',minWidth:760,borderCollapse:'collapse',fontSize:14}}><thead><tr>{['Class / lesson','Staff / duty','Amount','Status','Payment'].map(h=><th key={h} style={{...td,textAlign:'left',fontSize:12}}>{h}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.session_id+':'+r.duty}><td style={td}><strong>{r.class_title}</strong><div>{r.lesson_title}</div><small style={{color:'#aaa'}}>{date(r.starts_at)} MYT</small></td><td style={td}>{r.staff_name}<div style={{color:'#aaa',fontSize:12}}>{dutyLabel(r)}</div></td><td style={td}>{money(r.amount_sen)}</td><td style={{...td,color:r.status==='PAID'?'#88cba4':r.status==='PENDING'?'#efbc7a':'#aaa'}}>{r.status}</td><td style={td}>{r.status==='PAID'?<><small>{r.paid_at?date(r.paid_at):''}</small><div style={{overflowWrap:'anywhere'}}>{r.payment_reference}</div></>:r.status==='PENDING'?<details><summary style={{cursor:'pointer'}}>Record payment</summary><form className="learning-form" action={record} style={{maxWidth:250,marginTop:8}}><input type="hidden" name="month" value={month}/><input type="hidden" name="session" value={r.session_id}/><input type="hidden" name="staff" value={r.staff_id}/><input type="hidden" name="duty" value={r.duty}/><label>Transfer reference<input name="reference" maxLength={250} required/></label><label style={{display:'flex',alignItems:'start',gap:8}}><input name="confirm" type="checkbox" required/>Lesson delivered and payment transferred.</label><button className="btn primary" type="submit">Mark paid</button></form></details>:<small>Not due yet</small>}</td></tr>)}</tbody></table></div>}
   </section></>}
 </main>;
}
