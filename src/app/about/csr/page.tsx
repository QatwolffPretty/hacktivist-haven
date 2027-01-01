import Link from 'next/link';
import { AboutPage, aboutMetadata } from '@/components/about-page';
import styles from '@/components/about.module.css';
const path='/about/csr';
const description='Hacktivist Haven’s commitment to social responsibility through accessible cybersecurity education, inclusion and responsible digital literacy.';
export const metadata=aboutMetadata('Corporate Social Responsibility',description,path);
export default function CSR(){
  return <AboutPage title="Corporate Social Responsibility" description={description} path={path}>
    <section className={styles.feature}><div><p className="eyebrow">Our commitment</p><h2>Education that creates opportunity.</h2></div><div><p>We believe access to technical education should not be determined solely by financial circumstances, prior qualifications or professional background. Our commitment is to support inclusive learning and responsible participation in the digital economy.</p></div></section>
    <section className={styles.feature}><div><p className="eyebrow">Established initiative</p><h2>Breaking Barriers: Women in Cybersecurity 2027</h2></div><div><p>Established in 2026, Breaking Barriers was designed to reduce financial and educational barriers for women pursuing cybersecurity. Through a RM15 monthly learning programme, the initiative supports beginners, students, working professionals and individuals transitioning into technology-related careers.</p><p>The initiative reflects our focus on practical skills, professional development and expanding participation in cybersecurity.</p><Link className={styles.link} href="/#special-breaking-barriers-2027">Learn about the programme ↗</Link></div></section>
    <section className={styles.section}><h2>Future focus areas</h2><p>These are priorities for future community-focused work, not currently announced programmes or funding commitments.</p><ul className={styles.focusList}>
      <li><h3>Digital literacy</h3><p>Promoting awareness of safe, responsible participation in digital environments.</p></li>
      <li><h3>Inclusive access</h3><p>Exploring ways to widen participation for people with limited access to technology education.</p></li>
      <li><h3>Community learning</h3><p>Encouraging mentorship, knowledge-sharing and collaborative technical development.</p></li>
      <li><h3>Responsible cybersecurity</h3><p>Promoting ethical security practice and awareness of digital risks.</p></li>
    </ul></section>
  </AboutPage>
}
