import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {productionCoreAllowed} from '@/lib/release/policy';
import {liveStripe,verifyLiveCataloguePrice} from './stripe-server';
import type Stripe from 'stripe';

type Order={id:string;session_id:string|null;created_at:string;price_id:string;amount_sen:number;billing_month:string};
export const stripeCheckoutEnabled=()=>stripeWebhookEnabled()&&process.env.HH_ENABLE_STRIPE_CHECKOUT==='true';
export function stripeWebhookEnabled(){
 return productionCoreAllowed(process.env)&&process.env.HH_ENABLE_STRIPE_WEBHOOK==='true'&&
 !!process.env.STRIPE_SECRET_KEY?.startsWith('rk_live_')&&!!process.env.STRIPE_WEBHOOK_SECRET?.startsWith('whsec_')&&
 !!process.env.SUPABASE_STRIPE_SERVER_SECRET?.startsWith('sb_secret_');
}
function db(){
 if(!stripeWebhookEnabled())throw new Error('Billing unavailable');
 return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_STRIPE_SERVER_SECRET!,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
}
async function rpc(name:string,args:Record<string,unknown>){
 const result=await db().rpc(name,args);
 if(result.error)throw new Error('Billing operation unavailable');
 return result.data;
}
function site(){
 const u=new URL(process.env.HH_AUTH_SITE_URL??'');
 if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw new Error('Invalid site origin');
 return u.origin;
}
export async function startBreakingBarriersCheckout(studentId:string,month:string){
 if(!stripeCheckoutEnabled()||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))throw new Error('Checkout unavailable');
 const {data:plan,error}=await db().from('membership_plans').select('programme_slug,kind,price_sen,active').eq('programme_slug','special-breaking-barriers-2027').eq('kind','MONTHLY').single();
 if(error||!plan)throw new Error('Catalogue unavailable');
 // Private draft offer; stripe_reserve verifies the separately enabled DB gate and exact current price.
 const expected=await verifyLiveCataloguePrice({...plan,active:true},'manual');
 if(!expected)throw new Error('Catalogue mismatch');
 const order=await rpc('stripe_reserve',{p_student:studentId,p_month:month+'-01',p_amount:expected.amount,p_price:expected.id}) as Order;
 const stripe=liveStripe();
 // Stable idempotency key and request parameters on retry. Expired orders
 // require staff review rather than automatically issuing another charge.
 const session=order.session_id?await stripe.checkout.sessions.retrieve(order.session_id):await stripe.checkout.sessions.create({
  mode:'payment', line_items:[{price:order.price_id,quantity:1}],
  client_reference_id:order.id,metadata:{hh_order:order.id,hh_flow:'bb_monthly_manual'},
  integration_identifier:'hh_bb_monthly_cqhyptaz',
  adaptive_pricing:{enabled:false},
  success_url:site()+'/dashboard/student/stripe?notice=returned',
  cancel_url:site()+'/dashboard/student/stripe?notice=cancelled',
 },{idempotencyKey:'hh-bb-'+order.id});
 if(!session.livemode||session.status!=='open'||session.mode!=='payment'||session.client_reference_id!==order.id||session.currency!=='myr'||session.amount_total!==order.amount_sen||!session.url)throw new Error('Session unavailable');
 const url=new URL(session.url);if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com')throw new Error('Invalid checkout location');
 if(!await rpc('stripe_bind',{p_order:order.id,p_session:session.id}))throw new Error('Session could not be bound');
 return url.href;
}
const getId=(obj:string|{id:string}|null|undefined)=>typeof obj==='string'?obj:obj?.id??null;
const recurringFlow='bb_monthly_recurring';
type RecurringReservation={id:string;first_month:string;amount_sen:number;price_id:string;session_id:string|null;created_at:string};
export const recurringCheckoutEnabled=()=>stripeCheckoutEnabled()&&process.env.HH_ENABLE_STRIPE_RECURRING==='true';
export async function startRecurringCheckout(studentId:string){
 if(!recurringCheckoutEnabled())throw new Error('Recurring unavailable');
 const {data:plan,error}=await db().from('membership_plans').select('programme_slug,kind,price_sen,active').eq('programme_slug','special-breaking-barriers-2027').eq('kind','MONTHLY').single();
 if(error||!plan)throw new Error('Catalogue unavailable');
 const expected=await verifyLiveCataloguePrice({...plan,active:true},'auto');
 if(!expected)throw new Error('Catalogue mismatch');
 const order=await rpc('stripe_recurring_reserve',{p_student:studentId,p_amount:expected.amount,p_price:expected.id}) as RecurringReservation;
 const month=new Date(order.first_month+'T00:00:00Z');
 const anchor=Math.floor(Date.UTC(month.getUTCFullYear(),month.getUTCMonth()-1,24,0,0,0)/1000);
 const expires=Math.floor(Date.parse(order.created_at)/1000)+3600;
 if(anchor<=expires||expires<=Date.now()/1000+1800&&!order.session_id)throw new Error('Subscription signup window closed');
 const stripe=liveStripe();
 const metadata={hh_flow:recurringFlow,hh_order:order.id};
 const session=order.session_id?await stripe.checkout.sessions.retrieve(order.session_id):await stripe.checkout.sessions.create({
  mode:'subscription',line_items:[{price:order.price_id,quantity:1}],
  client_reference_id:order.id,metadata,expires_at:expires,payment_method_collection:'always',
  subscription_data:{billing_cycle_anchor:anchor,proration_behavior:'none',metadata},
  automatic_tax:{enabled:false},adaptive_pricing:{enabled:false},
  success_url:site()+'/dashboard/student/stripe?notice=returned',
  cancel_url:site()+'/dashboard/student/stripe?notice=cancelled',
 },{idempotencyKey:'hh-bb-recurring-'+order.id});
 if(!session.livemode||session.status!=='open'||session.mode!=='subscription'||session.client_reference_id!==order.id||!session.url)throw new Error('Session unavailable');
 const url=new URL(session.url);if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com')throw new Error('Invalid checkout location');
 if(!await rpc('stripe_recurring_bind',{p_order:order.id,p_session:session.id}))throw new Error('Session not bound');
 return url.href;
}
function recurringState(sub:Stripe.Subscription){
 if(sub.status==='canceled'||sub.status==='incomplete_expired')return 'CANCELLED';
 if(sub.cancel_at_period_end||sub.cancel_at)return 'CANCEL_AT_END';
 if(sub.status==='active'||sub.status==='trialing')return 'ACTIVE';
 if(sub.status==='past_due'||sub.status==='unpaid')return 'PAST_DUE';
 return 'REVIEW';
}
function recurringIdentity(sub:Stripe.Subscription){
 if(!sub.livemode||sub.metadata.hh_flow!==recurringFlow||!sub.metadata.hh_order||!getId(sub.customer))throw new Error('Invalid subscription');
 return {p_order:sub.metadata.hh_order,p_sub:sub.id,p_customer:getId(sub.customer),p_state:recurringState(sub)};
}
export async function cancelRecurring(studentId:string){
 if(!stripeWebhookEnabled())throw new Error('Billing unavailable');
 const {data,error}=await db().from('stripe_subscriptions').select('id,subscription_id,customer_id').eq('student_id',studentId).single();
 if(error||!data?.subscription_id)throw new Error('No active subscription');
 const stripe=liveStripe();
 const current=await stripe.subscriptions.retrieve(data.subscription_id);
 if(current.metadata.hh_order!==data.id||getId(current.customer)!==data.customer_id)throw new Error('Invalid ownership');
 const sub=current.status==='canceled'?current:await stripe.subscriptions.update(current.id,{cancel_at_period_end:true},{idempotencyKey:'hh-bb-cancel-'+data.id});
 if(!await rpc('stripe_recurring_sync',recurringIdentity(sub)))throw new Error('Cancellation requires reconciliation');
}
async function processRecurringInvoice(event:Stripe.Event,invoiceId:string){
 const stripe=liveStripe(),invoice=await stripe.invoices.retrieve(invoiceId);
 const subId=getId(invoice.parent?.subscription_details?.subscription);
 if(!subId)return;
 const sub=await stripe.subscriptions.retrieve(subId);
 if(sub.metadata.hh_flow!==recurringFlow)return;
 const identity=recurringIdentity(sub);
 if(!await rpc('stripe_recurring_sync',identity))throw new Error('Subscription not yet bound');
 if(event.type!=='invoice.paid'||invoice.amount_paid===0)return; // zero initial invoice grants nothing
 if(!invoice.livemode||invoice.status!=='paid'||invoice.currency!=='myr'||getId(invoice.customer)!==identity.p_customer||invoice.amount_paid!==invoice.total||invoice.amount_remaining!==0)throw new Error('Invoice payment mismatch');
 const lines=await stripe.invoices.listLineItems(invoice.id,{limit:2});
 const line=lines.data[0],price=line?.pricing?.price_details?.price;
 if(lines.has_more||lines.data.length!==1||!line||!price||line.quantity!==1||line.amount!==invoice.amount_paid||line.currency!=='myr')throw new Error('Invoice line mismatch');
 const payments=await stripe.invoicePayments.list({invoice:invoice.id,status:'paid',limit:2});
 const payment=payments.data[0],intent=getId(payment?.payment.payment_intent);
 if(payments.has_more||payments.data.length!==1||!payment.livemode||payment.currency!=='myr'||payment.amount_paid!==invoice.amount_paid||!intent)throw new Error('Verified card payment required');
 const pi=await stripe.paymentIntents.retrieve(intent,{expand:['latest_charge']});
 if(!pi.livemode||pi.status!=='succeeded'||pi.currency!=='myr'||pi.amount_received!==invoice.amount_paid||getId(pi.customer)!==identity.p_customer||!pi.latest_charge||typeof pi.latest_charge==='string')throw new Error('Payment intent mismatch');
 if(pi.latest_charge.refunded||pi.latest_charge.amount_refunded>0||pi.latest_charge.disputed)await rpc('stripe_risk_event',{p_event:event.id+'Risk',p_intent:intent,p_reason:pi.latest_charge.disputed?'dispute':'refund'});
 if(!await rpc('stripe_recurring_paid',{p_event:event.id,p_sub:sub.id,p_customer:identity.p_customer,p_invoice:invoice.id,p_intent:intent,p_price:getId(price),p_amount:invoice.amount_paid,p_start:new Date(line.period.start*1000).toISOString(),p_end:new Date(line.period.end*1000).toISOString(),p_paid_at:new Date(pi.latest_charge.created*1000).toISOString()}))throw new Error('Unbound subscription');
}
export async function processLiveStripeEvent(event:Stripe.Event){
 if(!event.livemode||event.account||event.context)throw new Error('Unexpected account event');
 const stripe=liveStripe();
 switch(event.type){
 case 'checkout.session.completed':
 case 'checkout.session.async_payment_succeeded':
 case 'checkout.session.async_payment_failed':
 case 'checkout.session.expired': {
  const session=await stripe.checkout.sessions.retrieve(event.data.object.id);
  if(session.metadata?.hh_flow===recurringFlow){
   const order=session.metadata.hh_order;
   if(!session.livemode||session.mode!=='subscription'||session.client_reference_id!==order)throw new Error('Invalid recurring checkout');
   if(session.status==='expired'){
    if(!await rpc('stripe_recurring_complete',{p_order:order,p_session:session.id,p_sub:null,p_customer:null,p_state:'EXPIRED'}))throw new Error('Unbound checkout');
   }else if(session.status==='complete'){
    const subId=getId(session.subscription);if(!subId)throw new Error('Subscription unavailable');
    const sub=await stripe.subscriptions.retrieve(subId),identity=recurringIdentity(sub);
    if(identity.p_order!==order||identity.p_customer!==getId(session.customer))throw new Error('Subscription mismatch');
    if(!await rpc('stripe_recurring_complete',{...identity,p_session:session.id}))throw new Error('Unbound checkout');
   }
   return;
  }
  if(session.metadata?.hh_flow==='hh_guest_checkout'){await processGuestSession(event,session);return;}
  if(!['bb_monthly_manual','hh_standard_manual'].includes(session.metadata?.hh_flow??''))return;
  if(!session.livemode||session.mode!=='payment'||session.currency!=='myr'||session.amount_total===null)throw new Error('Invalid payment');
  const items=await stripe.checkout.sessions.listLineItems(session.id,{limit:2});
  if(items.has_more||items.data.length!==1||items.data[0].quantity!==1||!items.data[0].price||items.data[0].amount_total!==session.amount_total)throw new Error('Invalid line items');
  const intent=getId(session.payment_intent);
  let state='PENDING',paidAt:string|null=null;
  if(session.payment_status==='paid'&&session.status==='complete'&&intent){
   const pi=await stripe.paymentIntents.retrieve(intent,{expand:['latest_charge']});
   if(!pi.livemode||pi.status!=='succeeded'||pi.currency!=='myr'||pi.amount_received!==session.amount_total||!pi.latest_charge||typeof pi.latest_charge==='string')throw new Error('Invalid paid facts');
   paidAt=new Date(pi.latest_charge.created*1000).toISOString();
   if(pi.latest_charge.refunded||pi.latest_charge.amount_refunded>0||pi.latest_charge.disputed){
    await rpc('stripe_risk_event',{p_event:event.id+'Risk',p_intent:intent,p_reason:pi.latest_charge.disputed?'dispute':'refund'});
   }
   state='PAID';
  }else if(session.status==='expired')state='EXPIRED';
  else if(event.type==='checkout.session.async_payment_failed')state='FAILED';
  if(!await rpc('stripe_session_event',{p_event:event.id,p_session:session.id,p_state:state,p_amount:session.amount_total,p_price:items.data[0].price.id,p_intent:intent,p_paid_at:paidAt}))throw new Error('Session not bound');
  return;
 }
 case 'customer.subscription.created':
 case 'customer.subscription.updated':
 case 'customer.subscription.deleted': {
  const sub=await stripe.subscriptions.retrieve(event.data.object.id);
  if(sub.metadata.hh_flow!==recurringFlow)return;
  if(!await rpc('stripe_recurring_sync',recurringIdentity(sub)))throw new Error('Subscription not yet bound');
  return;
 }
 case 'invoice.paid':
 case 'invoice.payment_failed':
 case 'invoice.payment_action_required':
  await processRecurringInvoice(event,event.data.object.id);return;
 case 'charge.refunded':
 case 'charge.dispute.created':
 case 'radar.early_fraud_warning.created': {
  const item=event.data.object;
  const charge=event.type==='charge.refunded'?event.data.object.id:getId((item as Stripe.Dispute|Stripe.Radar.EarlyFraudWarning).charge);
  if(!charge)throw new Error('Risk charge unavailable');
  const payment=await stripe.charges.retrieve(charge);
  if(!payment.livemode)throw new Error('Invalid charge');
  const intent=getId(payment.payment_intent);
  if(intent){await markGuestRisk(intent);await rpc('stripe_risk_event',{p_event:event.id,p_intent:intent,p_reason:event.type==='charge.refunded'?'refund':event.type==='charge.dispute.created'?'dispute':'fraud_warning'});}
  return;
 }
 default:return;
 }
}

