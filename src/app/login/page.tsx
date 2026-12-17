import Link from 'next/link';
import type { Metadata } from 'next';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { enquiry } from '@/lib/programmes';
import { previewsEnabled } from '@/lib/preview';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title:'Student login', robots:{index:false,follow:false} };
export default function LoginPage(){
 const preview=previewsEnabled();
 return <><Header preview={preview}/><main id="main-content" className="login-main grid-bg"><div className="wrap"><section className="login-card">
   <p className="eyebrow">ACCOUNT ACCESS</p><h1>STUDENT<br/><span className="outline">LOGIN.</span></h1><p>Account registration and sign-in are not active yet. The Hacktivist Haven database and authentication setup still require verification.</p><p>Do not enter passwords, payment receipts or personal details into a development preview.</p>
   <div className="actions"><Link className="btn secondary" href="/">BACK TO WEBSITE</Link><a className="btn primary" href={enquiry('Account access enquiry')}>CONTACT HH ↗</a></div>
   {preview&&<p style={{marginTop:24}}><Link href="/preview/student" className="btn secondary">VIEW STUDENT DASHBOARD PREVIEW →</Link></p>}
 </section></div></main><Footer/></>;
}
