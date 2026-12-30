import Link from 'next/link';
import Image from 'next/image';
import {notFound,redirect} from 'next/navigation';
import {readAccount} from '@/lib/auth/account';
import {hasRoute,roleRoutes,roleLabels,newPassword,loginPassword} from '@/lib/auth/policy';
import {createClient} from '@/lib/supabase/server';
import {learningWorkspaceEnabled} from '@/lib/learning/config';
import {revalidatePath} from 'next/cache';
export const dynamic='force-dynamic';
export const metadata={title:'My profile',robots:{index:false,follow:false}};
const path=(role:string)=>'/dashboard/'+role+'/profile';
async function ownAccount(role:string){const result=await readAccount();if(result.status==='signed-out')redirect('/login');if(result.status!=='active'||!hasRoute(result.account.roles,role))notFound();return result.account;}
async function saveProfile(role:string,form:FormData){'use server';const account=await ownAccount(role);const value=form.get('name');if(typeof value!=='string'||!value.trim()||Array.from(value.trim()).length>80||/[\x00-\x1f\x7f]/.test(value))redirect(path(role)+'?notice=invalid');const db=await createClient();const result=await db.from('profiles').update({display_name:value.trim()}).eq('id',account.id).select('id').single();if(result.error||!result.data)redirect(path(role)+'?notice=failed');revalidatePath('/dashboard','layout');redirect(path(role)+'?notice=saved');}
async function changePassword(role:string,form:FormData){'use server';await ownAccount(role);const current=loginPassword(form.get('current')),password=newPassword(form.get('password'),form.get('confirm'));if(!current||!password||current===password)redirect(path(role)+'?notice=invalid-password');const db=await createClient();const {error}=await db.auth.updateUser({current_password:current,password});if(error)redirect(path(role)+'?notice=password-failed');const signout=await db.auth.signOut({scope:'global'});redirect('/login?notice='+(signout.error?'reset-warning':'reset'));}
const messages:Record<string,string>={saved:'Profile updated.',invalid:'Enter a valid name, up to 80 characters.',failed:'Profile could not be updated.','invalid-password':'Check your current password and use a different password of at least 12 characters.','password-failed':'Password could not be changed. Verify your current password or request a secure reset.'};
export default async function Profile({params,searchParams}:{params:Promise<{role:string}>;searchParams:Promise<{notice?:string}>}){
 const {role}=await params,account=await ownAccount(role),{notice}=await searchParams;
 const designation=account.roles.find(r=>roleRoutes[r]===role)!;
 const learner=designation==='STUDENT';const rankResult=learner&&await learningWorkspaceEnabled()?await (await createClient()).rpc('my_learning_rank'):null;
 const rank=learner?(rankResult?.error?'Unavailable':rankResult?.data??'Foundation'):roleLabels[designation];
 const name=account.profile.display_name?.trim()||'Your profile';const joined=new Intl.DateTimeFormat('en-MY',{month:'short',year:'numeric',timeZone:'Asia/Kuala_Lumpur'}).format(new Date(account.profile.created_at));
 const h={fontSize:'1.25rem',lineHeight:1.3,margin:'0 0 16px'} as const;
 return <main className="portal-main grid-bg" style={{maxWidth:1100,margin:'auto'}}><h1 style={{fontSize:'clamp(2rem,4vw,3rem)',marginBottom:24}}>My profile</h1>
 {notice&&Object.hasOwn(messages,notice)&&<p role="status" className="auth-notice">{messages[notice]}</p>}
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,300px),1fr))',gap:20,alignItems:'start'}}>
 <section aria-label="HH digital member card" style={{border:'1px solid #743236',background:'radial-gradient(ellipse at 85% 0%,#46191e,transparent 55%),linear-gradient(150deg,#201517,#0d0d0e 65%)',padding:24,minHeight:300,maxWidth:440,width:'100%',boxSizing:'border-box',position:'relative',overflow:'hidden'}}>
 <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:16}}><Image src="/brand/hh.png" alt="Hacktivist Haven" width={48} height={45}/><span className="eyebrow" style={{margin:0}}>HH / MEMBER ID</span></div>
 <div style={{marginTop:42}}><p style={{font:'11px var(--mono)',color:'#c3a2a4',margin:0}}>MEMBER</p><h2 style={{fontSize:'clamp(1.6rem,4vw,2.25rem)',lineHeight:1.15,margin:'8px 0',overflowWrap:'anywhere'}}>{name}</h2><p style={{fontSize:13,color:'#f36d72'}}>{roleLabels[designation]} · {account.profile.account_status}</p></div>
 <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10,borderTop:'1px solid #5e3538',paddingTop:16,marginTop:28}}><div><small style={{color:'#bba4a6'}}>DESIGNATION</small><p style={{margin:'4px 0',fontWeight:700}}>{rank}</p></div><div><small style={{color:'#bba4a6'}}>MEMBER SINCE</small><p style={{margin:'4px 0'}}>{joined}</p></div></div>
 <p style={{font:'11px var(--mono)',color:'#a69a9c',margin:'20px 0 0'}}>HH-{account.id.slice(0,8).toUpperCase()} · PRIVATE CARD</p></section>
 <div style={{display:'grid',gap:20,minWidth:0}}><section className="portal-card" style={{margin:0,padding:20}}><h2 style={h}>Personal details</h2><form className="auth-form" action={saveProfile.bind(null,role)}><label>Display name<input name="name" defaultValue={account.profile.display_name??''} maxLength={80} required autoComplete="name"/></label><label>Account email<input value={account.email} readOnly type="email"/></label><p style={{fontSize:13}}>Email is linked to your verified account and payments. Contact HH for email changes.</p><button type="submit" className="btn primary">SAVE PROFILE</button></form></section>
 <section className="portal-card" style={{margin:0,padding:20}}><h2 style={h}>Account security</h2><form className="auth-form" action={changePassword.bind(null,role)}><label>Current password<input name="current" type="password" autoComplete="current-password" required maxLength={256}/></label><label>New password<input name="password" type="password" autoComplete="new-password" minLength={12} required/></label><label>Confirm new password<input name="confirm" type="password" autoComplete="new-password" minLength={12} required/></label><p style={{fontSize:13}}>Use at least 12 characters. Sign in again after changing your password.</p><button className="btn primary" type="submit">CHANGE PASSWORD</button><Link href="/forgot-password">Forgot password / OAuth account setup</Link></form></section></div></div></main>;
}
