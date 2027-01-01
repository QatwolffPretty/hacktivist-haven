import { readAccount } from '@/lib/auth/account';
import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';
export async function GET(_request:Request,{params}:{params:Promise<{kind:string;name:string}>}){
 const {kind,name}=await params;
 if(!/^[a-f0-9-]+\.(pdf|webp)$/.test(name))return new Response(null,{status:404});
 if(kind==='original'){const a=await readAccount();if(a.status!=='active'||!a.account.roles.includes('SUPER_ADMIN'))return new Response(null,{status:404});}
 const bucket=kind==='certificate'&&name.endsWith('.pdf')?'hh-leadership-approved':kind==='portrait'&&name.endsWith('.webp')?'hh-leadership-portraits':kind==='original'&&name.endsWith('.pdf')?'hh-leadership-originals':null;
 if(!bucket)return new Response(null,{status:404});
 const db=await createClient();const {data,error}=await db.storage.from(bucket).createSignedUrl(name,60,{download:kind!=='portrait'});
 if(error||!data)return new Response(null,{status:404});
 return NextResponse.redirect(data.signedUrl,{headers:{'Cache-Control':'private, no-store'}});
}
