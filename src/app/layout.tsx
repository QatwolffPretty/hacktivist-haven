import type { Metadata } from 'next';
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import './globals.css';

export const metadata: Metadata = {
  title: { default:'Hacktivist Haven | Practical Cybersecurity Education', template:'%s | Hacktivist Haven' },
  description:'Structured cybersecurity learning through live instruction and practical demonstrations, managed by Nexaris.my.',
  icons: { icon: '/brand/hh.png' },
  openGraph:{ title:'Hacktivist Haven', description:'Practical cybersecurity education managed by Nexaris.my', type:'website' },
};
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="en" className={GeistSans.variable+' '+GeistMono.variable}><body><a className="skip-link" href="#main-content">Skip to content</a>{children}</body></html>;
}
