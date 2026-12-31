import 'server-only';
import {createClient as createServiceClient} from '@supabase/supabase-js';
import {readAccount} from '@/lib/auth/account';
import {stripeWebhookEnabled} from '@/lib/billing/stripe-live';

export type AdminFinanceDocument={id:string;month:string|null;programme:string;amount:number;paid:string|null;method:string;studentName:string;email:string};
type Raw=Record<string,unknown>;
const str=(v:unknown)=>typeof v==='string'?v:'';
const names:Record<string,string>={adult:'Adult training',student:'IT Student training',kids:'Kids training','special-breaking-barriers-2027':'Breaking Barriers 2027'};
const ref=(v:unknown)=>str(v).trim().toUpperCase();
const paidMonth=(v:string|null)=>!v?null:v.length===10?v.slice(0,7):new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',timeZone:'Asia/Kuala_Lumpur'}).format(new Date(v));
export function financeTotals(rows:AdminFinanceDocument[], now=new Date()){
 const month=new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',timeZone:'Asia/Kuala_Lumpur'}).format(now);
 const paid=rows.filter(r=>paidMonth(r.paid)===month),sum=(items:AdminFinanceDocument[])=>items.reduce((a,r)=>a+r.amount,0);
 return {month,total:sum(paid),stripe:sum(paid.filter(r=>r.method.startsWith('Stripe'))),manual:sum(paid.filter(r=>!r.method.startsWith('Stripe'))),count:paid.length,undated:sum(rows.filter(r=>!r.paid)),undatedCount:rows.filter(r=>!r.paid).length,billingMonth:sum(rows.filter(r=>r.month?.slice(0,7)===month))};
}
export async function adminFinanceDocuments():Promise<AdminFinanceDocument[]>{
 const account=await readAccount();
 if(account.status!=='active'||!account.account.roles.includes('SUPER_ADMIN')||!stripeWebhookEnabled())throw new Error('Finance unavailable');
 const db=createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_STRIPE_SERVER_SECRET!,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 // Stable pagination avoids the default PostgREST row limit and reports real failures.
 async function all(table:string,columns:string,onlyPaid=false):Promise<Raw[]>{
  const rows:Raw[]=[];
  for(let offset=0;;offset+=500){
   let query=db.from(table).select(columns).order('id',{ascending:true});
   if(onlyPaid)query=query.eq('state','PAID').not('paid_at','is',null);
   const r=await query.range(offset,offset+499);
   if(r.error)throw new Error('Finance records unavailable');
   const page=(r.data??[]) as unknown as Raw[];
   rows.push(...page);if(page.length<500)return rows;
  }
 }
 const [manual,archive,orders,periods,guests,subs,plans,profiles]=await Promise.all([
 all('manual_payment_records','id,student_id,programme_name,billing_month,amount_sen,received_on,bank_reference,voided_at'),
 all('manual_transfer_evidence','id,student_name,student_email,programme,billing_month,amount_sen,received_on,bank_reference'),
 all('stripe_orders','id,student_id,plan_id,billing_month,amount_sen,paid_at,payment_intent_id',true),
 all('stripe_recurring_periods','id,reservation_id,billing_month,amount_sen,paid_at,payment_intent_id',true),
 all('stripe_guest_orders','id,programme_slug,kind,amount_sen,paid_at,buyer_email,claimed_by,payment_intent_id',true),
 all('stripe_subscriptions','id,student_id,plan_id'),
 all('membership_plans','id,programme_slug,kind'),
 all('profiles','id,display_name')
 ]);
 const planMap=new Map(plans.map(p=>[str(p.id),p])),profileMap=new Map(profiles.map(p=>[str(p.id),str(p.display_name)])),subMap=new Map(subs.map(s=>[str(s.id),s]));
 const nameFor=(id:unknown)=>profileMap.get(str(id))||str(id)||'Not recorded';
 const programme=(planId:unknown)=>{const p=planMap.get(str(planId));return p?(names[str(p.programme_slug)]||str(p.programme_slug))+(p.kind==='TRIAL'?' — Trial':''):'Membership';};
 const bankRefs=new Set(manual.map(r=>ref(r.bank_reference)).filter(Boolean));
 const intentRefs=new Set<string>();
 const uniqueStripe=(r:Raw)=>{const key=str(r.payment_intent_id);if(!key)return true;if(intentRefs.has(key))return false;intentRefs.add(key);return true;};
 const result:AdminFinanceDocument[]=[
 ...manual.filter(r=>!r.voided_at).map(r=>({id:'manual-'+str(r.id),month:str(r.billing_month)||null,programme:str(r.programme_name),amount:Number(r.amount_sen),paid:str(r.received_on)||null,method:'Bank transfer (recorded by HH)',studentName:nameFor(r.student_id),email:''})),
 ...archive.filter(r=>!ref(r.bank_reference)||!bankRefs.has(ref(r.bank_reference))).map(r=>({id:'transfer-'+str(r.id),month:str(r.billing_month)||null,programme:str(r.programme),amount:Number(r.amount_sen),paid:str(r.received_on)||null,method:'Bank transfer (recorded by HH)',studentName:str(r.student_name),email:str(r.student_email)})),
 ...periods.filter(uniqueStripe).map(r=>{const sub=subMap.get(str(r.reservation_id));return {id:'renewal-'+str(r.id),month:str(r.billing_month)||null,programme:programme(sub?.plan_id),amount:Number(r.amount_sen),paid:str(r.paid_at)||null,method:'Stripe automatic renewal',studentName:nameFor(sub?.student_id),email:''};}),
 ...orders.filter(uniqueStripe).map(r=>({id:'stripe-'+str(r.id),month:str(r.billing_month)||null,programme:programme(r.plan_id),amount:Number(r.amount_sen),paid:str(r.paid_at)||null,method:'Stripe',studentName:nameFor(r.student_id),email:''})),
 ...guests.filter(uniqueStripe).map(r=>({id:'checkout-'+str(r.id),month:r.programme_slug==='special-breaking-barriers-2027'&&r.kind==='MONTHLY'?'2027-01-01':null,programme:(names[str(r.programme_slug)]||str(r.programme_slug))+(r.kind==='TRIAL'?' — Trial':''),amount:Number(r.amount_sen),paid:str(r.paid_at)||null,method:'Stripe checkout',studentName:r.claimed_by?nameFor(r.claimed_by):str(r.buyer_email),email:str(r.buyer_email)}))
 ];
 if(result.some(r=>!Number.isSafeInteger(r.amount)||r.amount<0))throw new Error('Invalid finance record');
 return result.sort((a,b)=>(b.month??b.paid??'').localeCompare(a.month??a.paid??'')||(b.paid??'').localeCompare(a.paid??'')||a.id.localeCompare(b.id));
}
