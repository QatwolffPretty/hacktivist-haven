import Image from 'next/image';
import { AboutPage, aboutMetadata } from '@/components/about-page';
import styles from '@/components/about.module.css';

const path='/about/vision-mission';
const description='Our vision for accessible, responsible cybersecurity education and the long-term development of practical learning infrastructure in Malaysia.';
const image='/about/cyber-center.webp';
export const metadata=aboutMetadata('Vision & Mission',description,path,image);
export default function VisionMission(){
  return <AboutPage title="Vision & Mission" description={description} path={path}>
    <figure className={styles.featureImage}>
      <Image src={image} alt="Architectural concept rendering of a future Hacktivist Haven Cyber Center in a tropical Malaysian business district" width={1600} height={900} sizes="(max-width: 820px) 92vw, 1180px" priority/>
      <figcaption>Hacktivist Haven Cyber Center — conceptual architectural illustration of a long-term vision. Not an existing facility or confirmed construction project.</figcaption>
    </figure>
    <section className={styles.feature}><div><p className="eyebrow">Our vision</p><h2>Build a more capable, inclusive and resilient digital future.</h2></div><div><p>To develop a sustainable cybersecurity education ecosystem that equips people from diverse backgrounds with the technical confidence, practical skills and ethical judgement to contribute meaningfully to an increasingly connected world.</p><p>Our long-term aspiration is to establish a dedicated Cyber Center for guided learning, controlled security laboratories, technical development and collaboration.</p></div></section>
    <section className={styles.feature}><div><p className="eyebrow">Our mission</p><h2>Make cybersecurity knowledge accessible and applicable.</h2></div><div><p>Deliver structured, instructor-led education that connects theory with practice, creates clear learning pathways and promotes responsible security practices in authorised environments.</p><p>We seek to reduce barriers to entry, support professional growth and cultivate technical competencies through live instruction, mentorship, practical exercises and measurable progression.</p></div></section>
    <section className={styles.section}><h2>Our priorities</h2><ul className={styles.focusList}>
      <li><h3>Accessible education</h3><p>Structured learning programmes for individuals at different stages of their technical journey.</p></li>
      <li><h3>Practical competency</h3><p>Guided demonstrations and controlled exercises that connect foundational knowledge with authentic security workflows.</p></li>
      <li><h3>Responsible innovation</h3><p>Ethical practice, authorised environments and a commitment to defensive capability.</p></li>
      <li><h3>Sustainable infrastructure</h3><p>Develop learning systems, resources and operational processes that can grow with the community.</p></li>
    </ul></section>
  </AboutPage>
}
