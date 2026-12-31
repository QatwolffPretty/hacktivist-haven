'use client';
import { useState } from 'react';
type Programme = {slug:string;name:string};
type ClassChoice = {id:string;title:string;programme_slug:string;cohort_code:string|null;instructor_name:string;assistant_name:string};
type NameChoice = {title:string;programme_slug:string;cohort_code:string|null};
export function ExistingCohortFields({classes,programmes}:{classes:ClassChoice[];programmes:Programme[]}) {
 const [id,setId]=useState('');
 const selected=classes.find(c=>c.id===id);
 const groups=[...new Set(classes.map(c=>c.programme_slug))];
 return <>
 <label>Cohort / Class<select name="classId" required value={id} onChange={e=>setId(e.target.value)}><option value="" disabled>Select existing cohort / class</option>{groups.map(slug=><optgroup key={slug} label={programmes.find(p=>p.slug===slug)?.name??slug}>{classes.filter(c=>c.programme_slug===slug).map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</optgroup>)}</select></label>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,210px),1fr))',gap:12}}><label>Instructor<input readOnly value={selected?.instructor_name??'Select a cohort first'}/></label><label>Trainer Assistant<input readOnly value={selected?.assistant_name??'Select a cohort first'}/></label></div>
 {selected&&<p style={{fontSize:14}}>Staff are inherited from the cohort. To change them, use Edit Class / Manage Trainer Assistant.</p>}</>;
}
export function NewCohortFields({programmes,classes}:{programmes:Programme[];classes:NameChoice[]}) {
 const [slug,setSlug]=useState(''); const [choice,setChoice]=useState(''); const [custom,setCustom]=useState('');
 const programme=programmes.find(p=>p.slug===slug);
 const special=slug==='special-breaking-barriers-2027';
 const codes=['A','B','C','D','E','F','FLEX'];
 const titleFor=(code:string)=>programme?programme.name+' — '+(code==='FLEX'?'Flex':'Class '+code):'';
 const existing=(title:string)=>classes.some(c=>c.programme_slug===slug&&c.title.trim().toLowerCase()===title.trim().toLowerCase());
 const title=choice==='custom'?custom.trim():choice?titleFor(choice):'';
 const duplicate=!!title&&existing(title);
 return <>
 <label>Programme<select name="programme" required value={slug} onChange={e=>{setSlug(e.target.value);setChoice('');setCustom('');}}><option value="" disabled>Select programme</option>{programmes.map(p=><option key={p.slug} value={p.slug}>{p.name}</option>)}</select></label>
 <label>New class<select required value={choice} disabled={!programme||special} onChange={e=>{setChoice(e.target.value);setCustom('');}}><option value="" disabled>Select new class</option>{(special?['A','B','C','FLEX']:codes).map(code=><option key={code} value={code} disabled={special||existing(titleFor(code))}>{code==='FLEX'?'Flex':'Class '+code}{special||existing(titleFor(code))?' (already exists)':''}</option>)}{!special&&<option value="custom">Custom class name</option>}</select></label>
 {special&&<p>Breaking Barriers already has Class A, B, C and Flex. Use the existing cohort form for weekly lessons.</p>}
 {choice==='custom'&&<label>Custom class name<input required maxLength={120} value={custom} onChange={e=>setCustom(e.target.value)}/></label>}
 <input type="hidden" name="title" value={special||duplicate?'':title}/>
 {duplicate&&<p role="alert">This class name already exists. Add a lesson to the existing class instead.</p>}
 {!special&&title&&!duplicate&&<p style={{fontSize:14}}>New class: {title}</p>}
 </>;
}
