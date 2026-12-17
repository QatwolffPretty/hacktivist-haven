import Link from 'next/link';
import { Brand } from './brand';
import { enquiry } from '@/lib/programmes';

export function Header({ preview = false }: { preview?: boolean }) {
  return <header className="site-header grid-bg">
    <div className="status-strip"><div className="wrap status-inner"><span>A NEXARIS.MY MANAGED DIVISION</span><span className="system-state"><i/> {preview ? 'DEVELOPMENT PREVIEW' : 'ENQUIRIES AVAILABLE'}</span></div></div>
    <div className="wrap nav-bar">
      <Brand/>
      <nav className="desktop-nav" aria-label="Primary navigation">
        <Link href="/">HOME</Link><Link href="/#programmes">PROGRAMS</Link><Link href="/#classes">UPCOMING CLASSES</Link><Link href="/#about">ABOUT</Link><Link href="/login">STUDENT LOGIN</Link>
      </nav>
      <a className="btn primary nav-cta" href={enquiry('Enrolment enquiry')}>ENROL NOW <span aria-hidden="true">↗</span></a>
      <details className="mobile-nav">
        <summary>MENU <span aria-hidden="true">+</span></summary>
        <nav aria-label="Mobile navigation"><Link href="/">Home</Link><Link href="/#programmes">Programs</Link><Link href="/#classes">Upcoming classes</Link><Link href="/#about">About</Link><Link href="/login">Student login</Link>{preview&&<Link href="/preview/admin">Dashboard previews</Link>}</nav>
      </details>
    </div>
  </header>;
}
