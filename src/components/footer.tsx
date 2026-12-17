import Image from 'next/image';
import { Brand } from './brand';
export function Footer() {
  return <footer className="site-footer" id="contact">
    <div className="wrap footer-inner">
      <Brand/>
      <p>Structured cyber education. Live instruction. Practical knowledge.</p>
      <small>Managed by <a href="https://nexaris.my">Nexaris.my</a></small>
      <div className="ecosystem"><span>ECOSYSTEM &amp; COLLABORATION</span>
        <div className="footer-logos"><a href="https://nexaris.my" aria-label="Nexaris"><Image src="/brand/nexaris.png" width={58} height={58} alt="Nexaris"/></a><span className="logo-divider"/><Image src="/brand/cyberasia.png" width={85} height={56} alt="CyberAsia.io"/></div>
      </div>
      <div className="social-links"><a href="https://www.threads.net/@hacktivisthaven">THREADS</a><a href="https://www.instagram.com/hacktivisthaven/">INSTAGRAM</a><a href="mailto:kitten@nexaris.my">EMAIL</a></div>
      <small>Nexaris Research Solution © [20260320** (JM1***83-K)]<br/>All Rights Reserved.</small>
      <div className="footer-bottom">© {new Date().getFullYear()} HACKTIVIST HAVEN · RESPONSIBLE SECURITY EDUCATION</div>
    </div>
  </footer>;
}
