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
export async function processLiveStripeEvent(event:Stripe.Event){
 if(!event.livemode||event.account||event.context)throw new Error('Unexpected account event');
 const stripe=liveStripe();
 switch(event.type){
 case 'checkout.session.completed':
 case 'checkout.session.async_payment_succeeded':
 case 'checkout.session.async_payment_failed':
 case 'checkout.session.expired': {
  const session=await stripe.checkout.sessions.retrieve(event.data.object.id);
  if(session.metadata?.hh_flow!=='bb_monthly_manual')return;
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
 case 'charge.refunded':
 case 'charge.dispute.created':
 case 'radar.early_fraud_warning.created': {
  const item=event.data.object;
  const charge=event.type==='charge.refunded'?event.data.object.id:getId((item as Stripe.Dispute|Stripe.Radar.EarlyFraudWarning).charge);
  if(!charge)throw new Error('Risk charge unavailable');
  const payment=await stripe.charges.retrieve(charge);
  if(!payment.livemode)throw new Error('Invalid charge');
  const intent=getId(payment.payment_intent);
  if(intent)await rpc('stripe_risk_event',{p_event:event.id,p_intent:intent,p_reason:event.type==='charge.refunded'?'refund':event.type==='charge.dispute.created'?'dispute':'fraud_warning'});
  return;
 }
 default:return;
 }
}
