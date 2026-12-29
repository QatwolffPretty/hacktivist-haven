import Link from 'next/link';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { Radar } from '@/components/radar';
import { programmes, formatPrice, enquiry } from '@/lib/programmes';
import { getCatalogue, getSpecialProgrammeCatalogue } from '@/lib/catalogue';
import { ClassCalendar } from '@/components/class-calendar';
import { calendarPeriod } from '@/lib/learning/calendar';
import { getPublicSchedule } from '@/lib/learning/public-schedule';
import { previewsEnabled } from '@/lib/preview';
import { redirect } from 'next/navigation';
import { readAccount } from '@/lib/auth/account';
import { stripeWebhookEnabled, getStandardOptions, startStandardCheckout } from '@/lib/billing/stripe-live';

async function beginStandardPayment(form:FormData){
 'use server';
 const programme=String(form.get('programme')??''),kind=String(form.get('kind')??'');
 if(!['adult','student','kids'].includes(programme)||!['MONTHLY','TRIAL'].includes(kind))redirect('/#programmes');
 const back='/?enrol='+programme+'&kind='+kind.toLowerCase();
 const account=await readAccount();
 if(account.status!=='active')redirect('/login');
 let url:string;
 try { url=await startStandardCheckout(account.account.id,String(form.get('student')??''),programme,kind,String(form.get('month')??'')); }
 catch { redirect(back+'&notice=unavailable#enrolment'); }
 redirect(url);
}
export const dynamic = 'force-dynamic';
const principles = [
  ['WHAT WE DO','Structured technology and cybersecurity education for adults, verified IT students and younger learners. Monthly tracks, trials and selected specialist sessions.'],
  ['HOW WE TEACH','Live instruction, guided learning, responsible demonstrations and measurable module progress.'],
  ['WHAT LEARNERS KEEP','A learning history designed to capture completed topics, progress, attendance, payments and eligible completion certificates.'],
  ['RESPONSIBLE PRACTICE','Security concepts are taught for awareness and defensive capability in controlled, authorised environments.'],
];
const processSteps = [
  ['SELECT A TRACK','Choose a monthly programme, a trial session or an eligible one-time adult class.'],
  ['JOIN LIVE','Meet your instructor in a structured session. No passive video-only learning.'],
  ['SEE IT APPLIED','Connect security concepts to responsible, practical demonstrations.'],
  ['TRACK PROGRESS','Review attendance, modules, payments and eligible certificates through the planned student portal.'],
];
const faqs = [
  ['Are sessions live or recorded?','Training is instructor-guided and live, with practical demonstrations. Supporting resources may be provided after class.'],
  ['How does IT Student verification work?','Eligible college, university, polytechnic or recognised IT students will need to complete the verification workflow before accessing the student membership rate.'],
  ['Can adults book one class only?','Selected one-time specialist sessions are planned. Contact us for current availability; no online payment is accepted yet.'],
  ['How are Kids accounts managed?','Kids accounts are intended to be guardian-controlled with linked progress and attendance. Independent child registration is not currently available.'],
];
function Heading({label,solid,outline,description}:{label:string;solid:string;outline:string;description?:string}) {
 return <div className="section-heading"><div><p className="eyebrow">{label}</p><h2>{solid}<br/><span className="outline">{outline}</span></h2></div>{description&&<p>{description}</p>}</div>;
}
export default async function Home({searchParams}:{searchParams:Promise<{view?:string;date?:string;day?:string;enrol?:string;kind?:string;notice?:string}>}){
 const query=await searchParams; const period=calendarPeriod(query.view,query.date); const schedule=await getPublicSchedule(period);
 const displayTime=new Intl.DateTimeFormat('en-MY',{timeZone:'Asia/Kuala_Lumpur',dateStyle:'medium',timeStyle:'short'});
 const [catalogue, specialProgrammes] = await Promise.all([getCatalogue(), getSpecialProgrammeCatalogue()]); const preview = previewsEnabled();
 const chosen = programmes.find(p => p.id === query.enrol);
 const trial = query.kind === 'trial';
 const selectedPrice = chosen && catalogue.mode === 'live' ? catalogue.prices[chosen.id]?.[trial?'trial':'monthly'] : undefined;
 const account=chosen?await readAccount():null;
 const options=chosen&&account?.status==='active'?await getStandardOptions(account.account.id,chosen.id,trial?'TRIAL':'MONTHLY'):[];
 const today = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const dateLabel = (date:string) => new Intl.DateTimeFormat('en-MY',{timeZone:'UTC',dateStyle:'long'}).format(new Date(date+'T00:00:00Z'));
 const priceNotice = catalogue.mode === 'live' ? 'Published catalogue prices. Verified and approved learners can pay through Stripe.' : catalogue.mode === 'reference' ? 'Initial reference catalogue · not live pricing. Confirm fees and availability by enquiry.' : 'Live pricing is temporarily unavailable. Contact us to confirm fees.';
 return <><Header preview={preview}/><main id="main-content">
   {chosen&&<section id="enrolment" className="section grid-bg"><div className="wrap"><div className="portal-card"><p className="eyebrow">ENROLMENT / ACCOUNT VERIFICATION</p><h2>{chosen.label} {trial?'TRIAL CLASS':'MONTHLY TRAINING'}</h2><p>{formatPrice(selectedPrice)} {trial?' / trial':' / month'}</p><p>{chosen.id==='kids'?'A verified parent or guardian account and approved learner access are required.':'Sign in with your verified account and complete learning admissions before payment.'}</p>{query.notice==='returned'&&<p role="status">Checkout returned. Payment is recorded after Stripe confirms it.</p>}{query.notice==='cancelled'&&<p role="status">Checkout cancelled.</p>}{query.notice==='unavailable'&&<p role="alert">Checkout unavailable or existing payment requires review. Contact HH before trying again.</p>}{options.length>0&&selectedPrice!=null?<form action={beginStandardPayment} className="auth-form"><input type="hidden" name="programme" value={chosen.id}/><input type="hidden" name="kind" value={trial?'TRIAL':'MONTHLY'}/><label>Learner<select name="student" required>{options.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>{trial?<input type="hidden" name="month" value={today.slice(0,7)}/>:<label>Billing month (MYT)<input type="month" name="month" min={today.slice(0,7)} max={new Date(Date.UTC(Number(today.slice(0,4)),Number(today.slice(5,7)),1)).toISOString().slice(0,7)} defaultValue={today.slice(0,7)} required/></label>}<p>{trial?'One trial session.':'Payment for one month. No automatic renewal.'}</p><button className="btn primary" type="submit">PAY {formatPrice(selectedPrice)} VIA STRIPE →</button></form>:<p role="status">Sign in and complete programme approval before payment.</p>}<div className="actions"><Link className="btn primary" href={chosen.id==='kids'?'/dashboard/guardian':'/dashboard/student/admissions'}>CONTINUE TO ACCOUNT →</Link><Link className="btn secondary" href="/login">SIGN IN</Link>{chosen.id!=='kids'&&<Link className="btn secondary" href="/register">CREATE ACCOUNT</Link>}<Link href="/#programmes">CHANGE PLAN</Link></div></div></div></section>}
   <section className="hero grid-bg" id="home"><div className="wrap hero-layout">
     <div className="hero-copy"><p className="eyebrow">{'// HACKTIVIST HAVEN / CYBER EDUCATION'}</p><h1>CYBER EDUCATION.<br/>REAL<br/>ENVIRONMENTS.<br/><span className="outline">PRACTICAL<br/>KNOWLEDGE.</span></h1>
       <p className="hero-description">Structured technology and cybersecurity education through guided learning, live instruction and practical, real-life demonstrations.</p>
       <div className="actions"><a className="btn primary" href="#programmes">VIEW PROGRAMS <span>↗</span></a><a className="btn secondary" href="#trials">TRIAL CLASS <span>→</span></a></div></div>
     <Radar preview={preview}/>
   </div></section>
   <div className="signal-band"><div className="wrap">{['GUIDED LEARNING','LIVE INSTRUCTION','REAL-LIFE DEMONSTRATION','STRUCTURED PROGRESS'].map(t=><span key={t}>{t}</span>)}</div></div>
   <section className="grid-bg"><div className="wrap section philosophy split"><div><p className="eyebrow">01 / TRAINING PHILOSOPHY</p><h2>DON&apos;T JUST<br/>WATCH.<br/><span className="outline">UNDERSTAND.</span></h2></div><div><p>Security knowledge becomes useful when it can be applied. Every Hacktivist Haven session combines clear instruction with guided practice and real-life demonstration.</p><blockquote>“Learn it. Understand it.<br/>See it demonstrated.”</blockquote></div></div></section>
   <section className="section" id="about"><div className="wrap"><div className="split about-intro"><div><p className="eyebrow">ABOUT / HACKTIVIST HAVEN MALAYSIA</p><h2>BUILT IN MALAYSIA.<br/><span className="outline">FOUNDED WITH<br/>PURPOSE.</span></h2></div><div><p>Hacktivist Haven is a Malaysian cyber education and cybersecurity training platform founded by <strong>Kittendusty</strong>. It exists to make technical knowledge understandable, structured and useful through live teaching and practical demonstration.</p><p>Rather than asking students to consume recordings alone, Hacktivist Haven places an instructor inside the learning process—explaining the concept, showing how it works in a controlled environment and helping learners connect theory with real situations.</p></div></div>
   <div className="founder"><div className="founder-initials">KD</div><div><p className="eyebrow">FOUNDER / HACKTIVIST HAVEN</p><h3>Kittendusty</h3><p>Founder and the driving identity behind Hacktivist Haven’s mission to create a clearer, more practical path into technology and cybersecurity education in Malaysia.</p></div><blockquote>“Cybersecurity should be understood through guided practice—not memorised without context.”</blockquote></div>
   <div className="four-grid">{principles.map(([title,desc],i)=><article key={title}><span className="index">0{i+1}</span><h3>{title}</h3><p>{desc}</p></article>)}</div>
   <div className="identity-chain">{[['OPERATING IDENTITY','HACKTIVIST HAVEN','Independent training identity'],['MANAGEMENT','NEXARIS.MY','Managed education division'],['RELATED ECOSYSTEM BRAND','CYBERASIA.IO','Separate related brand']].map(([label,name,desc])=><div key={name}><small>{label}</small><strong>{name}</strong><p>{desc}</p></div>)}</div>
   <p className="identity-note">Hacktivist Haven is managed by <a href="https://nexaris.my">Nexaris.my</a>. The management relationship supports its operation while Hacktivist Haven retains its own training identity, teaching direction and learner experience.</p>
   </div></section>
   <section id="programmes" className="section alt-bg"><div className="wrap"><Heading label="02 / TRAINING PROGRAMS" solid="CHOOSE YOUR" outline="TRAINING TRACK." description="Each monthly track combines live teaching, practical demonstration and documented learning outcomes—not just access to videos."/>
   <div className="included"><strong>INCLUDED WITH EVERY MONTHLY TRACK</strong><span>Live instruction · Practical demonstrations · Progress record · Attendance transcript · Graded certificate (if eligible)</span></div>
   <p className="data-note">{priceNotice}</p>
   <div className="three-grid programme-grid">{programmes.map((p,i)=><article className="programme" key={p.id}><p className="eyebrow">0{i+1} / {p.label}</p><h3>{p.title}</h3><p>{p.description}</p><div className="programme-list"><p className="eyebrow">WHAT YOU WILL GET</p><ul>{p.points.map(pt=><li key={pt}>{pt}</li>)}</ul></div><div className="price-line"><span>FROM / MONTH</span><strong>{formatPrice(catalogue.prices[p.id]?.monthly)}</strong></div><div className="programme-actions"><a href={'/?enrol='+p.id+'&kind=monthly#enrolment'}>ENROL ↗</a><a href={'/?enrol='+p.id+'&kind=trial#enrolment'}>TRY A CLASS →</a></div></article>)}</div>
   {specialProgrammes.map(p => {
     const closed = p.application_closes_on !== null && p.application_closes_on < today;
     return <article className="programme" key={p.slug} id={p.slug}>
       <p className="eyebrow">SPECIAL PROGRAMME</p>
       <h3>{p.name}</h3>
       <div className="price-line"><span>PER MONTH</span><strong>{formatPrice(p.price_sen)}</strong></div>
       {p.application_closes_on && <p>{closed ? 'Applications closed on ' : 'Applications close on '}{dateLabel(p.application_closes_on)}.</p>}
       {p.planned_start_on && <p>Planned start: {dateLabel(p.planned_start_on)}.</p>}
       <p>Admission is subject to approval and class placement. This advertised fee is not a public checkout offer.</p>
       <div className="programme-actions"><a href={enquiry(p.name+' programme enquiry')}>{closed?'CONTACT HH':'ENQUIRE TO APPLY'} ↗</a>{p.slug==='special-breaking-barriers-2027'&&stripeWebhookEnabled()&&<Link href="/dashboard/student/stripe">APPROVED LEARNERS: PAYMENT OPTIONS →</Link>}</div>
     </article>;
   })}
   <div className="three-grid benefit-grid">{[['CERTIFICATE','Issued only after eligibility checks and authorised issuance, with grade, date and verification identifier.'],['TRAINING TRANSCRIPT','A structured record of modules, learning status and attendance.'],['INSTRUCTOR RECORD','Progress notes and attendance are designed to reflect participation and demonstrated understanding.']].map(([t,d])=><article key={t}><h3>{t}</h3><p>{d}</p></article>)}</div></div></section>
   <section id="classes" className="section grid-bg"><div className="wrap"><Heading label="03 / UPCOMING OPERATIONS" solid="LIVE TRAINING." outline="REAL SESSIONS." description="Published classes, availability and class fees will be managed per session."/>{schedule.mode==='live'?<><ClassCalendar base="/" period={period} sessions={schedule.sessions} selectedValue={query.day} error={false} limited={schedule.limited} page={1} now={period.now} publicView/>{schedule.sessions.length>0&&<div className="portal-card hh-public-list"><h3>Sessions in this period</h3><ul className="learning-sessions">{schedule.sessions.slice(0,12).map(s=><li key={s.id}><strong>{s.title}</strong><span>{s.programme} · {displayTime.format(new Date(s.starts_at))} MYT · {s.seatsRemaining===null?'Enquire for availability':s.seatsRemaining===0?'Fully allocated':s.seatsRemaining+' seats available'}</span><a className="btn secondary" href={enquiry(s.title+' class enquiry')}>ENQUIRE</a></li>)}</ul>{schedule.sessions.length>12&&<p>Use the calendar to see the remaining sessions.</p>}</div>}<p className="data-note">{schedule.sessions.length?'Published sessions · Malaysia time (MYT). Enquire to confirm eligibility and booking.':'No published upcoming sessions in this period.'}</p><a className="btn secondary" href={enquiry('Upcoming classes enquiry')}>ENQUIRE ABOUT CLASSES →</a></>:<div className="sessions-empty"><span className="eyebrow">TRAINING SCHEDULE</span><h3>{schedule.mode==='disabled'?'Class listings are not available yet.':'Class schedule is temporarily unavailable.'}</h3><p>Contact Hacktivist Haven to enquire about the next live session.</p><a className="btn secondary" href={enquiry('Upcoming classes enquiry')}>ENQUIRE ABOUT CLASSES →</a></div>}</div></section>
   <section id="trials" className="section trial-bg"><div className="wrap split"><div><p className="eyebrow">04 / TRIAL ACCESS</p><h2>OBSERVE THE<br/><span className="outline">DIFFERENCE.</span></h2><p>Join one live, instructor-led session before committing monthly. Trials include a practical demonstration.</p><p className="data-note">{priceNotice}</p></div><div className="trial-list">{programmes.map(p=><div key={p.id}><span>{p.label}</span><div><strong>{formatPrice(catalogue.prices[p.id]?.trial)}</strong><small> / TRIAL SESSION</small><a href={'/?enrol='+p.id+'&kind=trial#enrolment'}>ENROL →</a></div></div>)}</div></div></section>
   <section className="grid-bg"><div className="wrap section how"><p className="eyebrow">05 / HOW TRAINING WORKS</p><div className="four-grid process-grid">{processSteps.map(([t,d],i)=><article key={t}><span className="index">0{i+1}</span><h3>{t}</h3><p>{d}</p></article>)}</div></div></section>
   <section id="faq" className="grid-bg"><div className="wrap section faq"><p className="eyebrow">06 / FAQ</p>{faqs.map(([q,a],i)=><details key={q} open={i===0}><summary>{q}<span aria-hidden="true"/></summary><p>{a}</p></details>)}</div></section>
   <section className="enrol-banner"><div className="wrap enrol-inner"><div><p className="eyebrow">ENROLMENT / ENQUIRIES</p><h2>KNOWLEDGE IS<br/>AN OPERATIONAL ADVANTAGE.</h2></div><a className="btn dark" href="#programmes">BEGIN ENROLMENT ↗</a></div></section>
   {preview&&<section className="preview-links wrap"><p className="eyebrow">DEVELOPMENT REVIEW / SYNTHETIC EMPTY STATES</p><div>{['admin','student','tutor','guardian','super-admin'].map(role=><Link className="btn secondary" key={role} href={'/preview/'+role}>{role.replace('-',' ').toUpperCase()} →</Link>)}</div></section>}
 </main><Footer/></>;
}