export async function getStandardOptions(actor:string,programme:string,kind:string):Promise<{id:string;name:string}[]>{
 if(!stripeWebhookEnabled())return [];
 try { const options=await rpc('stripe_standard_options',{p_actor:actor,p_programme:programme,p_kind:kind});return Array.isArray(options)?options:[]; } catch { return []; }
}
export async function startStandardCheckout(actor:string,student:string,programme:string,kind:string,month:string){
 if(!['adult','student','kids'].includes(programme)||!['MONTHLY','TRIAL'].includes(kind)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))throw new Error('Invalid plan');
 const {data:plan,error}=await db().from('membership_plans').select('programme_slug,kind,price_sen,active').eq('programme_slug',programme).eq('kind',kind).single();
 if(error||!plan)throw new Error('Catalogue unavailable');
 const expected=await verifyLiveCataloguePrice(plan,'manual');
 if(!expected)throw new Error('Catalogue mismatch');
 const order=await rpc('stripe_standard_reserve',{p_actor:actor,p_student:student,p_programme:programme,p_kind:kind,p_month:month+'-01',p_amount:expected.amount,p_price:expected.id}) as Order;
 const stripe=liveStripe();
 const back=site()+'/?enrol='+programme+'&kind='+kind.toLowerCase();
 const session=order.session_id?await stripe.checkout.sessions.retrieve(order.session_id):await stripe.checkout.sessions.create({
  mode:'payment',line_items:[{price:order.price_id,quantity:1}],
  client_reference_id:order.id,metadata:{hh_order:order.id,hh_flow:'hh_standard_manual'},
  automatic_tax:{enabled:false},adaptive_pricing:{enabled:false},
  success_url:back+'&notice=returned#enrolment',cancel_url:back+'&notice=cancelled#enrolment',
 },{idempotencyKey:'hh-standard-'+order.id});
 if(!session.livemode||session.status!=='open'||session.mode!=='payment'||session.client_reference_id!==order.id||session.currency!=='myr'||session.amount_total!==order.amount_sen||!session.url)throw new Error('Session unavailable');
 const url=new URL(session.url);if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com')throw new Error('Invalid checkout location');
 if(!await rpc('stripe_standard_bind',{p_actor:actor,p_order:order.id,p_session:session.id}))throw new Error('Session could not be bound');
 return url.href;
}

