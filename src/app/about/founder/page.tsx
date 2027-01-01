import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { FounderBiography } from '@/components/leadership';
import { publishedProfile } from '@/lib/leadership/data';
import { portraitUrl } from '@/lib/leadership/model';
import { cache } from 'react';
export const dynamic='force-dynamic';
const read=cache(publishedProfile);
const url='https://www.hacktivisthaven.tech/about/founder';
export async function generateMetadata():Promise<Metadata>{const data=await read();if(!data)return {title:'Founder',robots:{index:false,follow:false}};const p=data.profile;const image=portraitUrl(p.portrait);return {title:{absolute:p.seoTitle},description:p.seoDescription,alternates:{canonical:url},openGraph:{title:p.seoTitle,description:p.seoDescription,url,type:'profile',images:image?[{url:new URL(image,url).href,alt:p.name}]:[]}}}
export default async function Founder(){const data=await read();if(!data)notFound();const p=data.profile;const schema={'@context':'https://schema.org','@type':'Person',name:p.name,alternateName:p.alias,jobTitle:p.designation,url,image:portraitUrl(p.portrait)?new URL(portraitUrl(p.portrait),url).href:undefined,worksFor:{'@type':'Organization',name:'Hacktivist Haven',url:'https://www.hacktivisthaven.tech'}};return <><Header/><main id="main-content"><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(schema).replace(/</g,'\\u003c')}}/><FounderBiography profile={p}/></main><Footer/></>}
