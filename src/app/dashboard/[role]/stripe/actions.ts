'use server';
import {redirect} from 'next/navigation';
import {readAccount} from '@/lib/auth/account';
import {startBreakingBarriersCheckout,stripeCheckoutEnabled,startRecurringCheckout,cancelRecurring} from '@/lib/billing/stripe-live';
export async function beginCheckout(form:FormData){
 const account=await readAccount();
 if(account.status!=='active'||!account.account.roles.includes('STUDENT')||!stripeCheckoutEnabled())redirect('/login');
 const month=form.get('month');
 let target:string;
 try{if(typeof month!=='string')throw new Error('Invalid month');target=await startBreakingBarriersCheckout(account.account.id,month);}
 catch{redirect('/dashboard/student/stripe?notice=unavailable');}
 redirect(target);
}

export async function beginRecurring(form:FormData){
 const account=await readAccount();
 if(account.status!=='active'||!account.account.roles.includes('STUDENT'))redirect('/login');
 let target:string;
 try{if(form.get('consent')!=='yes')throw new Error('Consent required');target=await startRecurringCheckout(account.account.id);}
 catch{redirect('/dashboard/student/stripe?notice=unavailable');}
 redirect(target);
}
export async function stopRecurring(form:FormData){
 const account=await readAccount();
 if(account.status!=='active'||!account.account.roles.includes('STUDENT'))redirect('/login');
 try{if(form.get('confirm')!=='yes')throw new Error('Confirmation required');await cancelRecurring(account.account.id);}
 catch{redirect('/dashboard/student/stripe?notice=unavailable');}
 redirect('/dashboard/student/stripe?notice=stopped');
}
