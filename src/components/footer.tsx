import { publishedProfile } from '@/lib/leadership/data';
import Image from 'next/image';
import Link from 'next/link';
import { Brand } from './brand';
export async function Footer() {
  const leadership=await publishedProfile();
  return <footer className="site-footer" id="contact">
    <div className="wrap footer-inner">
      <Brand/>
      <p>Structured cyber education. Live instruction. Practical knowledge.</p>
      <small>Managed by <a href="https://nexaris.my">Nexaris.my</a></small>
      <div className="ecosystem"><span>ECOSYSTEM &amp; COLLABORATION</span>
        <div className="footer-logos"><a href="https://nexaris.my" aria-label="Nexaris"><Image src="/brand/nexaris.png" width={58} height={58} alt="Nexaris"/></a><span className="logo-divider"/><Image src="/brand/cyberasia.png" width={85} height={56} alt="CyberAsia.io"/></div>
      </div>
            <div className="social-links"><a href="https://www.threads.net/@hacktivisthaven">THREADS</a><a href="https://www.instagram.com/hacktivisthaven/">INSTAGRAM</a><a href="https://www.tiktok.com/@hacktivisthaven">TIKTOK</a><a href="mailto:kitten@nexaris.my">EMAIL</a></div>
      <nav aria-label="Legal policies" style={{display:'flex',flexWrap:'wrap',justifyContent:'center',alignItems:'center',textAlign:'center',width:'100%',gap:'0.75rem 1.25rem',marginBlock:'1rem',fontSize:'0.875rem'}}>{leadership&&<Link href="/about/founder">Leadership</Link>}<Link href="/privacy-policy">Privacy Policy</Link><Link href="/terms-of-service">Terms of Service</Link><Link href="/refund-policy">Refund &amp; Cancellation Policy</Link><Link href="/acceptable-use-policy">Acceptable Use Policy</Link></nav>
      <small>Nexaris Research Solution © [20260320** (JM1***83-K)]<br/>All Rights Reserved.</small>
      <div className="footer-bottom">© {new Date().getFullYear()} HACKTIVIST HAVEN · RESPONSIBLE SECURITY EDUCATION</div>
    </div>
  </footer>;
}

