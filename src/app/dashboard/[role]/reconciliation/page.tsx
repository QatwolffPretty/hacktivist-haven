import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {Brand} from '@/components/brand';
import {readAccount} from '@/lib/auth/account';
import {hasRoute} from '@/lib/auth/policy';
import {billingRoute,manualPaymentSurfaceEnabled,manualPaymentWritesEnabled} from '@/lib/billing/config';
import {createClient} from '@/lib/supabase/server';
import {recordPayment,voidPayment} from './actions';
export const dynamic='force-dynamic';
export const metadata={title:'Payment reconciliation',robots:{index:false,follow:false}};
const notices:Record<string,string>={recorded:'Verified payment recorded. No new charge was made.',voided:'Record voided. This does not refund money.',invalid:'Check the required fields and confirmation.',failed:'Unable to reconcile. Check learner eligibility, reference and billing month.'};
const rm=(sen:number)=>new Intl.NumberFormat('en-MY',{style:'currency',currency:'MYR'}).format(sen/100);
export default async function Reconciliation({params,searchParams}:{params:Promise<{role:string}>;searchParams:Promise<{notice?:string;page?:string}>}) {
 const {role}=await params;if(!manualPaymentSurfaceEnabled()||!billingRoute(role))notFound();
 const account=await readAccount();if(account.status==='signed-out')redirect('/login');if(account.status!=='active'||!hasRoute(account.account.roles,role))notFound();
 const query=await searchParams,admin=role!=='student',superAdmin=role==='super-admin';
 const current=typeof query.page==='string'&&/^\d{1,4}$/.test(query.page)?Math.max(1,Number(query.page)):1;
 const db=await createClient();
 const gate=manualPaymentWritesEnabled()?await db.rpc('manual_reconciliation_open'):{data:false,error:null};
 const open=gate.data===true&&!gate.error;
 const history=open?await db.rpc('manual_payment_history',{p_own:!admin,p_offset:(current-1)*20}):{data:[],error:null};
 const placements=open&&superAdmin?await db.from('breaking_barriers_placements').select('student_id').limit(100):{data:[],error:null};
 const ids=[...new Set([...(placements.data??[]).map(p=>p.student_id),...(admin?(history.data??[]).map(r=>r.student_id):[])])];
 const names=ids.length?await db.from('profiles').select('id,display_name').in('id',ids):{data:[],error:null};
 const name=(id:string)=>names.data?.find(p=>p.id===id)?.display_name||id;
 const failed=!!(gate.error||history.error||placements.error||names.error);
 return <div className="portal hh-payments"><header className="portal-top"><Brand/><span className="portal-label">FINANCE / RECONCILIATION</span><Link className="btn secondary" href={'/dashboard/'+role}>BACK TO DASHBOARD</Link></header>
 <main className="portal-main grid-bg" style={{maxWidth:1200,margin:'auto'}}>
 <p className="eyebrow">MANUAL DUITNOW / HISTORICAL PAYMENTS</p><h1>{admin?'Record received payments.':'Your recorded payments.'}</h1>
 <p className="lead">Reconcile a full monthly fee already received externally. This workflow does not charge a student or initiate a transfer.</p>
 {!open&&<section className="portal-card" role="status"><h2>Reconciliation locked.</h2><p>Release approval and database activation are required. Do not enter genuine receipts, bank references or payment details in this preview.</p></section>}
 {typeof query.notice==='string'&&Object.hasOwn(notices,query.notice)&&<p role="status" className="auth-notice">{notices[query.notice]}</p>}
 {failed?<section className="portal-card"><h2>Payment data unavailable.</h2><p>No changes can be made.</p></section>:<>
 {superAdmin&&<section className="portal-card"><h2>Record verified payment</h2><p>Breaking Barriers monthly fees only. Confirm the full agreed fee has cleared in your bank records. Enter the original amount and date, not the current catalogue price.</p>
 <form className="auth-form" action={recordPayment}><fieldset disabled={!open} style={{border:0,padding:0,margin:0,display:'grid',gap:14}}>
 <label>Placed learner<select name="student" required><option value="">Select learner</option>{placements.data?.map(p=><option key={p.student_id} value={p.student_id}>{name(p.student_id)}</option>)}</select></label>
 <label>Membership billing month (MYT)<input type="month" name="month" required/></label>
 <label>Full amount received (RM)<input name="amount" inputMode="decimal" placeholder="0.00" required/></label>
 <label>Original payment date (MYT)<input type="date" name="received" required/></label>
 <label>Bank transaction reference<input name="reference" maxLength={100} required/></label>
 <label><input type="checkbox" name="confirmed" value="yes" required/> I verified the full agreed monthly fee against the bank record. No duplicate entry.</label>
 <button className="btn primary" type="submit" disabled={!open||!placements.data?.length}>RECORD VERIFIED PAYMENT</button>
 </fieldset></form></section>}
 <section className="portal-section"><h2>Recorded payment history</h2>{!history.data?.length?<div className="portal-card"><p>{open?'No reconciled payments yet.':'History is unavailable until release activation.'}</p></div>:history.data.slice(0,20).map(r=><article className="portal-card" key={r.id}>
 <p className="eyebrow">{r.state} / {r.billing_month.slice(0,7)}</p><h2>{r.programme_name} · {rm(r.amount_sen)}</h2><p>Received {r.received_on} (MYT){admin?' · '+name(r.student_id):''}</p>{r.bank_reference&&admin&&<p>Reference: {r.bank_reference}</p>}
 {superAdmin&&r.state!=='VOIDED'&&<form className="auth-form" action={voidPayment}><input type="hidden" name="id" value={r.id}/><label>Correction reason<input name="reason" required maxLength={500}/></label><label><input type="checkbox" name="confirmed" value="yes" required/> Void this record and its access; no bank refund is made.</label><button className="btn secondary" type="submit">VOID RECORD</button></form>}
 </article>)}
 {open&&<div className="actions">{current>1&&<Link href={'?page='+(current-1)}>Previous</Link>}{(history.data?.length??0)>20&&<Link href={'?page='+(current+1)}>Next</Link>}</div>}</section></>}
 </main></div>;
}
