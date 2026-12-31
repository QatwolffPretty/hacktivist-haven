import Image from 'next/image';
import Link from 'next/link';
import {createClient as createServiceClient} from '@supabase/supabase-js';
import {PrintDocument} from './print-document';
import {adminFinanceDocuments} from './finance-records';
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

type FinanceDocument={id:string;month:string|null;programme:string;amount:number;paid:string|null;method:string;studentName?:string;email?:string};
const docMoney=(sen:number)=>new Intl.NumberFormat('en-MY',{style:'currency',currency:'MYR'}).format(sen/100);
const docDate=(v:string|null)=>!v?'Not recorded':v.length===10?new Intl.DateTimeFormat('en-MY',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(v+'T00:00:00Z')):new Intl.DateTimeFormat('en-MY',{dateStyle:'medium',timeZone:'Asia/Kuala_Lumpur'}).format(new Date(v));
const docMonth=(v:string|null)=>v?new Intl.DateTimeFormat('en-MY',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(v+'T00:00:00Z')):'One-time checkout';
// Only called after readAccount has verified an active student and confirmed email.
// All service-role queries are restricted to that account; never accept an ID or email from a form.
async function studentDocuments(id:string,email:string):Promise<FinanceDocument[]>{
 if(!stripeWebhookEnabled())throw new Error('Finance unavailable');
 const db=createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_STRIPE_SERVER_SECRET!,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const [manual,archive,orders,subs,claimed,unclaimed,plans]=await Promise.all([
  db.from('manual_payment_records').select('id,programme_name,billing_month,amount_sen,received_on,bank_reference,voided_at').eq('student_id',id),
  db.from('manual_transfer_evidence').select('id,programme,billing_month,amount_sen,received_on,bank_reference').eq('student_email',email.trim().toLowerCase()),
  db.from('stripe_orders').select('id,plan_id,billing_month,amount_sen,paid_at').eq('student_id',id).eq('state','PAID').not('paid_at','is',null),
  db.from('stripe_subscriptions').select('id,plan_id').eq('student_id',id),
  db.from('stripe_guest_orders').select('id,programme_slug,kind,amount_sen,paid_at').eq('claimed_by',id).eq('state','PAID').not('paid_at','is',null),
  db.from('stripe_guest_orders').select('id,programme_slug,kind,amount_sen,paid_at').eq('buyer_email',email.trim().toLowerCase()).is('claimed_by',null).eq('state','PAID').not('paid_at','is',null),
  db.from('membership_plans').select('id,programme_slug,kind')
 ]);
 if([manual,archive,orders,subs,claimed,unclaimed,plans].some(r=>r.error))throw new Error('Finance records unavailable');
 const periods=(subs.data??[]).length?await db.from('stripe_recurring_periods').select('id,reservation_id,billing_month,amount_sen,paid_at').in('reservation_id',(subs.data??[]).map(s=>s.id)).eq('state','PAID').not('paid_at','is',null):{data:[],error:null};
 if(periods.error)throw new Error('Finance records unavailable');
 const programme=(planId:string)=>{const plan=plans.data?.find(x=>x.id===planId);return plan?(names[plan.programme_slug]||plan.programme_slug)+(plan.kind==='TRIAL'?' — Trial':''):'Membership';};
 const refs=new Set((manual.data??[]).map(r=>String(r.bank_reference??'').trim().toUpperCase()).filter(Boolean));
 const result:FinanceDocument[]=[
  ...(manual.data??[]).filter(r=>!r.voided_at).map(r=>({id:'manual-'+r.id,month:r.billing_month,programme:r.programme_name,amount:r.amount_sen,paid:r.received_on,method:'Bank transfer (recorded by HH)'})),
  ...(archive.data??[]).filter(r=>!refs.has(String(r.bank_reference??'').trim().toUpperCase())).map(r=>({id:'transfer-'+r.id,month:r.billing_month,programme:r.programme,amount:r.amount_sen,paid:r.received_on,method:'Bank transfer (recorded by HH)'})),
  ...(orders.data??[]).map(r=>({id:'stripe-'+r.id,month:r.billing_month,programme:programme(r.plan_id),amount:r.amount_sen,paid:r.paid_at,method:'Stripe'})),
  ...(periods.data??[]).map(r=>({id:'renewal-'+r.id,month:r.billing_month,programme:programme(subs.data?.find(s=>s.id===r.reservation_id)?.plan_id??''),amount:r.amount_sen,paid:r.paid_at,method:'Stripe automatic renewal'})),
  ...[...(claimed.data??[]),...(unclaimed.data??[])].map(r=>({id:'checkout-'+r.id,month:r.programme_slug==='special-breaking-barriers-2027'&&r.kind==='MONTHLY'?'2027-01-01':null,programme:(names[r.programme_slug]||r.programme_slug)+(r.kind==='TRIAL'?' — Trial':''),amount:r.amount_sen,paid:r.paid_at,method:'Stripe checkout'}))
 ];
 return result.sort((a,b)=>(b.month??b.paid??'').localeCompare(a.month??a.paid??'')||(b.paid??'').localeCompare(a.paid??''));
}
function documentNumber(row:FinanceDocument,kind:'invoice'|'receipt'){return 'HH-'+(kind==='invoice'?'INV':'RCT')+'-'+row.id.toUpperCase();}
function DocumentPage({rows,doc,kind,studentName,email,admin=false,filter=''}:{rows:FinanceDocument[];doc?:string;kind?:string;studentName:string;email:string;admin?:boolean;filter?:string}){
 const row=rows.find(r=>r.id===doc);
 if(doc&&(!row||!['invoice','receipt'].includes(kind??'')))notFound();
 const type=kind==='receipt'?'receipt':'invoice';
 const base=admin?'/dashboard/super-admin/stripe':'/dashboard/student/stripe';
 const visible=filter?rows.filter(r=>[r.studentName,r.email,r.programme,r.month,r.id].some(v=>v?.toLowerCase().includes(filter.toLowerCase()))):rows;
 return <main className="portal-main grid-bg" style={{maxWidth:1120,margin:'auto',minWidth:0}}>
 {row?<><div className="hh-document-controls actions"><Link className="btn secondary" href={base+"?view=documents"}>BACK TO DOCUMENTS</Link><PrintDocument/></div><article className="hh-finance-document" aria-label={type==='invoice'?'Paid invoice':'Payment receipt'}>
   <div className="hh-doc-header">
     <div className="hh-doc-brand">
       <Image src="/brand/hh.png" alt="Hacktivist Haven logo" width={68} height={64} unoptimized priority />
       <div><strong>HACKTIVIST HAVEN</strong><span>A Nexaris.my managed division</span><span>hacktivisthaven.tech</span></div>
     </div>
     <div className="hh-doc-title"><h1>{type==='invoice'?'PAID INVOICE':'PAYMENT RECEIPT'}</h1><span className="hh-doc-paid">PAID</span></div>
   </div>
   <div className="hh-doc-details">
     <section className="hh-doc-recipient">
       <h2>{type==='invoice'?'Bill to':'Received from'}</h2>
       <strong>{row.studentName||studentName||row.email||email||'Not recorded'}</strong>
       {(row.email||email)&&<p>{row.email||email}</p>}
     </section>
     <dl className="hh-doc-meta">
       <div><dt>{type==='invoice'?'Invoice number':'Receipt number'}</dt><dd className="hh-doc-reference">{documentNumber(row,type)}</dd></div>
       <div><dt>Payment recorded</dt><dd>{docDate(row.paid)}</dd></div>
       <div><dt>Billing period</dt><dd>{docMonth(row.month)}</dd></div>
       <div><dt>Payment method</dt><dd>{row.method}</dd></div>
     </dl>
   </div>
   <table className="hh-doc-items">
     <thead><tr><th scope="col">Description</th><th scope="col">Amount (MYR)</th></tr></thead>
     <tbody><tr><td><strong>{row.programme}</strong><span>{docMonth(row.month)}</span></td><td>{docMoney(row.amount)}</td></tr></tbody>
   </table>
   <div className="hh-doc-totals">
     <div className="hh-doc-amount"><span>{type==='invoice'?'Total paid':'Amount received'}</span><strong>{docMoney(row.amount)}</strong></div>
     {type==='invoice'&&<div className="hh-doc-balance"><span>Balance due</span><strong>RM0.00</strong></div>}
   </div>
   <div className="hh-doc-footer">
     <p className="hh-doc-crossref"><strong>Related {type==='invoice'?'receipt':'invoice'}</strong><span>{documentNumber(row,type==='invoice'?'receipt':'invoice')}</span></p>
     <p>Generated from the recorded payment. This document is a payment acknowledgement from Hacktivist Haven, not a tax invoice.{row.id.startsWith('transfer-')?' For roster-based transfers, the recorded date is the application form submission date.':''}</p>
     <div className="hh-doc-footer-brand"><strong>HACKTIVIST HAVEN</strong><span>hacktivisthaven.tech</span></div>
   </div>
 </article><style>{`
 .hh-document-controls{max-width:850px;margin:0 auto;display:flex;flex-wrap:wrap;gap:10px}
 .hh-finance-document{--doc-red:#a90d20;--doc-ink:#1c242c;--doc-muted:#53606b;--doc-line:#dce1e5;box-sizing:border-box;width:100%;max-width:850px;margin:20px auto 0;padding:clamp(20px,4.5vw,46px);border:1px solid #dce1e5;border-top:5px solid var(--doc-red);background:#fff;color:var(--doc-ink);font:14px/1.5 Arial,Helvetica,sans-serif;box-shadow:0 14px 40px #0003;print-color-adjust:exact;-webkit-print-color-adjust:exact;overflow-wrap:anywhere}
 .hh-finance-document *{box-sizing:border-box}
 .hh-finance-document strong,.hh-finance-document h1,.hh-finance-document h2{color:var(--doc-ink)}
 .hh-finance-document p{color:var(--doc-muted);font:inherit;margin:0}
 .hh-doc-header{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:24px;padding-bottom:26px;border-bottom:1px solid var(--doc-line)}
 .hh-doc-brand{display:flex;align-items:center;gap:12px;min-width:0}
 .hh-doc-brand img{width:64px;height:64px;object-fit:contain;flex:none}
 .hh-doc-brand strong{display:block;font-size:17px;line-height:1.25;font-weight:800;letter-spacing:.025em}
 .hh-doc-brand span{display:block;color:var(--doc-muted);font-size:11px;line-height:1.5;margin-top:3px}
 .hh-doc-title{text-align:right;flex:none;margin-left:auto}
 .hh-finance-document .hh-doc-title h1{font-size:clamp(20px,3vw,29px);font-weight:800;line-height:1.13;letter-spacing:-.035em;margin:0 0 12px}
 .hh-doc-paid{display:inline-block;background:#e9f5ed;color:#17613b;border:1px solid #b9d8c6;border-radius:3px;font-size:10px;font-weight:800;letter-spacing:.12em;padding:5px 11px}
 .hh-doc-details{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:28px;margin:27px 0 32px}
 .hh-finance-document .hh-doc-recipient h2,.hh-doc-meta dt{font:700 10px/1.4 Arial,Helvetica,sans-serif;text-transform:uppercase;letter-spacing:.08em;color:var(--doc-muted);margin:0 0 5px}
 .hh-doc-recipient strong{display:block;font-size:17px;line-height:1.4;margin-bottom:5px}
 .hh-doc-recipient p{font-size:12px;overflow-wrap:anywhere}
 .hh-doc-meta{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px 18px;margin:0;padding:0}
 .hh-doc-meta div:first-child{grid-column:1/-1}
 .hh-doc-meta dd{margin:0;font-weight:600;font-size:12px;line-height:1.45}
 .hh-doc-meta .hh-doc-reference{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:10.5px;overflow-wrap:anywhere}
 .hh-doc-items{width:100%;table-layout:fixed;border-collapse:collapse;margin:0;font:inherit}
 .hh-doc-items th{background:#eff1f3;color:var(--doc-ink);font-size:10px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;padding:13px 15px;text-align:left;border-top:2px solid var(--doc-red)}
 .hh-doc-items th:last-child,.hh-doc-items td:last-child{text-align:right;width:29%;white-space:normal}
 .hh-doc-items td{color:var(--doc-ink);padding:17px 15px;border-bottom:1px solid var(--doc-line);vertical-align:top;font-size:13px}
 .hh-doc-items td strong{display:block;font-weight:650;font-size:14px;line-height:1.45}
 .hh-doc-items td span{display:block;font-size:12px;color:var(--doc-muted);margin-top:5px}
 .hh-doc-items td:last-child{font-weight:700;font-variant-numeric:tabular-nums}
 .hh-doc-totals{width:min(100%,330px);margin:23px 0 32px auto;break-inside:avoid}
 .hh-doc-amount,.hh-doc-balance{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:13px 15px}
 .hh-doc-amount{background:#f6eff0;border-left:3px solid var(--doc-red);font-size:13px;font-weight:700}
 .hh-doc-amount strong{color:var(--doc-red);font-size:clamp(17px,3vw,23px);font-weight:800;white-space:nowrap;font-variant-numeric:tabular-nums}
 .hh-doc-balance{border-bottom:1px solid var(--doc-line);font-size:12px}
 .hh-doc-footer{border-top:1px solid var(--doc-line);padding-top:18px;break-inside:avoid}
 .hh-finance-document .hh-doc-crossref{font-size:11px;margin-bottom:9px}
 .hh-doc-crossref strong{display:block;margin-bottom:3px;font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:var(--doc-muted)}
 .hh-doc-crossref span{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:10px;overflow-wrap:anywhere}
 .hh-doc-footer p{font-size:11px;line-height:1.55}
 .hh-doc-footer-brand{display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px;color:var(--doc-muted);font-size:10px;margin-top:18px}
 .hh-doc-footer-brand strong{font-size:10px;letter-spacing:.055em}
 @media(max-width:640px){.hh-doc-header{flex-wrap:wrap;gap:18px}.hh-doc-title{text-align:left;flex:1 1 100%;margin-left:0}.hh-doc-details{grid-template-columns:minmax(0,1fr);gap:19px;margin:22px 0}.hh-doc-brand img{width:53px;height:53px}.hh-doc-items th,.hh-doc-items td{padding:11px 8px}.hh-doc-items th:last-child,.hh-doc-items td:last-child{width:33%}.hh-doc-items th{font-size:9px}.hh-doc-items td{font-size:12px}.hh-doc-items td strong{font-size:13px}}
 @page{size:A4 portrait;margin:12mm}
 @media print{
  html,body{background:#fff!important;color:#1c242c!important;margin:0!important;padding:0!important;height:auto!important;min-height:0!important}
  body:has(.hh-finance-document)>.skip-link,.hh-dashboard-shell:has(.hh-finance-document)>.portal-top,.hh-dashboard-shell:has(.hh-finance-document) .portal-side,.hh-document-controls{display:none!important}
  .hh-dashboard-shell:has(.hh-finance-document),.hh-dashboard-shell:has(.hh-finance-document)>.portal-layout,.hh-dashboard-content:has(.hh-finance-document),.portal-main:has(.hh-finance-document){display:block!important;background:#fff!important;margin:0!important;padding:0!important;min-height:0!important;height:auto!important;width:100%!important;max-width:none!important;overflow:visible!important}
  .hh-finance-document{width:100%!important;max-width:none!important;margin:0!important;padding:10mm!important;border:0;box-shadow:none!important;border-top:4px solid var(--doc-red)!important;font-size:12px;break-inside:avoid}
  .hh-doc-header{flex-wrap:nowrap;gap:18px}.hh-doc-title{text-align:right;flex:none;margin-left:auto}.hh-finance-document .hh-doc-title h1{font-size:26px}.hh-doc-details{grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:22px;margin:24px 0}.hh-doc-brand img{width:58px;height:58px}.hh-doc-items th:last-child,.hh-doc-items td:last-child{width:29%}.hh-doc-totals{margin-bottom:24px}
 }
 `}</style></>:<>
 <p className="eyebrow">FINANCE</p><h1 style={{fontSize:'clamp(2rem,4vw,3.25rem)'}}>Invoice & Receipt</h1><p>View and print documents for verified or HH-recorded payments. Choose Print / Save as PDF to keep a copy.</p>{admin&&<form method="get" action={base} style={{display:'flex',gap:8,flexWrap:'wrap'}}><input type="hidden" name="view" value="documents"/><label>Search student, email, month or programme <input name="q" defaultValue={filter} /></label><button className="btn secondary" type="submit">SEARCH</button>{filter&&<Link href={base+'?view=documents'} className="btn secondary">CLEAR</Link>}</form>}<Panel title="Paid payment history">{visible.length===0?<p>{admin?'No matching payment records.':'No paid records have been linked to your account yet. If you paid manually, contact HH with your receipt and account email.'}</p>:<RecordTable headers={[...(admin?['Student / customer']:[]),'Billing month','Programme','Amount','Paid on','Method','Documents']} rows={visible.map(r=>({id:r.id,cells:[...(admin?[<>{r.studentName||'Not recorded'}<small style={{display:'block',color:'#aaa'}}>{r.email}</small></>]:[]),docMonth(r.month),r.programme,docMoney(r.amount),docDate(r.paid),r.method,<div style={{display:'grid',gap:8}}><Link className="work-link" href={'?view=documents&doc='+r.id+'&kind=invoice'}>Invoice</Link><Link className="work-link" href={'?view=documents&doc='+r.id+'&kind=receipt'}>Receipt</Link></div>]}))}/>}</Panel></>}
 </main>;
}

