'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import styles from './about.module.css';

export const aboutLinks = [
  { href: '/about/founder', label: 'Founder' },
  { href: '/about/team', label: 'Team' },
  { href: '/about/vision-mission', label: 'Vision & Mission' },
  { href: '/about/csr', label: 'CSR' },
] as const;

export function AboutMenu({ mobile = false }: { mobile?: boolean }) {
  const details = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (details.current?.open && !details.current.contains(event.target as Node)) details.current.open = false;
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && details.current?.open) {
        details.current.open = false;
        summary.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, []);
  return <details ref={details} className={mobile ? styles.mobileAbout : styles.desktopAbout}>
    <summary ref={summary}> {mobile ? 'About' : 'ABOUT'} <span aria-hidden="true" className={styles.chevron}/></summary>
    <div className={styles.dropdown}>
      {aboutLinks.map(({ href, label }) => <Link key={href} href={href} onClick={() => { if (details.current) details.current.open = false; }}>{label}</Link>)}
    </div>
  </details>;
}
