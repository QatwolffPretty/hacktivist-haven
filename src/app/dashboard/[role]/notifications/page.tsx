import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {Brand} from '@/components/brand';
import {readAccount} from '@/lib/auth/account';
import {hasRoute} from '@/lib/auth/policy';
import {learningWorkspaceEnabled} from '@/lib/learning/config';
import {createClient} from '@/lib/supabase/server';
import {markRead,changePreferences,runReminders} from './actions';
export const dynamic='force-dynamic';
export const metadata={title:'Notifications',robots:{index:false,follow:false}};
const notices:Record<string,string>={read:'Marked as read.',saved:'Preferences saved.',swept:'Reminder sweep completed. Existing reminders were not duplicated.',failed:'Action unavailable or denied.'};
export default async function Inbox({params,searchParams}:{params:Promise<{role:string}>;searchParams:Promise<{page?:string;notice?:string}>}){
 const {role}=await params,q=await searchParams,a=await readAccount();
 if(a.status==='signed-out')redirect('/login');if(!(await learningWorkspaceEnabled())||a.status!=='active'||!hasRoute(a.account.roles,role))notFound();
 const db=await createClient(),gate=await db.rpc('inbox_open'),page=Math.min(1000,Math.max(1,Number(q.page)||1)),offset=(Math.floor(page)-1)*25;
 const [rows,pref]=gate.data?await Promise.all([db.from('notifications').select('id,kind,message,created_at,read_at').eq('recipient_id',a.account.id).order('created_at',{ascending:false}).order('id').range(offset,offset+25),db.from('notification_preferences').select('reminders').eq('recipient_id',a.account.id).maybeSingle()]):[{data:null,error:true},{data:null,error:true}];
 const base='/dashboard/'+role+'/notifications',hidden=<input type="hidden" name="role" value={role}/>;
 return <div className="portal hh-learning"><header className="portal-top"><Brand/><span className="portal-label">ACCOUNT / INBOX</span><Link className="btn secondary" href={'/dashboard/'+role}>BACK TO DASHBOARD</Link></header><main className="portal-main learning-main grid-bg"><h1>Notifications.</h1><p className="lead">Private in-app updates · Malaysia time</p>
 {q.notice&&Object.hasOwn(notices,q.notice)&&<p role="status" className="portal-card">{notices[q.notice]}</p>}
 {rows.error||pref.error?<p role="alert">Inbox unavailable. Please retry later.</p>:<>
 <section className="portal-card"><h2>Preferences</h2><form action={changePreferences} className="learning-form">{hidden}<label><input type="checkbox" name="reminders" defaultChecked={pref.data?.reminders??true}/> Receive upcoming session, event and renewal reminders</label><button className="btn secondary">SAVE PREFERENCES</button></form><p>Email delivery is not configured.</p></section>
 {['admin','super-admin'].includes(role)&&<section className="portal-card"><h2>Reminder processing</h2><p>Run an idempotent sweep for upcoming sessions, events and membership expiry. Up to 500 new notices per sweep.</p><form action={runReminders}>{hidden}<button className="btn primary">RUN REMINDER SWEEP</button></form></section>}
 <section className="portal-section"><h2>Your inbox</h2>{!rows.data?.length&&<p>No notifications yet.</p>}{rows.data?.slice(0,25).map(n=><article key={n.id} className="portal-card"><p className="eyebrow">{n.kind} · {n.read_at?'READ':'UNREAD'}</p><h3>{n.message}</h3><p>{new Date(n.created_at).toLocaleString('en-MY',{timeZone:'Asia/Kuala_Lumpur'})}</p>{!n.read_at&&<form action={markRead}>{hidden}<input type="hidden" name="id" value={n.id}/><button className="btn secondary">MARK AS READ</button></form>}</article>)}<div className="actions">{page>1&&<Link href={base+'?page='+(Math.floor(page)-1)}>Previous</Link>}{(rows.data?.length??0)>25&&page<1000&&<Link href={base+'?page='+(Math.floor(page)+1)}>Next</Link>}</div></section></>}
 </main></div>;
}
