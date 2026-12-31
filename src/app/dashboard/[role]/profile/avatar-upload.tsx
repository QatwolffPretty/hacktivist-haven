'use client';
import { useEffect, useRef, useState } from 'react';
import { useFormStatus } from 'react-dom';

function UploadButton({ready}:{ready:boolean}){
 const {pending}=useFormStatus();
 return <button type="submit" className="btn secondary" disabled={!ready||pending}>{pending?'UPLOADING…':'UPLOAD PHOTO'}</button>;
}
async function preparePhoto(file:File){
 if(file.size>30*1024*1024)throw new Error('Choose a photo smaller than 30 MB.');
 const url=URL.createObjectURL(file);
 try{
  const img=new window.Image();
  img.src=url;
  await img.decode();
  if(!img.naturalWidth||!img.naturalHeight)throw new Error('Invalid image.');
  const scale=Math.min(1,768/Math.max(img.naturalWidth,img.naturalHeight));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
  canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
  const ctx=canvas.getContext('2d');
  if(!ctx)throw new Error('Image processing unavailable.');
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(img,0,0,canvas.width,canvas.height);
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',0.84));
  if(!blob||blob.size>2097152)throw new Error('Photo could not be compressed.');
  return new File([blob],'avatar.jpg',{type:'image/jpeg'});
 }finally{URL.revokeObjectURL(url);}
}
export function AvatarUpload({action}:{action:(form:FormData)=>Promise<void>}){
 const [file,setFile]=useState<File|null>(null),[preview,setPreview]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(false);
 const sequence=useRef(0);
 useEffect(()=>{if(!file){setPreview('');return;}const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url);},[file]);
 return <form className="auth-form" action={async(form)=>{if(!file){setError('Choose a photo first.');return;}form.set('avatar',file);await action(form);}}>
 <label>Profile picture<input type="file" accept="image/*,.heic,.heif" disabled={loading} onChange={async(e)=>{const n=++sequence.current;const chosen=e.target.files?.[0];setFile(null);setError('');if(!chosen){setLoading(false);return;}setLoading(true);try{const converted=await preparePhoto(chosen);if(n===sequence.current)setFile(converted);}catch{if(n===sequence.current)setError('This photo could not be opened. Try a JPG or PNG, or convert the HEIC photo to JPEG in Files.');}finally{if(n===sequence.current)setLoading(false);}}}/></label>
 {loading&&<p role="status">Preparing photo…</p>}
 {preview&&<img src={preview} alt="Profile photo preview" width={104} height={104} style={{objectFit:'cover',border:'1px solid #743236'}}/>}
 {file&&<p role="status">Photo ready. Tap Upload Photo to save.</p>}
 {error&&<p role="alert">{error}</p>}
 <UploadButton ready={!!file&&!loading}/>
 </form>;
}
