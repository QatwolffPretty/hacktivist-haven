import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { readAccount } from '@/lib/auth/account';
import { notFound } from 'next/navigation';
import type { Profile } from './model';
export async function publishedProfile(){try{const db=await createClient();const {data,error}=await db.from('leadership_public').select('content,published_at').eq('id',1).maybeSingle();if(error||!data)return null;return {profile:data.content as unknown as Profile,updated:data.published_at};}catch{return null}}
export async function requireLeadershipAdmin(){const a=await readAccount();if(a.status!=='active'||!a.account.roles.includes('SUPER_ADMIN'))notFound();return createClient()}