export const dynamic='force-dynamic';
export const metadata={title:'Live payments',robots:{index:false,follow:false}};
export default async function StripePaymentPage({params,searchParams}:{params:Promise<{role:string}>;searchParams:Promise<{notice?:string;view?:string;doc?:string;kind?:string;q?:string}>}){
 const {role}=await params;
 if(!stripeWebhookEnabled()||!['student','super-admin','admin'].includes(role))notFound();
 const account=await readAccount();
 if(account.status==='signed-out')redirect('/login');
 if(account.status!=='active'||!hasRoute(account.account.roles,role))notFound();
 const student=role==='student',db=await createClient();
 const search=await searchParams;
 if((student||role==='super-admin')&&search.view==='documents'){
  let docs:FinanceDocument[];
  try{docs=student?await studentDocuments(account.account.id,account.account.email):await adminFinanceDocuments();}catch{return <main className="portal-main grid-bg"><p className="eyebrow">FINANCE</p><h1>Invoice & Receipt</h1><p role="alert">Payment records are temporarily unavailable. No document has been generated from unverified data.</p></main>;}
  return <DocumentPage rows={docs} doc={search.doc} kind={search.kind} studentName={student?(account.account.profile.display_name||''):''} email={student?account.account.email:''} admin={!student} filter={typeof search.q==='string'?search.q.trim().slice(0,150):''}/>;
 }
 let query=db.from('stripe_orders').select('id,student_id,billing_month,amount_sen,state,paid_at').order('created_at',{ascending:false}).limit(50);
 if(student)query=query.eq('student_id',account.account.id);
 const rows=await query;
 const gate=student?await db.rpc('stripe_checkout_open'):{data:false,error:null};
 const plan=student?await db.rpc('stripe_checkout_quote'):{data:null,error:null};
 const recurringGate=student?await db.rpc('stripe_recurring_open'):{data:false,error:null};
 let subscriptionQuery=db.from('stripe_subscriptions').select('id,student_id,first_month,amount_sen,state').order('created_at',{ascending:false}).limit(50);
 if(student)subscriptionQuery=subscriptionQuery.eq('student_id',account.account.id);
 const subscriptions=await subscriptionQuery;
 const periodQuery=db.from('stripe_recurring_periods').select('id,reservation_id,billing_month,amount_sen,state,paid_at').order('billing_month',{ascending:false}).limit(50);
 const periods=student?(subscriptions.data?.length?await periodQuery.in('reservation_id',subscriptions.data.map(s=>s.id)):{data:[],error:subscriptions.error}):await periodQuery;
 const guests=student?null:await (db as any).from('stripe_guest_orders').select('id,programme_slug,kind,amount_sen,state,buyer_email,paid_at,claimed_by').order('created_at',{ascending:false}).limit(100);
 const {notice}=await searchParams;
 const format=(sen:number)=>new Intl.NumberFormat('en-MY',{style:'currency',currency:'MYR'}).format(sen/100);
 const now=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit'}).format(new Date());

 const today=new Date(),myt=new Date(today.getTime()+8*3600000);
 let renewalMonth=new Date(Date.UTC(myt.getUTCFullYear(),myt.getUTCMonth()+1,1));
 if(renewalMonth.getTime()<Date.UTC(2027,1,1))renewalMonth=new Date(Date.UTC(2027,1,1));
 let firstCharge=new Date(Date.UTC(renewalMonth.getUTCFullYear(),renewalMonth.getUTCMonth()-1,24));
 if(firstCharge.getTime()<=today.getTime()+3600000){renewalMonth=new Date(Date.UTC(renewalMonth.getUTCFullYear(),renewalMonth.getUTCMonth()+1,1));firstCharge=new Date(Date.UTC(renewalMonth.getUTCFullYear(),renewalMonth.getUTCMonth()-1,24));}
 const firstChargeLabel=new Intl.DateTimeFormat('en-MY',{dateStyle:'long',timeZone:'Asia/Kuala_Lumpur'}).format(firstCharge);
 const renewalMonthLabel=new Intl.DateTimeFormat('en-MY',{month:'long',year:'numeric',timeZone:'UTC'}).format(renewalMonth);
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
 {student&&<p><Link className="work-link" href="?view=documents">View Invoice & Receipt</Link></p>}
 {student&&<Panel title="Automatic monthly renewal">
 <p>Set up your payment method securely on Stripe. The first scheduled charge for new subscriptions is {firstChargeLabel} for {renewalMonthLabel}; following charges occur on the 24th of each month for the next billing month, around 8 AM Malaysia time, until cancelled. Review the exact date and amount at Stripe Checkout. A verified first-month payment is shown in Invoice & Receipt.</p>
 {recurringCheckoutEnabled()&&recurringGate.data===true&&!recurringGate.error&&!subscriptions.error&&(!subscriptions.data?.length||subscriptions.data.every(row=>row.state==='RESERVED'))&&plan.data?<form className="auth-form" action={beginRecurring}><label><input type="checkbox" name="consent" value="yes" required/> I consent to {format(plan.data)} monthly automatic renewal on the 24th for the following month until cancelled.</label><button type="submit" className="btn primary">CONTINUE TO STRIPE — SET UP PAYMENT METHOD</button></form>:<p>Automatic renewal setup is not available yet, or a subscription already exists. Check your status below. Contact HH if your first payment has not been linked.</p>}</Panel>}
 {student&&<Panel title="Breaking Barriers 2027"><p>Use automatic monthly renewal below to save your payment details securely with Stripe. If you prefer a one-time payment, choose an unpaid month only.</p>
 {stripeCheckoutEnabled()&&gate.data===true&&!gate.error&&!plan.error&&plan.data&&!rows.error?<form className="auth-form" action={beginCheckout}><label>Billing month (Malaysia time)<input type="month" min={now>'2027-01'?now:'2027-01'} name="month" required/></label><button type="submit" className="btn primary">PAY {format(plan.data)} VIA STRIPE</button></form>:<p>One-time checkout is unavailable. If you have already paid, check Invoice & Receipt or contact HH to reconcile your payment.</p>}</Panel>}


 {!student&&<Panel title="Public checkout payments">{guests?.error?<p role="alert">Guest records unavailable.</p>:<>{paidGuests.length?guestTable(paidGuests):<p>No verified public payments yet.</p>}{otherGuests.length>0&&<details style={{marginTop:20}}><summary style={{cursor:'pointer',fontSize:14,marginBottom:12}}>Other checkout records ({otherGuests.length})</summary>{guestTable(otherGuests)}</details>}</>}</Panel>}
 <Panel title="Automatic renewals">{subscriptions.error?<p role="alert">Subscription records unavailable.</p>:!subscriptions.data?.length?<p>No subscription records.</p>:<><RecordTable headers={['Monthly amount','Status','First billing month',...(student?[]:['Learner reference'])]} rows={subscriptions.data.map(r=>({id:r.id,cells:[format(r.amount_sen),<Status state={r.state}/>,r.first_month.slice(0,7),...(!student?[r.student_id]:[])]}))}/>{student&&subscriptions.data.filter(r=>['ACTIVE','PAST_DUE','REVIEW'].includes(r.state)).map(r=><form key={r.id} className="auth-form" action={stopRecurring}><label><input type="checkbox" name="confirm" value="yes" required/> Stop future automatic renewals.</label><button type="submit" className="btn secondary">CANCEL RENEWAL</button></form>)}</>}</Panel>
 <Panel title="Recurring payment history">{periods.error?<p role="alert">Recurring payment records unavailable.</p>:!periods.data?.length?<p>No recurring payments.</p>:<RecordTable headers={['Billing month','Amount','Status','Paid (MYT)','Reference']} rows={periods.data.map(r=>({id:r.id,cells:[r.billing_month.slice(0,7),format(r.amount_sen),<Status state={r.state}/>,date(r.paid_at),r.id]}))}/>}</Panel>
 <Panel title="One-time payment history">{rows.error?<p role="alert">Payment records unavailable.</p>:!rows.data?.length?<p>No Stripe payment records.</p>:<RecordTable headers={['Billing month','Amount','Status','Paid (MYT)',...(student?[]:['Learner reference']),'Reference']} rows={rows.data.map(r=>({id:r.id,cells:[r.billing_month.slice(0,7),format(r.amount_sen),<Status state={r.state}/>,date(r.paid_at),...(!student?[r.student_id]:[]),r.id]}))}/>}</Panel>
 </main></div>;
}

