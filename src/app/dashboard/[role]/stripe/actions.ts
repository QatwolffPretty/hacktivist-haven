'use server';
import {redirect} from 'next/navigation';
import {readAccount} from '@/lib/auth/account';
import {startBreakingBarriersCheckout,stripeCheckoutEnabled} from '@/lib/billing/stripe-live';
export async function beginCheckout(form:FormData){
 const account=await readAccount();
 if(account.status!=='active'||!account.account.roles.includes('STUDENT')||!stripeCheckoutEnabled())redirect('/login');
 const month=form.get('month');
 let target:string;
 try{if(typeof month!=='string')throw new Error('Invalid month');target=await startBreakingBarriersCheckout(account.account.id,month);}
 catch{redirect('/dashboard/student/stripe?notice=unavailable');}
 redirect(target);
}
