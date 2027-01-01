import type { MetadataRoute } from 'next';
import { publishedProfile } from '@/lib/leadership/data';
export const dynamic='force-dynamic';
export default async function sitemap():Promise<MetadataRoute.Sitemap>{const origin='https://www.hacktivisthaven.tech';const data=await publishedProfile();return [...['/','/merchandise','/about/team','/about/vision-mission','/about/csr','/privacy-policy','/terms-of-service','/refund-policy','/acceptable-use-policy'].map(path=>({url:origin+path})),...(data?[{url:origin+'/about/founder',lastModified:data.updated}]:[])]}