const guestProgrammes=['adult','student','kids','special-breaking-barriers-2027'];
export async function startGuestCheckout(programme:string,kind:string,sessionClass?:string){
 if(!guestProgrammes.includes(programme)||!['MONTHLY','TRIAL'].includes(kind)||(programme==='special-breaking-barriers-2027'&&kind!=='MONTHLY'))throw new Error('Invalid plan');
 const client=db();
 const {data:plan,error}=await client.from('membership_plans').select('programme_slug,kind,price_sen,active').eq('programme_slug',programme).eq('kind',kind).single();
 if(error||!plan)throw new Error('Catalogue unavailable');
 if(programme==='special-breaking-barriers-2027'){
  if(new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())>'2026-12-30')throw new Error('Applications closed');
 }
 const expected=await verifyLiveCataloguePrice({...plan,active:plan.active||programme==='special-breaking-barriers-2027'},'manual');
 if(!expected)throw new Error('Catalogue mismatch');
 let selectedSession:string|null=null;
 if(sessionClass){
  if(!/^[0-9a-f-]{36}$/i.test(sessionClass))throw new Error('Invalid class');
  const from=new Date(),to=new Date(from.getTime()+366*86400000);
  const {data:scheduled,error:scheduleError}=await client.rpc('public_class_schedule',{p_start:from.toISOString(),p_end:to.toISOString()});
  const labels:Record<string,string>={adult:'Adult',student:'IT Student',kids:'Kids','special-breaking-barriers-2027':'Breaking Barriers: Women in Cybersecurity 2027'};
  if(scheduleError||!Array.isArray(scheduled)||!scheduled.some(s=>s.id===sessionClass&&s.programme===labels[programme]&&(s.seats_remaining===null||s.seats_remaining>0)))throw new Error('Class unavailable');
  selectedSession=sessionClass;
 }
 const {data:order,error:reserveError}=await client.from('stripe_guest_orders').insert({programme_slug:programme,kind,price_id:expected.id,amount_sen:expected.amount,session_class_id:selectedSession}).select('id').single();
 if(reserveError||!order)throw new Error('Checkout unavailable');
 const stripe=liveStripe();
 const session=await stripe.checkout.sessions.create({mode:'payment',line_items:[{price:expected.id,quantity:1}],client_reference_id:order.id,metadata:{hh_order:order.id,hh_flow:'hh_guest_checkout'},integration_identifier:'hh_guest_checkout_kvpmxqza',automatic_tax:{enabled:false},adaptive_pricing:{enabled:false},success_url:site()+'/register?checkout={CHECKOUT_SESSION_ID}',cancel_url:site()+'/?notice=cancelled#programmes'},{idempotencyKey:'hh-guest-'+order.id});
 if(!session.livemode||session.status!=='open'||session.mode!=='payment'||session.currency!=='myr'||session.amount_total!==expected.amount||session.client_reference_id!==order.id||!session.url)throw new Error('Session unavailable');
 const url=new URL(session.url);if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com')throw new Error('Invalid checkout location');
 const {error:bindError}=await client.from('stripe_guest_orders').update({session_id:session.id}).eq('id',order.id);
 if(bindError)throw new Error('Session not bound');
 return url.href;
}
async function processGuestSession(event:Stripe.Event,session:Stripe.Checkout.Session){
 if(!session.livemode||session.mode!=='payment'||session.currency!=='myr'||session.metadata?.hh_order!==session.client_reference_id)throw new Error('Invalid guest payment');
 const client=db(); const {data:order,error}=await client.from('stripe_guest_orders').select('*').eq('id',session.client_reference_id!).eq('session_id',session.id).single();
 if(error||!order||session.amount_total!==order.amount_sen)throw new Error('Guest checkout not bound');
 const items=await liveStripe().checkout.sessions.listLineItems(session.id,{limit:2});
 if(items.has_more||items.data.length!==1||items.data[0].quantity!==1||items.data[0].price?.id!==order.price_id||items.data[0].amount_total!==order.amount_sen)throw new Error('Guest payment mismatch');
 if(order.state==='PAID'||order.state==='REVIEW')return;
 const intent=getId(session.payment_intent);let state='PENDING',paidAt:string|null=null;
 if(session.payment_status==='paid'&&session.status==='complete'&&intent){
  const pi=await liveStripe().paymentIntents.retrieve(intent,{expand:['latest_charge']});
  if(!pi.livemode||pi.status!=='succeeded'||pi.currency!=='myr'||pi.amount_received!==order.amount_sen||!pi.latest_charge||typeof pi.latest_charge==='string')throw new Error('Guest payment facts invalid');
  paidAt=new Date(pi.latest_charge.created*1000).toISOString();state=pi.latest_charge.refunded||pi.latest_charge.amount_refunded>0||pi.latest_charge.disputed||['FAILED','EXPIRED'].includes(order.state)?'REVIEW':'PAID';
 }else if(session.status==='expired')state='EXPIRED';
 else if(event.type==='checkout.session.async_payment_failed')state='FAILED';
 const email=session.customer_details?.email?.trim().toLowerCase()??null;
 if(state==='PAID'&&!email)state='REVIEW';
 const {error:updateError}=await client.from('stripe_guest_orders').update({state,buyer_email:email,payment_intent_id:intent,paid_at:paidAt}).eq('id',order.id).in('state',['RESERVED','PENDING','FAILED','EXPIRED']);
 if(updateError)throw new Error('Guest reconciliation failed');
}
async function markGuestRisk(intent:string){
 const {error}=await db().from('stripe_guest_orders').update({state:'REVIEW'}).eq('payment_intent_id',intent);
 if(error)throw new Error('Guest payment risk reconciliation failed');
}
export async function guestSignupAllowed(email:string){
 try{return await rpc('stripe_guest_signup_allowed',{p_email:email})===true;}catch{return false;}
}
export async function guestCheckoutStatus(sessionId:string){
 if(!/^cs_live_[A-Za-z0-9]+$/.test(sessionId))return 'unknown';
 try{const {data,error}=await db().from('stripe_guest_orders').select('state').eq('session_id',sessionId).maybeSingle();return error?'unknown':data?.state??'unknown';}catch{return 'unknown';}
}
