'use server';
import { notFound, redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { readAccount } from '@/lib/auth/account';
import { hasRoute } from '@/lib/auth/policy';
import { parseUuid, parsePrice } from '@/lib/admin/policy';
import { billingEnabled, billingRoute } from '@/lib/billing/config';
import { billingMonth, fileMetadata, fileSignature, qrBucket, receiptBucket } from '@/lib/billing/policy';
import { createClient } from '@/lib/supabase/server';

async function requireWorkspace(route: string) {
  if (!billingEnabled() || !billingRoute(route)) notFound();
  const result=await readAccount();
  if(result.status!=='active'||!hasRoute(result.account.roles,route))notFound();
  return result.account;
}
const path=(role:string)=>'/dashboard/'+role+'/payments';
export async function issueInvoice(form:FormData) {
  await requireWorkspace('super-admin');
  const student=parseUuid(form.get('student')),month=billingMonth(form.get('month'));
  if(!student||!month)redirect(path('super-admin')+'?notice=invalid');
  const client=await createClient();
  const {data,error}=await client.rpc('qa_issue_invoice',{p_student:student,p_month:month});
  redirect(path('super-admin')+'?notice='+(!error&&data?'issued':'failed'));
}
type UploadResult = {ok:true;id:string;path:string;token:string|null;bucket:string}|{ok:false;message:string};
export async function prepareUpload(kind:'qr'|'receipt',target:string,name:string,mime:string,size:number):Promise<UploadResult> {
  await requireWorkspace(kind==='qr'?'super-admin':'student');
  if((kind!=='qr'&&kind!=='receipt')||typeof target!=='string'||typeof name!=='string'||typeof mime!=='string'||!fileMetadata(name,mime,size,kind==='qr'))return {ok:false,message:'Unsupported file or size.'};
  const client=await createClient();
  let id:string|null=null,objectPath:string|null=null;
  if(kind==='qr') {
    if(target.trim().length<1||target.trim().length>100)return {ok:false,message:'Enter payee name.'};
    const created=await client.rpc('qa_prepare_qr',{p_payee:target.trim(),p_mime:mime});
    if(!created.error&&created.data) {
      id=created.data;
      const row=await client.from('payment_settings').select('qr_path').eq('id',id).single();
      objectPath=row.data?.qr_path??null;
    }
  } else {
    const invoice=parseUuid(target);
    if(!invoice)return {ok:false,message:'Invalid invoice.'};
    const reserved=await client.rpc('qa_reserve_receipt',{p_invoice:invoice,p_mime:mime});
    if(!reserved.error&&reserved.data) {
      id=reserved.data;
      const row=await client.from('payment_receipts').select('object_path').eq('id',id).single();
      objectPath=row.data?.object_path??null;
    }
  }
  if(!id||!objectPath)return {ok:false,message:'Unable to reserve upload. Check eligibility or existing attempt.'};
  const bucket=kind==='qr'?qrBucket:receiptBucket;
  // Recover a successful upload interrupted before confirmation; never overwrite.
  const storage=client.storage.from(bucket);
  const existing=await storage.info(objectPath);
  if(!existing.error&&existing.data)return {ok:true,id,path:objectPath,token:null,bucket};
  const signed=await storage.createSignedUploadUrl(objectPath,{upsert:false});
  if(signed.error||!signed.data)return {ok:false,message:'Could not start private upload.'};
  return {ok:true,id,path:objectPath,token:signed.data.token,bucket};
}
export async function finishUpload(kind:'qr'|'receipt',idValue:string) {
  await requireWorkspace(kind==='qr'?'super-admin':'student');
  if(kind!=='qr'&&kind!=='receipt')return {ok:false,message:'Invalid upload.'};
  const id=parseUuid(idValue);
  if(!id)return {ok:false,message:'Invalid upload.'};
  const client=await createClient();
  const object=kind==='qr'?
    await client.from('payment_settings').select('qr_path,mime').eq('id',id).single():
    await client.from('payment_receipts').select('object_path,mime').eq('id',id).single();
  if(object.error||!object.data)return {ok:false,message:'Upload unavailable.'};
  const objectPath='qr_path' in object.data?object.data.qr_path:object.data.object_path;
  const downloaded=await client.storage.from(kind==='qr'?qrBucket:receiptBucket).download(objectPath);
  if(downloaded.error||!downloaded.data||!fileMetadata(objectPath,object.data.mime,downloaded.data.size,kind==='qr')||
     !fileSignature(new Uint8Array(await downloaded.data.slice(0,8).arrayBuffer()),object.data.mime))return {ok:false,message:'File contents could not be validated. Contact administrator.'};
  const done=kind==='qr'?await client.rpc('qa_activate_qr',{p_id:id}):await client.rpc('qa_submit_receipt',{p_receipt:id});
  if(done.error||done.data!==true)return {ok:false,message:'Upload not confirmed. Retry confirmation.'};
  revalidatePath(path(kind==='qr'?'super-admin':'student'));
  return {ok:true,message:kind==='qr'?'QR saved for QA invoices.':'Receipt submitted for verification.'};
}
export async function reviewReceipt(form:FormData) {
  const route=form.get('route');
  if(route!=='admin'&&route!=='super-admin')notFound();
  await requireWorkspace(route);
  const id=parseUuid(form.get('receipt'));
  const decision=form.get('decision');
  const reason=form.get('reason'),reference=form.get('reference');
  const amount=parsePrice(form.get('amount'));
  if(!id||(decision!=='approve'&&decision!=='reject')||typeof reason!=='string'||reason.trim().length<1||reason.length>500||typeof reference!=='string'||reference.length>100||
    (decision==='approve'&&(amount===null||reference.trim().length<4)))redirect(path(route)+'?notice=invalid');
  const client=await createClient();
  if(decision==='approve'){
    const receipt=await client.from('payment_receipts').select('object_path,mime,status').eq('id',id).single();
    if(receipt.error||!receipt.data)redirect(path(route)+'?notice=failed');
    const downloaded=await client.storage.from(receiptBucket).download(receipt.data.object_path);
    if(downloaded.error||!downloaded.data||!fileMetadata(receipt.data.object_path,receipt.data.mime,downloaded.data.size)||!fileSignature(new Uint8Array(await downloaded.data.slice(0,8).arrayBuffer()),receipt.data.mime))redirect(path(route)+'?notice=invalid-file');
  }
  const result=await client.rpc('qa_review_receipt',{p_receipt:id,p_approve:decision==='approve',p_amount_sen:amount??0,p_reference:reference,p_reason:reason.trim()});
  redirect(path(route)+'?notice='+(!result.error&&result.data?'reviewed':'failed'));
}
