import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {Brand} from '@/components/brand';
import {readAccount} from '@/lib/auth/account';
import {hasRoute} from '@/lib/auth/policy';
import {billingEnabled,billingRoute} from '@/lib/billing/config';
import {qrBucket,receiptBucket} from '@/lib/billing/policy';
import {createClient} from '@/lib/supabase/server';
import {issueInvoice,reviewReceipt} from './actions';
import {PaymentUpload} from './upload';
export const dynamic='force-dynamic';
export const metadata={title:'QA payments',robots:{index:false,follow:false}};
const rm=(sen:number)=>new Intl.NumberFormat('en-MY',{style:'currency',currency:'MYR'}).format(sen/100);
const myt=(value:string|null)=>value?new Intl.DateTimeFormat('en-MY',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kuala_Lumpur'}).format(new Date(value)):'Unavailable';
const notices:Record<string,string>={issued:'QA invoice created (or existing invoice returned).',reviewed:'QA decision recorded. Approved invoices activate their membership term automatically.',invalid:'Check all required fields.',failed:'Action could not be completed. Check eligibility, QR and invoice status; duplicate references are not allowed.','invalid-file':'Receipt contents failed validation. Do not approve.'};
export default async function Payments({params,searchParams}:{params:Promise<{role:string}>;searchParams:Promise<{notice?:string,page?:string}>}) {
  const {role}=await params;
  if(!billingEnabled()||!billingRoute(role))notFound();
  const account=await readAccount();
  if(account.status==='signed-out')redirect('/login');
  if(account.status!=='active'||!hasRoute(account.account.roles,role))notFound();
  const admin=role!=='student',superAdmin=role==='super-admin';
  const query=await searchParams;const current=typeof query.page==='string'&&/^\d{1,4}$/.test(query.page)?Math.max(1,Number(query.page)):1;
  const db=await createClient();
  // A multi-role admin using the Student workspace should see only their own invoices.
  const invoiceQuery=db.from('invoices').select('*');
  const invoices=await (admin?invoiceQuery:invoiceQuery.eq('student_id',account.account.id)).order('created_at',{ascending:false}).order('id',{ascending:false}).range((current-1)*20,(current-1)*20+20);
  const rows=(invoices.data??[]).slice(0,20),ids=rows.map(i=>i.id);
  const receipts=ids.length?await db.from('payment_receipts').select('*').in('invoice_id',ids).order('created_at',{ascending:false}):{data:[],error:null};
  const memberships=ids.length?await db.from('qa_membership_status').select('invoice_id,starts_at,ends_at,activated_at,state').in('invoice_id',ids):{data:[],error:null};
  const terms=new Map((memberships.data??[]).map(m=>[m.invoice_id,m]));
  const settingsQuery=db.from('payment_settings').select('*').not('activated_at','is',null);
  const settings=admin?await settingsQuery.order('activated_at',{ascending:false}).limit(100):rows.length?await settingsQuery.in('id',[...new Set(rows.map(i=>i.settings_id))]):{data:[],error:null};
  const placements=superAdmin?await db.from('breaking_barriers_placements').select('student_id').limit(100):{data:[],error:null};
  const studentIds=[...new Set([...(placements.data??[]).map(p=>p.student_id),...rows.map(i=>i.student_id)])];
  const names=admin&&studentIds.length?await db.from('profiles').select('id,display_name').in('id',studentIds):{data:[],error:null};
  const display=(id:string)=>names.data?.find(p=>p.id===id)?.display_name||id;
  const failed=!!(invoices.error||receipts.error||settings.error||memberships.error||placements.error||names.error);
  // Read-only URLs expire after 60 s; download forces attachment instead of inline PDF.
  const receiptLinks=new Map<string,string>();
  const qrLinks=new Map<string,string>();
  if(!failed){
    await Promise.all((receipts.data??[]).filter(r=>r.status!=='RESERVED').map(async r=>{
      const signed=await db.storage.from(receiptBucket).createSignedUrl(r.object_path,60,{download:'receipt'+(r.mime==='application/pdf'?'.pdf':r.mime==='image/png'?'.png':'.jpg')});
      if(signed.data)receiptLinks.set(r.id,signed.data.signedUrl);
    }));
    if(!admin)await Promise.all((settings.data??[]).map(async s=>{
      const signed=await db.storage.from(qrBucket).createSignedUrl(s.qr_path,60,{download:'payment-qr'+(s.mime==='image/png'?'.png':'.jpg')});
      if(signed.data)qrLinks.set(s.id,signed.data.signedUrl);
    }));
  }
  return <div className="portal hh-payments"><header className="portal-top"><Brand/><span className="portal-label">FINANCE / QA</span><Link className="btn secondary" href={'/dashboard/'+role}>BACK TO DASHBOARD</Link></header>
  <main className="portal-main grid-bg" style={{maxWidth:1200,margin:'auto'}}>
    <p className="eyebrow">DUITNOW / QA ONLY</p><h1>{admin?'Payments & invoices.':'Your membership & invoices.'}</h1>
    <p className="lead">QA test records only. Do not transfer real money or upload real bank receipts. Verified QA approvals activate calendar-month membership and access to the assigned cohort schedule. No real payment, seat enrolment or course material is unlocked.</p>
    {typeof query.notice==='string'&&Object.hasOwn(notices,query.notice)&&<p className="auth-notice" role="status">{notices[query.notice]}</p>}
    {failed?<section className="portal-card"><h2>Payment data unavailable</h2><p>Retry later. No actions are available while the data cannot be verified.</p></section>:<>
      {superAdmin&&<div className="portal-panels">
        <section className="portal-card"><h2>Configure QA QR</h2><p>{settings.data?.[0]?'Latest QA payee: '+settings.data[0].payee_label:'No QA payment QR configured. Use an authorised test image only.'}</p><PaymentUpload kind="qr"/></section>
        <section className="portal-card"><h2>Issue Breaking Barriers invoice</h2><p>Price is snapshotted from the current monthly programme plan. For renewal, issue an invoice for the next billing month; each verified month is a separate term.</p>
          {!settings.data?.length?<p>Configure a QA QR before issuing invoices.</p>:!placements.data?.length?<p>No approved placed learners yet.</p>:<form className="auth-form" action={issueInvoice}>
            <label>Placed learner<select name="student" required><option value="">Select learner</option>{placements.data.map(p=><option key={p.student_id} value={p.student_id}>{display(p.student_id)}</option>)}</select></label>
            <label>Billing month (MYT)<input type="month" name="month" required/></label><button className="btn primary" type="submit">ISSUE QA INVOICE</button>
          </form>}
        </section>
      </div>}
      <section className="portal-section"><h2 style={{fontSize:'1.5rem',marginBottom:18}}>Membership & invoice history</h2>
        {!rows.length&&<div className="portal-card"><h2>No invoices yet.</h2><p>In QA, the Super Admin issues invoices only for placed Breaking Barriers learners.</p></div>}
        {rows.map(i=>{
          const term=terms.get(i.id);
          const s=settings.data?.find(p=>p.id===i.settings_id),rs=(receipts.data??[]).filter(r=>r.invoice_id===i.id);
          return <article key={i.id} className="portal-card wide">
            <p className="eyebrow">{i.status.replaceAll('_',' ')} / {i.billing_month.slice(0,7)}</p>
            <h2>{i.programme_name} · {rm(i.amount_sen)}</h2><p>Invoice {i.id} {admin?'· '+display(i.student_id):''}</p>
            {!admin&&s&&<p>QA payee: {s.payee_label} {qrLinks.has(s.id)&&<a className="work-link" href={qrLinks.get(s.id)} referrerPolicy="no-referrer">Download QA QR (expires in 60 seconds)</a>}</p>}
            {rs.map(r=><div key={r.id} style={{padding:'12px 0',borderTop:'1px solid var(--line)'}}>
              <p>Receipt: {r.status}{r.decision_reason?' · '+r.decision_reason:''}{r.reviewed_at?' · '+new Date(r.reviewed_at).toLocaleString('en-MY',{timeZone:'Asia/Kuala_Lumpur'}):''}</p>
              {receiptLinks.has(r.id)&&<a className="work-link" href={receiptLinks.get(r.id)} referrerPolicy="no-referrer">Download private receipt (60 seconds)</a>}
              {admin&&r.status==='SUBMITTED'&&<form className="auth-form" action={reviewReceipt}>
                <input type="hidden" name="route" value={role}/><input type="hidden" name="receipt" value={r.id}/>
                <label>Verified amount (RM)<input name="amount" inputMode="decimal" placeholder="0.00"/></label>
                <label>QA bank reference<input name="reference" maxLength={100}/></label>
                <label>Review reason<input name="reason" required maxLength={500}/></label>
                <div className="actions"><button className="btn primary" type="submit" name="decision" value="approve">APPROVE QA</button><button className="btn secondary" type="submit" name="decision" value="reject">REJECT</button></div>
              </form>}
            </div>)}
            {!admin&&['AWAITING_PAYMENT','REJECTED'].includes(i.status)&&<PaymentUpload kind="receipt" invoice={i.id}/>}
            {term?<div style={{padding:'12px 0',borderTop:'1px solid var(--line)'}}>
              <p className="eyebrow">QA MEMBERSHIP / {term.state??'UNAVAILABLE'}</p>
              <p>Billing period: {myt(term.starts_at)} – {myt(term.ends_at)} (MYT; end exclusive)</p>
              <p>Verified activation: {myt(term.activated_at)} (MYT)</p>
              {term.state==='ACTIVE'&&<p>{admin?'Paid term active; schedule access requires an eligible learner and current placement.':'Assigned cohort schedule access is active.'} {!admin&&<Link className="work-link" href="/dashboard/student/classes">View my classes</Link>}</p>}
              {term.state==='SCHEDULED'&&<p>Renewal is scheduled for the billing month; access starts automatically.</p>}
              {term.state==='EXPIRED'&&<p>Membership expired. Ask HH to issue the invoice for your next billing month.</p>}
            </div>:i.status==='PAID'?<p role="alert">QA payment verified; membership record missing. Contact HH for reconciliation.</p>:<p>Membership is not activated until approval.</p>}
          </article>;
        })}
        <div className="actions">{current>1&&<Link className="btn secondary" href={'?page='+(current-1)}>Previous</Link>}{(invoices.data?.length??0)>20&&<Link className="btn secondary" href={'?page='+(current+1)}>Next</Link>}</div>
      </section>
    </>}
  </main></div>;
}
