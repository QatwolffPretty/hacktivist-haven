import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Header } from './header';
import { Footer } from './footer';
import styles from './about.module.css';

const sections = [
  { href:'/about/founder',label:'Founder' },
  { href:'/about/team',label:'Team' },
  { href:'/about/vision-mission',label:'Vision & Mission' },
  { href:'/about/csr',label:'CSR' },
];
export function aboutMetadata(title:string,description:string,path:string,image?:string): Metadata {
  const url = 'https://www.hacktivisthaven.tech'+path;
  return { title, description, alternates:{canonical:url}, openGraph:{title:title+' | Hacktivist Haven',description,url,type:'website',...(image?{images:[{url:'https://www.hacktivisthaven.tech'+image}]}:{})} };
}
export function AboutPage({title,description,path,children}:{title:string;description:string;path:string;children:ReactNode}) {
  return <><Header/><main id="main-content" className={styles.page}><div className="wrap">
    <nav className={styles.subnav} aria-label="About Hacktivist Haven">{sections.map(section=><Link key={section.href} href={section.href} aria-current={section.href===path?'page':undefined}>{section.label}</Link>)}</nav>
    <div className={styles.intro}><p className="eyebrow">About Hacktivist Haven</p><h1>{title}</h1><p>{description}</p></div>
    {children}
  </div></main><Footer/></>;
}
