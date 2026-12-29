import Link from 'next/link';
import { Footer } from './footer';
export function LegalPage({title,sections}:{title:string;sections:readonly (readonly [string,string])[]}) {
 return <><main id="main-content" className="section"><div className="wrap"><Link href="/">← Back to Hacktivist Haven</Link><p className="eyebrow">LEGAL / HACKTIVIST HAVEN</p><h1>{title}</h1><div style={{maxWidth:'76ch',lineHeight:1.8}}>{sections.map(([heading,body])=><section key={heading} style={{marginBlock:'2rem'}}><h2 style={{fontSize:'1.4rem'}}>{heading}</h2><p>{body}</p></section>)}<p>Contact: <a href="mailto:kitten@nexaris.my">kitten@nexaris.my</a></p></div></div></main><Footer/></>;
}
