import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { liveStripe } from '@/lib/billing/stripe-server';
import { stripeWebhookEnabled } from '@/lib/billing/stripe-live';
import { readAccount } from '@/lib/auth/account';
import { hasRoute } from '@/lib/auth/policy';
import type Stripe from 'stripe';
import { products, destinationFor, type CartItem, type Settings, type Variant, type ShippingRate, type ProductPhoto } from './catalogue';

function db(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_STRIPE_SERVER_SECRET;
 if(!url||!key?.startsWith('sb_secret_'))throw new Error('Store unavailable');
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
}
type Line={sku:string;name:string;size:string;price_sen:number;quantity:number};
type Order={id:string;shipping_destination:string|null;items:Line[];subtotal_sen:number;shipping_sen:number;total_sen:number;payment_status:string;fulfillment_status:string;session_id:string|null;created_at:string;paid_at:string|null;customer_email:string|null;shipping_address:unknown;tracking:string|null};
const photoBucket='hh-merch-product-photos';
type PhotoRow={id:string;product_id:string;position:number;path:string;alt:string;uploaded:boolean};
async function merchandisePhotos(client:ReturnType<typeof db>):Promise<ProductPhoto[]|null>{
 const r=await client.from('hh_merch_photos').select('id,product_id,position,path,alt,uploaded').order('position');
 if(r.error)return null;
 return (r.data as PhotoRow[]).map(p=>({id:p.id,product_id:p.product_id,position:p.position,alt:p.alt,src:p.uploaded?client.storage.from(photoBucket).getPublicUrl(p.path).data.publicUrl:p.path}));
}
export async function storefront(){
 try{
  const client=db();const [s,v,r,photos]=await Promise.all([client.from('hh_merch_settings').select('enabled,shipping_sen').eq('id',1).single(),client.from('hh_merch_variants').select('sku,stock,enabled'),client.from('hh_merch_shipping_rates').select('destination,fee_sen,enabled'),merchandisePhotos(client)]);
  if(s.error||v.error||r.error)throw new Error('Store unavailable');
  const settings=s.data as Settings;
  return {enabled:settings.enabled&&stripeWebhookEnabled()&&process.env.HH_ENABLE_MERCH_CHECKOUT==='true',rates:r.data as ShippingRate[],variants:v.data as Variant[],photos};
 }catch{return {enabled:false,rates:[] as ShippingRate[],variants:[] as Variant[],photos:null};}
}
function site(){const url=new URL(process.env.HH_AUTH_SITE_URL??'');if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw new Error('Invalid origin');return url.origin;}
function id(obj:string|{id:string}|null|undefined){return typeof obj==='string'?obj:obj?.id??null;}
export async function startMerchCheckout(items:CartItem[],location:string,expectedFee:number){
 const destination=destinationFor(location);if(!destination||!Number.isSafeInteger(expectedFee)||expectedFee<0)throw new Error('Select a valid quoted destination');
 if(!stripeWebhookEnabled()||process.env.HH_ENABLE_MERCH_CHECKOUT!=='true'||!Array.isArray(items)||items.length<1||items.length>10||items.some(i=>!i||typeof i.sku!=='string'||i.sku.length>40||!Number.isInteger(i.quantity)||i.quantity<1||i.quantity>10)||new Set(items.map(i=>i.sku)).size!==items.length)throw new Error('Invalid or unavailable checkout');
 const client=db();
 const {data,error}=await client.rpc('hh_merch_reserve_destination',{p_items:items,p_destination:destination.id,p_expected_fee:expectedFee});
 if(error||!data)throw new Error('Unavailable stock or shipping');
 const order=data as Order;
 const stripe=liveStripe();let session:Stripe.Checkout.Session|undefined;
 try{
  session=await stripe.checkout.sessions.create({
   mode:'payment',line_items:order.items.map(item=>({quantity:item.quantity,price_data:{currency:'myr',unit_amount:item.price_sen,product_data:{name:item.name+(item.size==='Standard'?'':' / '+item.size)}}})),
   client_reference_id:order.id,metadata:{hh_flow:'hh_merchandise',hh_order:order.id},payment_intent_data:{metadata:{hh_flow:'hh_merchandise',hh_order:order.id}},
   integration_identifier:'hh_merch_ktbapzrq',adaptive_pricing:{enabled:false},
   shipping_address_collection:{allowed_countries:[destination.country]},shipping_options:[{shipping_rate_data:{display_name:'Delivery — '+destination.label,type:'fixed_amount',fixed_amount:{amount:order.shipping_sen,currency:'myr'}}}],
   phone_number_collection:{enabled:true},expires_at:Math.floor(Date.now()/1000)+3600,
   success_url:site()+'/merchandise?notice=returned',cancel_url:site()+'/merchandise?notice=cancelled',
  },{idempotencyKey:'hh-merch-'+order.id});
  if(!session.livemode||session.status!=='open'||session.currency!=='myr'||session.amount_subtotal!==order.subtotal_sen||!session.url)throw new Error('Checkout mismatch');
  const url=new URL(session.url);if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com')throw new Error('Invalid checkout URL');
  const bind=await client.from('hh_merch_orders').update({session_id:session.id}).eq('id',order.id).eq('payment_status','PENDING').select('id').single();
  if(bind.error)throw new Error('Order not bound');
  return url.href;
 }catch{
  // Never return a live session with an unrecorded order. Release only after confirmed expiry.
  if(session?.id){try{const expired=await stripe.checkout.sessions.expire(session.id);if(expired.status==='expired')await client.rpc('hh_merch_release',{p_order:order.id,p_status:'EXPIRED'});}catch{/* operator review */}}
  throw new Error('Checkout unavailable');
 }
}
function matchesShippingDestination(location:string|null,address:{country?:string|null;state?:string|null}|null|undefined){
 if(!location)return true; // legacy orders only
 const expected=destinationFor(location);if(!expected||!address||address.country!==expected.country)return false;
 if(expected.country!=='MY')return true;
 const state=(address.state??'').toUpperCase().replace(/[^A-Z0-9]/g,'');
 const sabah=['SABAH','MY12','12','SBH'];const sarawak=['SARAWAK','MY13','13','SWK'];const labuan=['LABUAN','WILAYAHPERSEKUTUANLABUAN','FEDERALTERRITORYOFLABUAN','MY15','15'];
 const west=['JOHOR','KEDAH','KELANTAN','MELAKA','MALACCA','NEGERISEMBILAN','PAHANG','PENANG','PULAUPINANG','PERAK','PERLIS','SELANGOR','TERENGGANU','KUALALUMPUR','WILAYAHPERSEKUTUANKUALALUMPUR','FEDERALTERRITORYOFKUALALUMPUR','PUTRAJAYA','WILAYAHPERSEKUTUANPUTRAJAYA','FEDERALTERRITORYOFPUTRAJAYA','01','02','03','04','05','06','07','08','09','10','11','14','16','MY01','MY02','MY03','MY04','MY05','MY06','MY07','MY08','MY09','MY10','MY11','MY14','MY16'];
 return (location==='MY-WEST'?west:location==='MY-SABAH'?sabah:location==='MY-SARAWAK'?sarawak:labuan).includes(state);
}
export async function processMerchEvent(event:Stripe.Event):Promise<boolean>{
 if(!event.livemode||event.account||event.context)throw new Error('Invalid event');
 const stripe=liveStripe();
 if(['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed','checkout.session.expired'].includes(event.type)){
  const obj=event.data.object as Stripe.Checkout.Session;
  if(obj.metadata?.hh_flow!=='hh_merchandise')return false;
  const session=await stripe.checkout.sessions.retrieve(obj.id);
  const orderId=session.metadata?.hh_order;
  if(!orderId||session.metadata?.hh_flow!=='hh_merchandise'||session.client_reference_id!==orderId||!session.livemode||session.mode!=='payment'||session.currency!=='myr')throw new Error('Invalid merchandise session');
  const client=db(),found=await client.from('hh_merch_orders').select('*').eq('id',orderId).eq('session_id',session.id).single();
  if(found.error||!found.data)throw new Error('Order not bound');
  const order=found.data as Order;
  if(session.amount_total!==order.total_sen)throw new Error('Amount mismatch');
  if(session.payment_status==='paid'&&session.status==='complete'){
   const intent=id(session.payment_intent);if(!intent)throw new Error('Missing payment intent');
   const pi=await stripe.paymentIntents.retrieve(intent,{expand:['latest_charge']});
   if(!pi.livemode||pi.status!=='succeeded'||pi.amount_received!==order.total_sen||pi.currency!=='myr'||!pi.latest_charge||typeof pi.latest_charge==='string')throw new Error('Payment not verified');
   const charge=pi.latest_charge;
   const shipping=session.collected_information?.shipping_details??null;
   const next=charge.refunded||charge.amount_refunded>0||charge.disputed||!matchesShippingDestination(order.shipping_destination,shipping?.address)?'REVIEW':'PAID';
   // REVIEW is sticky; a retry cannot overwrite risk / dispatch records.
   const result=await client.from('hh_merch_orders').update({payment_status:next,paid_at:new Date(charge.created*1000).toISOString(),payment_intent:intent,customer_email:session.customer_details?.email??null,shipping_address:shipping,customer_phone:session.customer_details?.phone??null,receipt_url:charge.receipt_url??null}).eq('id',orderId).eq('payment_status','PENDING');
   if(result.error)throw new Error('Payment update failed');
  }else if(session.status==='expired'||event.type==='checkout.session.async_payment_failed'){
   const result=await client.rpc('hh_merch_release',{p_order:orderId,p_status:session.status==='expired'?'EXPIRED':'FAILED'});if(result.error)throw new Error('Inventory release failed');
  }
  return true;
 }
 if(['charge.refunded','charge.dispute.created','radar.early_fraud_warning.created'].includes(event.type)){
  const obj=event.data.object as Stripe.Charge|Stripe.Dispute|Stripe.Radar.EarlyFraudWarning;
  const chargeId=event.type==='charge.refunded'?obj.id:id((obj as Stripe.Dispute|Stripe.Radar.EarlyFraudWarning).charge);
  if(!chargeId)return false;
  const charge=await stripe.charges.retrieve(chargeId);const intent=id(charge.payment_intent);if(!intent)return false;
  const payment=await stripe.paymentIntents.retrieve(intent);if(payment.metadata.hh_flow!=='hh_merchandise')return false;
  const result=await db().from('hh_merch_orders').update({payment_status:'REVIEW'}).eq('id',payment.metadata.hh_order).neq('payment_status','EXPIRED').neq('payment_status','FAILED');
  if(result.error)throw new Error('Risk update failed');return true;
 }
 return false;
}
export async function requireMerchAdmin(){const result=await readAccount();if(result.status!=='active'||!hasRoute(result.account.roles,'super-admin'))throw new Error('Forbidden');}
export async function adminMerch(){
 await requireMerchAdmin();const client=db();
 const [settings,variants,orders,rates,photos]=await Promise.all([client.from('hh_merch_settings').select('*').eq('id',1).single(),client.from('hh_merch_variants').select('*').order('sku'),client.from('hh_merch_orders').select('*').order('created_at',{ascending:false}).limit(200),client.from('hh_merch_shipping_rates').select('destination,fee_sen,enabled'),merchandisePhotos(client)]);
 if(settings.error||variants.error||orders.error||rates.error)throw new Error('Store database unavailable');
 return {settings:settings.data as Settings,variants:variants.data as (Variant&{name:string;size:string;price_sen:number})[],orders:orders.data as Order[],rates:rates.data as ShippingRate[],photos};
}
export async function changeMerchSettings(form:FormData){
 await requireMerchAdmin();const enabled=form.get('enabled')==='on';
 const r=await db().from('hh_merch_settings').update({enabled}).eq('id',1);if(r.error)throw new Error('Unable to update');
}
export async function changeMerchShippingRate(form:FormData){
 await requireMerchAdmin();const destination=destinationFor(String(form.get('destination')??''));
 const raw=String(form.get('fee')??'').trim();
 const fee=raw===''?null:Math.round(Number(raw)*100);
 if(!destination|| (fee!==null&&(!/^\d+(?:\.\d{1,2})?$/.test(raw)||!Number.isSafeInteger(fee)||fee<0||fee>1000000)))throw new Error('Invalid shipping fee');
 const enabled=form.get('enabled')==='on';if(enabled&&fee===null)throw new Error('Enter delivery fee first');
 const r=await db().from('hh_merch_shipping_rates').update({fee_sen:fee,enabled}).eq('destination',destination.id).select('destination').single();if(r.error)throw new Error('Unable to update rate');
}
export async function changeMerchVariant(form:FormData){
 await requireMerchAdmin();const sku=String(form.get('sku')??''),raw=String(form.get('stock')??'').trim(),stock=sku==='gift-Standard'?null:Number(raw);
 if(stock!==null&&(raw===''||!Number.isInteger(stock)||stock<0||stock>100000))throw new Error('Invalid stock');
 const r=await db().from('hh_merch_variants').update({stock,enabled:form.get('enabled')==='on'}).eq('sku',sku).select('sku').single();if(r.error)throw new Error('Unable to update');
}
export async function changeMerchFulfillment(form:FormData){
 await requireMerchAdmin();const id=String(form.get('id')??''),status=String(form.get('status')??''),tracking=String(form.get('tracking')??'').trim();
 if(!['PROCESSING','SHIPPED','DELIVERED'].includes(status)||tracking.length>150||(status==='SHIPPED'&&!tracking))throw new Error('Invalid fulfillment');
 const expected=status==='PROCESSING'?'UNFULFILLED':status==='SHIPPED'?'PROCESSING':'SHIPPED';
 const r=await db().from('hh_merch_orders').update({fulfillment_status:status,tracking:tracking||null}).eq('id',id).eq('payment_status','PAID').eq('fulfillment_status',expected).select('id').single();if(r.error)throw new Error('Order not eligible');
}

