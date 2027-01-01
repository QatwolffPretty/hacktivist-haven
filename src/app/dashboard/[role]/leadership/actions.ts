'use server';
import { requireLeadershipAdmin } from '@/lib/leadership/data';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { Json } from '@/lib/supabase/database.types';
import { safeUrl, type Profile } from '@/lib/leadership/model';
const base='/dashboard/super-admin/leadership';
async function upload(db:Awaited<ReturnType<typeof requireLeadershipAdmin>>,file:FormDataEntryValue|null,bucket:string,extension:string){
 if(!(file instanceof File)||!file.size)return '';
 if(file.size>3*1024*1024)throw new Error('File exceeds 3 MB');
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(extension==='pdf'&&(!file.type.includes('pdf')||new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-'))throw new Error('PDF required');
 if(extension==='webp'&&(file.type!=='image/webp'||new TextDecoder().decode(bytes.slice(0,4))!=='RIFF'||new TextDecoder().decode(bytes.slice(8,12))!=='WEBP'))throw new Error('WebP required');
 const key=crypto.randomUUID()+'.'+extension;
 const {error}=await db.storage.from(bucket).upload(key,file,{upsert:false,contentType:extension==='pdf'?'application/pdf':'image/webp'});if(error)throw error;return key;
}
export async function saveLeadership(form:FormData){
 const db=await requireLeadershipAdmin();
 if([...form.values()].reduce((n,v)=>n+(v instanceof File?v.size:0),0)>3*1024*1024)throw new Error('Combined uploads must be below 3 MB. Save smaller batches.');
 const raw=String(form.get('profile')||'');if(raw.length>160000)throw new Error('Profile too large');
 const p=JSON.parse(raw) as Profile;
 if(!p.name?.trim()||!p.designation?.trim()||!p.biography?.trim()||!p.seoTitle?.trim()||!p.seoDescription?.trim()||!Array.isArray(p.credentials)||!Array.isArray(p.initiatives)||!Array.isArray(p.socials))throw new Error('Invalid profile');
 const portrait=await upload(db,form.get('portraitFile'),'hh-leadership-portraits','webp');if(portrait)p.portrait=portrait;
 for(const [i,c] of p.credentials.entries()){
  c.verificationUrl=safeUrl(c.verificationUrl);
  const original=await upload(db,form.get('original-'+i),'hh-leadership-originals','pdf');if(original)c.original=original;
  const approved=await upload(db,form.get('approved-'+i),'hh-leadership-approved','pdf');if(approved){c.approved=approved;c.privacyReviewed=false}
 }
 const {error}=await db.from('leadership_draft').upsert({id:1,content:p as unknown as Json,updated_at:new Date().toISOString()});if(error)throw error;
 revalidatePath(base);redirect(base+'?saved=1');
}
export async function publishLeadership(){const db=await requireLeadershipAdmin();const {error}=await db.rpc('publish_leadership');if(error)throw error;for(const path of [base,'/','/about/founder','/sitemap.xml'])revalidatePath(path);redirect(base+'?published=1')}
export async function unpublishLeadership(){const db=await requireLeadershipAdmin();const {error}=await db.rpc('unpublish_leadership');if(error)throw error;for(const path of [base,'/','/about/founder','/sitemap.xml'])revalidatePath(path);redirect(base+'?unpublished=1')}
