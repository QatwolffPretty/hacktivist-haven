import Link from 'next/link';
import { AboutPage, aboutMetadata } from '@/components/about-page';
import styles from '@/components/about.module.css';
import { publishedProfile } from '@/lib/leadership/data';
import { publicScheduleEnabled } from '@/lib/learning/public-schedule';
import { calendarPeriod } from '@/lib/learning/calendar';
import { createClient } from '@/lib/supabase/server';
import type { SupabaseClient } from '@supabase/supabase-js';

const path='/about/team';
const description='Meet the leadership and teaching team behind Hacktivist Haven’s structured, practical cybersecurity education.';
export const metadata=aboutMetadata('Our Team',description,path);
export const dynamic='force-dynamic';

async function scheduledInstructors() {
  if (!publicScheduleEnabled()) return [];
  try {
    const now=calendarPeriod('month',undefined);
    const next=calendarPeriod('month',now.next);
    const db=await createClient() as unknown as SupabaseClient;
    const {data,error}=await db.rpc('public_class_instructors',{p_start:now.startInstant,p_end:next.endInstant});
    if(error||!Array.isArray(data))return [];
    return Array.from(new Set(data.map((row:{instructor_name?:string|null})=>row.instructor_name?.trim()).filter((name):name is string=>Boolean(name)))).sort((a,b)=>a.localeCompare(b));
  }catch{return []}
}
export default async function Team(){
  const [founder,names]=await Promise.all([publishedProfile(),scheduledInstructors()]);
  return <AboutPage title="Our Team" description={description} path={path}>
    {founder&&<section className={styles.feature}><div><p className="eyebrow">Executive leadership</p><h2>{founder.profile.name}</h2><p>{founder.profile.designation}</p><Link className={styles.link} href="/about/founder">Read executive biography ↗</Link></div><div><p>Our leadership guides educational strategy, learning infrastructure, programme development and the responsible operation of Hacktivist Haven.</p></div></section>}
    <section className={styles.section}><h2>Instructors</h2><p>Our instructors bring structured teaching, guided demonstrations and practical exercises to live cybersecurity sessions.</p>
    {names.length>0?<><div className={styles.teamGrid}>{names.map(name=><article key={name}><h3>{name}</h3><p>Instructor · published class schedule</p></article>)}</div><p>Instructor names shown here reflect the current and next month's publicly listed sessions. Teaching assignments can change.</p></>:<p>Instructor assignments are published with upcoming classes.</p>}
    <Link className={styles.link} href="/#classes">View class schedule ↗</Link></section>
    <section className={styles.feature}><div><h2>Trainer assistants &amp; operations</h2></div><div><p>Trainer assistants support session coordination and practical learning. Programme operations help manage scheduling, learner onboarding and support, while maintaining a clear distinction between teaching and administrative responsibilities.</p></div></section>
  </AboutPage>
}
