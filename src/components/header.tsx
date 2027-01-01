import Link from 'next/link';
import { Brand } from './brand';
import { AboutMenu } from './about-nav';
import { readAccount } from '@/lib/auth/account';

export async function Header({ preview = false }: { preview?: boolean }) {
  const account = await readAccount();
  const signedIn = account.status === 'active';
  const accountHref = signedIn ? '/dashboard' : '/login';
  return <header className="site-header grid-bg">
    <div className="status-strip"><div className="wrap status-inner"><span>A NEXARIS.MY MANAGED DIVISION</span><span className="system-state"><i/> {preview ? 'DEVELOPMENT PREVIEW' : 'ENQUIRIES AVAILABLE'}</span></div></div>
    <div className="wrap nav-bar">
      <Brand/>
      <nav className="desktop-nav" aria-label="Primary navigation">
        <Link href="/">HOME</Link><Link href="/#programmes">PROGRAMS</Link><Link href="/#classes">UPCOMING CLASSES</Link><Link href="/merchandise">MERCHANDISE</Link><AboutMenu/><Link href={accountHref} prefetch={false}>{signedIn ? 'DASHBOARD' : 'LOGIN'}</Link>
      </nav>
      <a className="btn primary nav-cta" href="/#programmes">ENROL NOW <span aria-hidden="true">↗</span></a>
      <details className="mobile-nav">
        <summary>MENU <span aria-hidden="true">+</span></summary>
        <nav aria-label="Mobile navigation"><Link href="/">Home</Link><Link href="/#programmes">Programs</Link><Link href="/#classes">Upcoming classes</Link><Link href="/merchandise">Merchandise</Link><AboutMenu mobile/><Link href={accountHref} prefetch={false}>{signedIn ? 'Dashboard' : 'Login'}</Link>{preview&&<Link href="/preview/admin">Dashboard previews</Link>}</nav>
      </details>
    </div>
  </header>;
}


