import {processLiveStripeEvent,stripeWebhookEnabled} from '@/lib/billing/stripe-live';
import {verifiedLiveStripeEvent} from '@/lib/billing/stripe-server';
import { processMerchEvent } from '@/lib/merchandise/server';
export const runtime='nodejs';
export async function POST(request:Request){
 if(!stripeWebhookEnabled())return new Response(null,{status:503});
 const signature=request.headers.get('stripe-signature');
 if(!signature||!request.body)return new Response(null,{status:400});
 const reader=request.body.getReader();let size=0;const chunks:Uint8Array[]=[];
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1024*1024){await reader.cancel();return new Response(null,{status:413});}chunks.push(value);}
 }catch{return new Response(null,{status:400});}
 const raw=Buffer.concat(chunks).toString('utf8');
 let event; try{event=verifiedLiveStripeEvent(raw,signature);}catch{return new Response(null,{status:400});}
 try{if(!await processMerchEvent(event))await processLiveStripeEvent(event);return new Response(null,{status:200});}catch{return new Response(null,{status:503});}
}