export async function addMerchPhoto(form:FormData){
 await requireMerchAdmin();
 const product=products.find(p=>p.id===form.get('product'));
 const file=form.get('photo');
 if(!product||!(file instanceof File)||file.size<12||file.size>3*1024*1024)throw new Error('Select an image up to 3 MB');
 const bytes=new Uint8Array(await file.arrayBuffer());
 const jpg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 const png=[137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b);
 const webp=String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';
 const format=jpg?'jpeg':png?'png':webp?'webp':null;
 if(!format||file.type!=='image/'+format)throw new Error('Use JPG, PNG or WebP');
 const client=db();
 const current=await client.from('hh_merch_photos').select('position').eq('product_id',product.id);
 if(current.error)throw new Error('Gallery unavailable');
 const used=new Set((current.data??[]).map(p=>p.position as number));
 const position=Array.from({length:12},(_,i)=>i+1).find(i=>!used.has(i));
 if(position===undefined)throw new Error('Maximum 12 photos per product');
 const path=product.id+'/'+crypto.randomUUID()+'.'+format;
 const upload=await client.storage.from(photoBucket).upload(path,bytes,{contentType:'image/'+format,upsert:false,cacheControl:'300'});
 if(upload.error)throw new Error('Upload failed');
 const row=await client.from('hh_merch_photos').insert({product_id:product.id,position,path,uploaded:true,alt:product.name+' product photo '+position});
 if(row.error){await client.storage.from(photoBucket).remove([path]);throw new Error('Unable to save photo');}
}
export async function removeMerchPhoto(form:FormData){
 await requireMerchAdmin();
 const photo=String(form.get('photo_id')??'');
 if(!/^[0-9a-f-]{36}$/i.test(photo))throw new Error('Invalid photo');
 const client=db();
 const deleted=await client.from('hh_merch_photos').delete().eq('id',photo).select('path,uploaded').single();
 if(deleted.error)throw new Error('Unable to remove photo');
 if(deleted.data.uploaded){const cleanup=await client.storage.from(photoBucket).remove([deleted.data.path]);if(cleanup.error)throw new Error('Photo removed from gallery; storage cleanup failed');}
}
