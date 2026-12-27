import {test} from 'node:test';
import assert from 'node:assert/strict';
import Stripe from 'stripe';
import {stripeCatalogue,stripePriceFor,matchesStripePrice} from '../src/lib/billing/stripe-policy.ts';
const plan={programme_slug:'special-breaking-barriers-2027',kind:'MONTHLY',price_sen:1500,active:true};
test('seven distinct products and eleven distinct live price references',()=>{
 const items=Object.values(stripeCatalogue);
 assert.equal(items.length,7);
 const ids=items.flatMap(x=>[x.manual,...(x.auto?[x.auto]:[])]);
 assert.equal(new Set(ids).size,11);
});
test('manual one-time and auto-renewal are explicit mutually exclusive choices',()=>{
 assert.equal(stripePriceFor(plan,'manual').mode,'payment');
 assert.equal(stripePriceFor(plan,'auto').mode,'subscription');
 assert.equal(stripePriceFor({...plan,active:false},'manual'),null);
 assert.equal(stripePriceFor({...plan,programme_slug:'adult',kind:'TRIAL'},'auto'),null);
 assert.equal(stripePriceFor({...plan,programme_slug:'unknown'},'manual'),null);
 assert.equal(stripePriceFor(plan,'bad'),null);
});
test('DB price mismatch, wrong currency, test/inactive price and wrong billing period fail closed',()=>{
 const expected=stripePriceFor(plan,'auto');
 const price={id:expected.id,product:expected.product,active:true,livemode:true,currency:'myr',unit_amount:1500,type:'recurring',recurring:{interval:'month',interval_count:1,usage_type:'licensed'}};
 assert.equal(matchesStripePrice(expected,price),true);
 for(const bad of [{unit_amount:1600},{livemode:false},{active:false},{currency:'usd'},{product:'other'},{type:'one_time'},{recurring:{interval:'year',interval_count:1,usage_type:'licensed'}}])assert.equal(matchesStripePrice(expected,{...price,...bad}),false);
 assert.equal(matchesStripePrice(stripePriceFor({...plan,price_sen:2000},'auto'),price),false);
});
test('Stripe SDK verifies synthetic signed webhook and rejects tampering (no Stripe account request)',()=>{
 const sdk=new Stripe('rk_test_fixture_not_real');
 const secret='whsec_fixture_not_real';
 const payload=JSON.stringify({id:'evt_fixture',type:'checkout.session.completed',livemode:true});
 const header=sdk.webhooks.generateTestHeaderString({payload,secret});
 assert.equal(sdk.webhooks.constructEvent(payload,header,secret).id,'evt_fixture');
 assert.throws(()=>sdk.webhooks.constructEvent(payload+' ',header,secret));
});

test('raw signed Stripe fixtures accept authentic live-mode payloads only',async()=>{
 const {default:Stripe}=await import('stripe');
 const {verifyLiveStripePayload}=await import('../src/lib/billing/stripe-policy.ts');
 const stripe=new Stripe('fixture_not_a_real_key');
 const secret='whsec_offline_fixture';
 const raw=JSON.stringify({id:'evt_fixture',object:'event',livemode:true,type:'checkout.session.completed',data:{object:{}}});
 const signature=stripe.webhooks.generateTestHeaderString({payload:raw,secret});
 const verify=(body,sig,key)=>stripe.webhooks.constructEvent(body,sig,key);
 assert.equal(verifyLiveStripePayload(verify,raw,signature,secret).id,'evt_fixture');
 assert.throws(()=>verifyLiveStripePayload(verify,raw+' ',signature,secret));
 assert.throws(()=>verifyLiveStripePayload(verify,raw,signature,'whsec_wrong'));
 const nonLive=raw.replace('"livemode":true','"livemode":false');
 assert.throws(()=>verifyLiveStripePayload(verify,nonLive,stripe.webhooks.generateTestHeaderString({payload:nonLive,secret}),secret));
});
