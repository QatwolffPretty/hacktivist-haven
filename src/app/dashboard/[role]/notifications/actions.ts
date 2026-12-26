'use server';
import {notFound,redirect} from 'next/navigation';
import {readAccount} from '@/lib/auth/account';
import {hasRoute} from '@/lib/auth/policy';
import {learningWorkspaceEnabled} from '@/lib/learning/config';
import {createClient} from '@/lib/supabase/server';
import {parseUuid} from '@/lib/admin/policy';
async function ctx(f:FormData){
 const role=f.get('role'), a=await readAccount();
 if(!(await learningWorkspaceEnabled())||typeof role!=='string'||a.status!=='active'||!hasRoute(a.account.roles,role))notFound();
 return {role,db:await createClient(),base:'/dashboard/'+role+'/notifications?notice='};
}
export async function markRead(f:FormData){const {db,base}=await ctx(f), id=parseUuid(f.get('id'));if(!id)redirect(base+'failed');const r=await db.rpc('mark_notice',{p_id:id});redirect(base+(r.error||!r.data?'failed':'read'));}
export async function changePreferences(f:FormData){const {db,base}=await ctx(f);const r=await db.rpc('set_notice_preferences',{p_reminders:f.get('reminders')==='on'});redirect(base+(r.error||!r.data?'failed':'saved'));}
export async function runReminders(f:FormData){const {db,base,role}=await ctx(f);if(!['super-admin','admin'].includes(role))notFound();const r=await db.rpc('sweep_notices');redirect(base+(r.error?'failed':'swept'));}
