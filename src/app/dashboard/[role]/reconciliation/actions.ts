'use server';
import {notFound,redirect} from 'next/navigation';
import {readAccount} from '@/lib/auth/account';
import {hasRoute} from '@/lib/auth/policy';
import {parseUuid,parsePrice} from '@/lib/admin/policy';
import {billingMonth} from '@/lib/billing/policy';
import {manualPaymentWritesEnabled} from '@/lib/billing/config';
import {createClient} from '@/lib/supabase/server';
const path='/dashboard/super-admin/reconciliation';
async function requireWrite() {
  if(!manualPaymentWritesEnabled())notFound();
  const account=await readAccount();
  if(account.status!=='active'||!hasRoute(account.account.roles,'super-admin'))notFound();
  const db=await createClient();
  const gate=await db.rpc('manual_reconciliation_open');
  if(gate.error||gate.data!==true)notFound();
  return db;
}
export async function recordPayment(form:FormData) {
  const db=await requireWrite();
  const student=parseUuid(form.get('student')),month=billingMonth(form.get('month')),amount=parsePrice(form.get('amount')),received=form.get('received'),reference=form.get('reference');
  if(!student||!month||amount===null||amount<1||amount>1000000||typeof received!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(received)||typeof reference!=='string'||! /^[A-Z0-9][A-Z0-9._/-]{3,99}$/.test(reference.trim().toUpperCase())||form.get('confirmed')!=='yes')redirect(path+'?notice=invalid');
  const result=await db.rpc('record_manual_payment',{p_student:student,p_month:month,p_amount_sen:amount,p_received:received,p_reference:reference.trim()});
  redirect(path+'?notice='+(!result.error&&result.data?'recorded':'failed'));
}
export async function voidPayment(form:FormData) {
  const db=await requireWrite();
  const id=parseUuid(form.get('id')),reason=form.get('reason');
  if(!id||typeof reason!=='string'||!reason.trim()||reason.length>500||form.get('confirmed')!=='yes')redirect(path+'?notice=invalid');
  const result=await db.rpc('void_manual_payment',{p_id:id,p_reason:reason.trim()});
  redirect(path+'?notice='+(!result.error&&result.data?'voided':'failed'));
}
