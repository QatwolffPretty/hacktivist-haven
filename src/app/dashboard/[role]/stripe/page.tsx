import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {Brand} from '@/components/brand';
import {readAccount} from '@/lib/auth/account';
import {hasRoute} from '@/lib/auth/policy';
import {createClient} from '@/lib/supabase/server';
import {stripeCheckoutEnabled,stripeWebhookEnabled,recurringCheckoutEnabled} from '@/lib/billing/stripe-live';
import {beginCheckout,beginRecurring,stopRecurring} from './actions';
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
 return <div className="portal"><header className="portal-top"><Brand/><span className="portal-label">FINANCE / STRIPE LIVE</span><Link className="btn secondary" href={'/dashboard/'+role}>BACK TO DASHBOARD</Link></header><main className="portal-main grid-bg" style={{maxWidth:1200,margin:'auto'}}>
 <p className="eyebrow">MEMBERSHIP / VERIFIED PAYMENT</p><h1>{student?'Membership payments.':'Stripe payment records.'}</h1>
 {notice==='returned'&&<p role="status">Checkout returned. Access is granted only after Stripe verifies payment. Refresh this page to check status.</p>}
 {notice==='stopped'&&<p role="status">Automatic renewal is scheduled to stop. Verified paid access remains until its paid month ends.</p>}
 {notice==='cancelled'&&<p role="status">Checkout closed. No access is granted until payment is verified.</p>}
 {notice==='unavailable'&&<p role="alert">Checkout unavailable or existing payment requires review. Contact HH before attempting another payment.</p>}
 {student&&<section className="portal-card"><h2>Breaking Barriers 2027</h2><p>Pay one calendar month at a time. No automatic renewal.</p>
 {stripeCheckoutEnabled()&&gate.data===true&&!gate.error&&!plan.error&&plan.data&&!rows.error?<form className="auth-form" action={beginCheckout}><label>Billing month (Malaysia time)<input type="month" min={now>'2027-01'?now:'2027-01'} name="month" required/></label><button type="submit" className="btn primary">PAY {format(plan.data)} VIA STRIPE</button></form>:<p>Payment is not yet available for your account. Eligibility and programme approval are required.</p>}</section>}
 {student&&<section className="portal-card"><h2>Automatic monthly renewal</h2>
 <p>Optional. The first automatic charge is on the first of next month, around 8 AM Malaysia time. Subsequent monthly charges continue until cancelled. No access before verified payment.</p>
 {recurringCheckoutEnabled()&&recurringGate.data===true&&!recurringGate.error&&!subscriptions.error&&(!subscriptions.data?.length||subscriptions.data.every(row=>row.state==='RESERVED'))&&plan.data?<form className="auth-form" action={beginRecurring}><label><input type="checkbox" name="consent" value="yes" required/> I consent to {format(plan.data)} monthly automatic renewal until cancelled.</label><button type="submit" className="btn primary">SET UP AUTOMATIC RENEWAL</button></form>:<p>New automatic renewal setup is unavailable or already reserved.</p>}</section>}
 <section className="portal-section"><h2>Automatic renewal records</h2>
 {subscriptions.error?<p role="alert">Subscription records unavailable.</p>:!subscriptions.data?.length?<p>No subscription records.</p>:subscriptions.data.map(row=><article className="portal-card" key={row.id}><h3>{format(row.amount_sen)} / month</h3><p>{row.state} · first billing month {row.first_month.slice(0,7)}</p>{!student&&<p>Learner: {row.student_id}</p>}{student&&['ACTIVE','PAST_DUE','REVIEW'].includes(row.state)&&<form className="auth-form" action={stopRecurring}><label><input type="checkbox" name="confirm" value="yes" required/> Stop future automatic renewals.</label><button type="submit" className="btn secondary">CANCEL RENEWAL</button></form>}</article>)}
 <h2>Recurring payment history</h2>{periods.error?<p role="alert">Recurring payment records unavailable.</p>:!periods.data?.length?<p>No recurring payments.</p>:periods.data.map(row=><article className="portal-card" key={row.id}><h3>{format(row.amount_sen)}</h3><p>{row.state} · {row.billing_month.slice(0,7)}</p><p>Reference: {row.id}</p></article>)}</section>
 {!student&&<section className="portal-section"><h2>Public checkout payments</h2>{guests?.error?<p>Guest records unavailable.</p>:!(guests?.data?.length)?<p>No public checkout payments.</p>:guests.data.map((row:{id:string;programme_slug:string;kind:string;amount_sen:number;state:string;buyer_email:string|null;paid_at:string|null;claimed_by:string|null})=><article className="portal-card" key={row.id}><h3>{format(row.amount_sen)} · {row.programme_slug} / {row.kind}</h3><p>{row.state} · {row.buyer_email??'Awaiting checkout'}</p><p>{row.claimed_by?'Account linked':'Awaiting account registration'} · {row.paid_at??'Not paid'}</p></article>)}</section>}
 <section className="portal-section"><h2>One-time payment history</h2>{rows.error?<p role="alert">Payment records unavailable.</p>:!rows.data?.length?<p>No Stripe payment records.</p>:rows.data.map(row=><article className="portal-card" key={row.id}><p className="eyebrow">{row.state} · {row.billing_month.slice(0,7)}</p><h3>{format(row.amount_sen)}</h3><p>Reference: {row.id}</p>{!student&&<p>Learner: {row.student_id}</p>}{row.state==='REVIEW'&&<p>Payment requires administrative reconciliation.</p>}</article>)}</section>
 </main></div>;
}
