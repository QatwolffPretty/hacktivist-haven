'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {createClient} from '@supabase/supabase-js';
import {fileMetadata,fileSignature} from '@/lib/billing/policy';
import {prepareUpload,finishUpload} from './actions';

export function PaymentUpload({kind,invoice}:{kind:'qr'|'receipt';invoice?:string}) {
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const router=useRouter();
  return <form className="auth-form" onSubmit={async(e)=>{
    e.preventDefault();if(busy)return;
    const form=new FormData(e.currentTarget),file=form.get('file');
    const target=kind==='qr'?String(form.get('payee')??''):invoice??'';
    if(!(file instanceof File)||!fileMetadata(file.name,file.type,file.size,kind==='qr')||!fileSignature(new Uint8Array(await file.slice(0,8).arrayBuffer()),file.type)){setMessage('Invalid file. Check extension, type and size.');return;}
    setBusy(true);setMessage('');
    try {
      const prepared=await prepareUpload(kind,target,file.name,file.type,file.size);
      if(!prepared.ok){setMessage(prepared.message);return;}
      if(prepared.token){
        const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
        if(!url||!key)throw Error('Missing configuration');
        const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
        const upload=await client.storage.from(prepared.bucket).uploadToSignedUrl(prepared.path,prepared.token,file,{contentType:file.type,upsert:false});
        if(upload.error){setMessage('Upload not completed. Retry the same file.');return;}
      }
      const result=await finishUpload(kind,prepared.id);
      setMessage(result.message);if(result.ok)router.refresh();
    }catch{setMessage('Upload unavailable. Try again.');}finally{setBusy(false);}
  }}>
    {kind==='qr'&&<label>QA payee name<input name="payee" required maxLength={100} autoComplete="off"/></label>}
    <label>{kind==='qr'?'QR image (PNG/JPG, ≤512 KB)':'Receipt (PNG/JPG/PDF, ≤5 MB)'}<input name="file" required type="file" accept={kind==='qr'?'.png,.jpg,.jpeg':'.png,.jpg,.jpeg,.pdf'}/></label>
    <button className="btn primary" disabled={busy} type="submit">{busy?'UPLOADING…':kind==='qr'?'SAVE QA QR':'SUBMIT QA RECEIPT'}</button>
    {message&&<p role="status">{message}</p>}
  </form>;
}
