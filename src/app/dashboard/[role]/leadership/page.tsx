import { notFound } from 'next/navigation';
import Link from 'next/link';
import { requireLeadershipAdmin } from '@/lib/leadership/data';
import { FounderBiography } from '@/components/leadership';
import type { Profile } from '@/lib/leadership/model';
import Editor from './editor';
import {publishLeadership,unpublishLeadership} from './actions';
export const dynamic='force-dynamic';
export default async function Leadership({params,searchParams}:{params:Promise<{role:string}>;searchParams:Promise<{preview?:string;saved?:string;published?:string;unpublished?:string}>}){
 if((await params).role!=='super-admin')notFound();const db=await requireLeadershipAdmin();const q=await searchParams;
 const [{data,error},{data:live}]=await Promise.all([db.from('leadership_draft').select('*').eq('id',1).single(),db.from('leadership_public').select('published_at').eq('id',1).maybeSingle()]);
 if(error||!data)return <div className="portal-main"><h1>Leadership &amp; Founder Profile</h1><p>Leadership storage is not available.</p></div>;
 const p=data.content as unknown as Profile;const base='/dashboard/super-admin/leadership';
 return <main className="portal-main"><h1>Leadership &amp; Founder Profile</h1><p>Draft updated: {new Date(data.updated_at).toLocaleString('en-MY',{timeZone:'Asia/Kuala_Lumpur'})} MYT · {live?'Published '+new Date(live.published_at).toLocaleString('en-MY',{timeZone:'Asia/Kuala_Lumpur'})+' MYT':'Unpublished'}</p>{(q.saved||q.published||q.unpublished)&&<p role="status">{q.saved?'Draft saved.':q.published?'Published.':'Unpublished.'}</p>}<div style={{display:'flex',flexWrap:'wrap',gap:12,marginBottom:24}}><Link className="btn secondary" href={q.preview?base:base+'?preview=1'}>{q.preview?'Back to editor':'Preview saved draft'}</Link><form action={publishLeadership}><button className="btn primary">Publish saved draft</button></form>{live&&<form action={unpublishLeadership}><button className="btn secondary">Unpublish</button></form>}{live&&<Link href="/about/founder" className="btn secondary">View public page</Link>}</div>{q.preview?<FounderBiography profile={p} preview/>:<Editor initial={p}/>}</main>
}
