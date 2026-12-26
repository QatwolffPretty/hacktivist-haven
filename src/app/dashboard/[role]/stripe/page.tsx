import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {Brand} from '@/components/brand';
import {readAccount} from '@/lib/auth/account';
import {hasRoute} from '@/lib/auth/policy';
import {createClient} from '@/lib/supabase/server';
import {stripeCheckoutEnabled,stripeWebhookEnabled} from '@/lib/billing/stripe-live';
import {beginCheckout} from './actions';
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
 const {notice}=await searchParams;
 const format=(sen:number)=>new Intl.NumberFormat('en-MY',{style:'currency',currency:'MYR'}).format(sen/100);
 const now=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit'}).format(new Date());
 return <div className="portal"><header className="portal-top"><Brand/><span className="portal-label">FINANCE / STRIPE LIVE</span><Link className="btn secondary" href={'/dashboard/'+role}>BACK TO DASHBOARD</Link></header><main className="portal-main grid-bg" style={{maxWidth:1200,margin:'auto'}}>
 <p className="eyebrow">MEMBERSHIP / VERIFIED PAYMENT</p><h1>{student?'Membership payments.':'Stripe payment records.'}</h1>
 {notice==='returned'&&<p role="status">Checkout returned. Access is granted only after Stripe verifies payment. Refresh this page to check status.</p>}
 {notice==='cancelled'&&<p role="status">Checkout closed. No access is granted until payment is verified.</p>}
 {notice==='unavailable'&&<p role="alert">Checkout unavailable or existing payment requires review. Contact HH before attempting another payment.</p>}
 {student&&<section className="portal-card"><h2>Breaking Barriers 2027</h2><p>Pay one calendar month at a time. No automatic renewal.</p>
 {stripeCheckoutEnabled()&&gate.data===true&&!gate.error&&!plan.error&&plan.data&&!rows.error?<form className="auth-form" action={beginCheckout}><label>Billing month (Malaysia time)<input type="month" min={now>'2027-01'?now:'2027-01'} name="month" required/></label><button type="submit" className="btn primary">PAY {format(plan.data)} VIA STRIPE</button></form>:<p>Payment is not yet available for your account. Eligibility and programme approval are required.</p>}</section>}
 <section className="portal-section"><h2>Payment history</h2>{rows.error?<p role="alert">Payment records unavailable.</p>:!rows.data?.length?<p>No Stripe payment records.</p>:rows.data.map(row=><article className="portal-card" key={row.id}><p className="eyebrow">{row.state} · {row.billing_month.slice(0,7)}</p><h3>{format(row.amount_sen)}</h3><p>Reference: {row.id}</p>{!student&&<p>Learner: {row.student_id}</p>}{row.state==='REVIEW'&&<p>Payment requires administrative reconciliation.</p>}</article>)}</section>
 </main></div>;
}
