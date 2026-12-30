import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {Brand} from '@/components/brand';
import {readAccount} from '@/lib/auth/account';
import {hasRoute} from '@/lib/auth/policy';
import {createClient} from '@/lib/supabase/server';
import {stripeCheckoutEnabled,stripeWebhookEnabled,recurringCheckoutEnabled} from '@/lib/billing/stripe-live';
import {beginCheckout,beginRecurring,stopRecurring} from './actions';

const panelStyle={marginTop:20,padding:'clamp(14px,2.5vw,24px)',minWidth:0} as const;
const headingStyle={fontSize:'clamp(1.15rem,2vw,1.45rem)',letterSpacing:'-0.02em',lineHeight:1.3,margin:'0 0 12px'} as const;
const cellStyle={padding:'12px 10px',borderBottom:'1px solid var(--line,#333)',textAlign:'left',verticalAlign:'top',overflowWrap:'anywhere'} as const;
const names:Record<string,string>={adult:'Adult training',student:'IT Student training',kids:'Kids training','special-breaking-barriers-2027':'Breaking Barriers 2027'};
const labels:Record<string,string>={PAID:'Paid',RESERVED:'Awaiting checkout',ACTIVE:'Active',PAST_DUE:'Past due',REVIEW:'Needs review',EXPIRED:'Expired',CANCELLED:'Cancelled',FAILED:'Failed'};
function Status({state}:{state:string}){const color=state==='PAID'||state==='ACTIVE'?'#83c79e':['REVIEW','PAST_DUE','FAILED'].includes(state)?'#f08080':'#b5b5b5';return <span style={{display:'inline-block',color,border:'1px solid '+color,padding:'4px 7px',fontSize:12,whiteSpace:'nowrap'}}>{labels[state]||state.replaceAll('_',' ')}</span>;}
function Panel({title,children}:{title:string;children:React.ReactNode}){return <section className="portal-card wide" style={panelStyle}><h2 style={headingStyle}>{title}</h2>{children}</section>;}
function RecordTable({headers,rows}:{headers:string[];rows:{id:string;cells:React.ReactNode[]}[]}){return <div style={{overflowX:'auto',maxWidth:'100%'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:14,lineHeight:1.45,minWidth:560}}><thead><tr>{headers.map(h=><th scope="col" key={h} style={{...cellStyle,color:'#aaa',fontSize:11,fontFamily:'var(--mono)',textTransform:'uppercase',fontWeight:500}}>{h}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.id}>{r.cells.map((c,i)=><td key={i} style={cellStyle}>{c}</td>)}</tr>)}</tbody></table></div>;}
type GuestRow={id:string;programme_slug:string;kind:string;amount_sen:number;state:string;buyer_email:string|null;paid_at:string|null;claimed_by:string|null};
export const dynamic='force-dynamic';
export const metadata={title:'Live payments',robots:{index:false,follow:false}};
export default async function StripePaymentPage({params,searchParams}:{params:Promise<{role:string}>;searchParams:Promise<{notice?:string}>}){
 const {role}=await params;
 if(!stripeWebhookEnabled()||!['student','super-admin','admin'].includes(role))notFound();
 const account=await readAccount();
 if(account.status==='signed-out')redirect('/login');
 if(account.status!=='active'||!hasRoute(account.account.roles,role))notFound();
 const student=role==='student',db=await createClient();
 let query=db.from('stripe_orders').select('id,student_id,billing_month,amount_sen,state,paid_at').order('created_at',{ascending:false}).limit(50);
 if(student)query=query.eq('student_id',account.account.id);
 const rows=await query;
 const gate=student?await db.rpc('stripe_checkout_open'):{data:false,error:null};
 const plan=student?await db.rpc('stripe_checkout_quote'):{data:null,error:null};
 const recurringGate=student?await db.rpc('stripe_recurring_open'):{data:false,error:null};
 let subscriptionQuery=db.from('stripe_subscriptions').select('id,student_id,first_month,amount_sen,state').order('created_at',{ascending:false}).limit(50);
 if(student)subscriptionQuery=subscriptionQuery.eq('student_id',account.account.id);
 const subscriptions=await subscriptionQuery;
 const periods=await db.from('stripe_recurring_periods').select('id,reservation_id,billing_month,amount_sen,state,paid_at').order('billing_month',{ascending:false}).limit(50);
 const guests=student?null:await (db as any).from('stripe_guest_orders').select('id,programme_slug,kind,amount_sen,state,buyer_email,paid_at,claimed_by').order('created_at',{ascending:false}).limit(100);
 const {notice}=await searchParams;
 const format=(sen:number)=>new Intl.NumberFormat('en-MY',{style:'currency',currency:'MYR'}).format(sen/100);
 const now=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit'}).format(new Date());

 const guestRows=(guests?.data??[]) as GuestRow[];
 const paidGuests=guestRows.filter(r=>r.state==='PAID');
 const otherGuests=guestRows.filter(r=>r.state!=='PAID');
 const date=(value:string|null)=>value?new Intl.DateTimeFormat('en-MY',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kuala_Lumpur'}).format(new Date(value)):'—';
 const guestTable=(items:GuestRow[])=><RecordTable headers={['Customer','Programme','Amount','Status','Account','Paid (MYT)']} rows={items.map(r=>({id:r.id,cells:[r.buyer_email||'—',<>{names[r.programme_slug]||r.programme_slug}<small style={{display:'block',color:'#aaa'}}>{r.kind==='MONTHLY'?'Monthly':r.kind==='TRIAL'?'Trial':r.kind}</small></>,format(r.amount_sen),<Status state={r.state}/>,r.claimed_by?'Linked':r.state==='PAID'?'Awaiting registration':'—',date(r.paid_at)]}))}/>;
 return <div className="portal"><header className="portal-top"><Brand/><span className="portal-label">FINANCE / STRIPE LIVE</span><Link className="btn secondary" href={'/dashboard/'+role}>BACK TO DASHBOARD</Link></header><main className="portal-main grid-bg" style={{maxWidth:1200,margin:'auto',minWidth:0}}>
 <p className="eyebrow">FINANCE</p><h1 style={{fontSize:'clamp(2rem,4vw,3.25rem)',lineHeight:1.1,marginBottom:18}}>{student?'Membership payments':'Stripe payments'}</h1>
 {!student&&<><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,175px),1fr))',gap:12}}>{[['Public checkout paid',guests?.error?'Unavailable':format(paidGuests.reduce((n,r)=>n+r.amount_sen,0))],['Verified public payments',guests?.error?'—':String(paidGuests.length)],['Awaiting registration',guests?.error?'—':String(paidGuests.filter(r=>!r.claimed_by).length)],['Active renewals',subscriptions.error?'—':String((subscriptions.data??[]).filter(r=>r.state==='ACTIVE').length)]].map(([label,value])=><div key={label} className="portal-card" style={{padding:16,margin:0,minWidth:0}}><p style={{fontSize:12,margin:'0 0 8px',color:'#aaa'}}>{label}</p><strong style={{fontSize:'clamp(1.1rem,2vw,1.7rem)',overflowWrap:'anywhere'}}>{value}</strong></div>)}</div><p style={{fontSize:12,color:'#aaa',marginTop:8}}>Recent records only (up to 100 public checkouts and 50 renewals). Amounts are gross, before Stripe fees.</p></>}

 {notice==='returned'&&<p role="status">Checkout returned. Access is granted only after Stripe verifies payment. Refresh this page to check status.</p>}
 {notice==='stopped'&&<p role="status">Automatic renewal is scheduled to stop. Verified paid access remains until its paid month ends.</p>}
 {notice==='cancelled'&&<p role="status">Checkout closed. No access is granted until payment is verified.</p>}
 {notice==='unavailable'&&<p role="alert">Checkout unavailable or existing payment requires review. Contact HH before attempting another payment.</p>}
 {student&&<Panel title="Breaking Barriers 2027"><p>Pay one calendar month at a time. No automatic renewal.</p>
 {stripeCheckoutEnabled()&&gate.data===true&&!gate.error&&!plan.error&&plan.data&&!rows.error?<form className="auth-form" action={beginCheckout}><label>Billing month (Malaysia time)<input type="month" min={now>'2027-01'?now:'2027-01'} name="month" required/></label><button type="submit" className="btn primary">PAY {format(plan.data)} VIA STRIPE</button></form>:<p>Payment is not yet available for your account. Eligibility and programme approval are required.</p>}</Panel>}
 {student&&<Panel title="Automatic monthly renewal">
 <p>Optional. The first automatic charge is on the first of next month, around 8 AM Malaysia time. Subsequent monthly charges continue until cancelled. No access before verified payment.</p>
 {recurringCheckoutEnabled()&&recurringGate.data===true&&!recurringGate.error&&!subscriptions.error&&(!subscriptions.data?.length||subscriptions.data.every(row=>row.state==='RESERVED'))&&plan.data?<form className="auth-form" action={beginRecurring}><label><input type="checkbox" name="consent" value="yes" required/> I consent to {format(plan.data)} monthly automatic renewal until cancelled.</label><button type="submit" className="btn primary">SET UP AUTOMATIC RENEWAL</button></form>:<p>New automatic renewal setup is unavailable or already reserved.</p>}</Panel>}

 {!student&&<Panel title="Public checkout payments">{guests?.error?<p role="alert">Guest records unavailable.</p>:<>{paidGuests.length?guestTable(paidGuests):<p>No verified public payments yet.</p>}{otherGuests.length>0&&<details style={{marginTop:20}}><summary style={{cursor:'pointer',fontSize:14,marginBottom:12}}>Other checkout records ({otherGuests.length})</summary>{guestTable(otherGuests)}</details>}</>}</Panel>}
 <Panel title="Automatic renewals">{subscriptions.error?<p role="alert">Subscription records unavailable.</p>:!subscriptions.data?.length?<p>No subscription records.</p>:<><RecordTable headers={['Monthly amount','Status','First billing month',...(student?[]:['Learner reference'])]} rows={subscriptions.data.map(r=>({id:r.id,cells:[format(r.amount_sen),<Status state={r.state}/>,r.first_month.slice(0,7),...(!student?[r.student_id]:[])]}))}/>{student&&subscriptions.data.filter(r=>['ACTIVE','PAST_DUE','REVIEW'].includes(r.state)).map(r=><form key={r.id} className="auth-form" action={stopRecurring}><label><input type="checkbox" name="confirm" value="yes" required/> Stop future automatic renewals.</label><button type="submit" className="btn secondary">CANCEL RENEWAL</button></form>)}</>}</Panel>
 <Panel title="Recurring payment history">{periods.error?<p role="alert">Recurring payment records unavailable.</p>:!periods.data?.length?<p>No recurring payments.</p>:<RecordTable headers={['Billing month','Amount','Status','Paid (MYT)','Reference']} rows={periods.data.map(r=>({id:r.id,cells:[r.billing_month.slice(0,7),format(r.amount_sen),<Status state={r.state}/>,date(r.paid_at),r.id]}))}/>}</Panel>
 <Panel title="One-time payment history">{rows.error?<p role="alert">Payment records unavailable.</p>:!rows.data?.length?<p>No Stripe payment records.</p>:<RecordTable headers={['Billing month','Amount','Status','Paid (MYT)',...(student?[]:['Learner reference']),'Reference']} rows={rows.data.map(r=>({id:r.id,cells:[r.billing_month.slice(0,7),format(r.amount_sen),<Status state={r.state}/>,date(r.paid_at),...(!student?[r.student_id]:[]),r.id]}))}/>}</Panel>
 </main></div>;
}
