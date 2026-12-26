import 'server-only';
import Stripe from 'stripe';
import { productionCoreAllowed } from '@/lib/release/policy';
import { matchesStripePrice, stripePriceFor, verifyLiveStripePayload, type ActivePlan, type StripeBillingChoice } from './stripe-policy';

// Restricted live SDK; configuration fails closed outside designated production.
export function liveStripe() {
  const key=process.env.STRIPE_SECRET_KEY;
  if(!productionCoreAllowed(process.env)||!key||!key.startsWith('rk_live_'))throw new Error('Stripe live configuration unavailable');
  return new Stripe(key,{apiVersion:'2026-12-16.endive',maxNetworkRetries:2,timeout:10000});
}
export async function verifyLiveCataloguePrice(plan:ActivePlan,choice:StripeBillingChoice) {
  const expected=stripePriceFor(plan,choice);
  if(!expected)return null;
  const price=await liveStripe().prices.retrieve(expected.id);
  return matchesStripePrice(expected,price)?expected:null;
}
export function verifiedLiveStripeEvent(rawBody:string,signature:string) {
  const secret=process.env.STRIPE_WEBHOOK_SECRET;
  if(!secret||!secret.startsWith('whsec_')||!signature)throw new Error('Stripe signature unavailable');
  const stripe=liveStripe();
  return verifyLiveStripePayload((raw,sig,key)=>stripe.webhooks.constructEvent(raw,sig,key),rawBody,signature,secret);
}
