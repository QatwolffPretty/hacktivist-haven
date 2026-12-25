'use server';
import {notFound,redirect} from 'next/navigation';
import {readAccount} from '@/lib/auth/account';
import {hasRoute} from '@/lib/auth/policy';
import {managementEnabled} from '@/lib/admin/config';
import {parsePrice} from '@/lib/admin/policy';
import {programmeDraftsEnabled} from '@/lib/learning/config';
import {validDay} from '@/lib/learning/calendar';
import {specialSlug,draftName} from '@/lib/learning/programme-drafts';
import {createClient} from '@/lib/supabase/server';

const base='/dashboard/super-admin/programmes';
export async function createProgrammeDraft(form:FormData) {
  if(!managementEnabled()||!programmeDraftsEnabled()) notFound();
  const result=await readAccount();
  if(result.status!=='active'||!hasRoute(result.account.roles,'super-admin')) notFound();
  const slug=specialSlug(form.get('slug')),name=draftName(form.get('name')),price=parsePrice(form.get('price'));
  const closeRaw=form.get('closes'),startRaw=form.get('start');
  const closes=validDay(closeRaw),start=validDay(startRaw);
  if(!slug||!name||price===null||price<1||(closeRaw!==''&&!closes)||(startRaw!==''&&!start)||(start&&closes&&start<closes))redirect(base+'?notice=invalid');
  let saved=false;
  try {
    const client=await createClient();
    const {data,error}=await client.rpc('create_programme_draft',{p_slug:slug,p_name:name,p_price_sen:price,p_closes:closes,p_start:start});
    saved=!error&&data===true;
  }catch{/* generic message */}
  redirect(base+'?notice='+(saved?'saved':'failed'));
}
