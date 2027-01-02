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

// Public professional profiles approved for the Team page. Add new biographies here independently of session assignments.
const instructorBiographies = [
  {
    name: "Muhammad 'Afeef Na'eem Mohd Suhaimi",
    focus: 'Network security · Security engineering · CTF',
    paragraphs: [
      "Muhammad 'Afeef Na'eem Mohd Suhaimi is a cybersecurity instructor and Computer Science undergraduate at Universiti Sultan Azlan Shah (USAS), with a Diploma in Computer System and Networking from Kolej Poly-Tech MARA. His technical interests span network threat detection, vulnerability assessment, application security and practical security engineering.",
      "His development experience includes Wirewolf, a local AI-assisted network threat detection engine, and an authorised web vulnerability assessment tool. He has also led the university’s Science, Technology and Multimedia Association, organising workshops, hackathons and technical learning activities. As a member of the USAS p0rt502 team, he participated in Capture the Flag competitions; the team ranked eleventh in Malaysia on CTFtime in 2026. His professional development includes cybersecurity training from Cisco Networking Academy, Google and EC-Council."
    ],
  },
  {
    name: 'Wan Danial Aiman bin Niraazwan',
    focus: 'Web security · Ethical hacking · Security automation',
    paragraphs: [
      'Wan Danial Aiman bin Niraazwan is a cybersecurity instructor and practitioner with experience in network security, web application security testing, threat monitoring and security automation. He has taught private cybersecurity lessons at Hacktivist Haven since 2025, developing practical learning materials and introducing learners to ethical hacking and defensive security fundamentals.',
      'His technical work includes custom security tools, automated assessment workflows and a Raspberry Pi-based cybersecurity laboratory. His training and credentials include ISC2 Certified in Cybersecurity, Google Cybersecurity, Fortinet training, Cisco Ethical Hacking and practical learning through TryHackMe. His approach emphasises hands-on exercises and responsible security testing in controlled environments.'
    ],
  },
];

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
    {instructorBiographies.map(instructor => (
      <article className={styles.feature} key={instructor.name}>
        <div>
          <h3>{instructor.name}</h3>
          <p>Cybersecurity Instructor</p>
          <p>{instructor.focus}</p>
        </div>
        <div>{instructor.paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}</div>
      </article>
    ))}
    <h3>Upcoming session instructors</h3>
    {names.length>0?<><div className={styles.teamGrid}>{names.map(name=><article key={name}><h3>{name}</h3><p>Instructor · published class schedule</p></article>)}</div><p>Teaching assignments reflect the current and next month's public sessions and may change.</p></>:<p>Instructor assignments are published with upcoming classes.</p>}
    <Link className={styles.link} href="/#classes">View class schedule ↗</Link></section>
    <section className={styles.feature}><div><h2>Trainer assistants &amp; operations</h2></div><div><p>Trainer assistants support session coordination and practical learning. Programme operations help manage scheduling, learner onboarding and support, while maintaining a clear distinction between teaching and administrative responsibilities.</p></div></section>
  </AboutPage>
}
