// Live Stripe identifiers are public catalogue references, not API credentials.
// PostgreSQL remains authoritative: these IDs must be checked against an active
// plan and its current price before creating a checkout.
export const stripeCatalogue = {
  'special-breaking-barriers-2027:MONTHLY': { product:'hh_breaking_barriers_2027', manual:'price_1UquDM3W3WRtjrtjXVu5odRh', auto:'price_1UquEC3W3WRtjrtj2Z8OOjto' },
  'adult:MONTHLY': { product:'hh_adult_membership', manual:'price_1UquDf3W3WRtjrtjJYPmCsX7', auto:'price_1UquEQ3W3WRtjrtjCJiKi7rZ' },
  'student:MONTHLY': { product:'hh_it_student_membership', manual:'price_1UquDv3W3WRtjrtjtbQU44nK', auto:'price_1UquEL3W3WRtjrtjaZpxgC7Z' },
  'kids:MONTHLY': { product:'hh_kids_membership', manual:'price_1UquDr3W3WRtjrtjoTbwmOTB', auto:'price_1UquEH3W3WRtjrtj8rzpHWnD' },
  'adult:TRIAL': { product:'hh_adult_trial', manual:'price_1UquE13W3WRtjrtjxf2QAqXf', auto:null },
  'student:TRIAL': { product:'hh_it_student_trial', manual:'price_1UquDa3W3WRtjrtjbeMGjUuM', auto:null },
  'kids:TRIAL': { product:'hh_kids_trial', manual:'price_1UquDl3W3WRtjrtjR5oziyTe', auto:null },
} as const;
export type StripeBillingChoice = 'manual' | 'auto';
export type ActivePlan = { programme_slug:string; kind:string; price_sen:number; active:boolean };
export function stripePriceFor(plan:ActivePlan,choice:StripeBillingChoice) {
  if (!plan.active || !Number.isSafeInteger(plan.price_sen) || plan.price_sen<=0 || !['manual','auto'].includes(choice)) return null;
  const key=plan.programme_slug+':'+plan.kind;
  if(!Object.hasOwn(stripeCatalogue,key))return null;
  const entry=stripeCatalogue[key as keyof typeof stripeCatalogue];
  const id=entry[choice];
  return id?{id,product:entry.product,amount:plan.price_sen,mode:choice==='auto'?'subscription' as const:'payment' as const}:null;
}
type ProviderPrice={id:string;product:string|{id:string};active:boolean;livemode:boolean;currency:string;unit_amount:number|null;type:string;recurring?:{interval:string;interval_count:number;usage_type?:string}|null};
export function matchesStripePrice(expected:NonNullable<ReturnType<typeof stripePriceFor>>,price:ProviderPrice) {
  const product=typeof price.product==='string'?price.product:price.product.id;
  return price.id===expected.id && product===expected.product && price.active && price.livemode && price.currency==='myr' && price.unit_amount===expected.amount &&
  (expected.mode==='subscription'?price.type==='recurring' && price.recurring?.interval==='month' && price.recurring.interval_count===1 && price.recurring.usage_type==='licensed':price.type==='one_time' && !price.recurring);
}

// Signature verification operates on raw request bytes; injected SDK permits
// offline signed-fixture tests without a configured live key or Stripe calls.
export function verifyLiveStripePayload<T extends {livemode:boolean}>(verify:(raw:string,signature:string,secret:string)=>T,raw:string,signature:string,secret:string){
 if(!signature||!secret.startsWith('whsec_'))throw new Error('Stripe signature unavailable');
 const event=verify(raw,signature,secret);
 if(!event.livemode)throw new Error('Non-live event rejected');
 return event;
}
