'use client';
import {useState,useRef} from 'react';
import {useRouter} from 'next/navigation';
export default function PhotoUploader({product,remaining,upload}:{product:string;remaining:number;upload:(data:FormData)=>Promise<{ok:boolean}>}){
 const router=useRouter(),input=useRef<HTMLInputElement>(null);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy)return;
  const files=Array.from(input.current?.files??[]);
  if(!files.length||files.length>remaining){setMessage('Choose up to '+remaining+' photos.');return;}
  if(files.some(f=>f.size>3*1024*1024||!['image/jpeg','image/png','image/webp'].includes(f.type))){setMessage('Use JPG, PNG or WebP up to 3 MB each.');return;}
  setBusy(true);let saved=0;
  try{for(const file of files){const data=new FormData();data.set('product',product);data.set('photo',file);setMessage('Uploading '+(saved+1)+' of '+files.length+'…');const result=await upload(data);if(!result.ok)break;saved++;}}
  catch{/* Report number saved, including partial uploads. */}
  finally{setBusy(false);setMessage(saved+' of '+files.length+' photos uploaded.'+(saved<files.length?' Please retry the remaining photos.':''));if(input.current)input.current.value='';router.refresh();}
 }
 return <><form onSubmit={submit} className="hh-photo-uploader"><input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" aria-label={'Choose '+product+' product photos'} disabled={busy||remaining===0} required/><button type="submit" className="btn primary" disabled={busy||remaining===0}>{busy?'Uploading…':'Upload photos'}</button></form><p role="status">{message}</p></>;
}
