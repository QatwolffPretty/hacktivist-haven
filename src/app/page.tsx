import { origin, structuredData, webMcpScript } from '@/lib/agent-ready';
import { FounderIntro } from '@/components/leadership';
import { publishedProfile } from '@/lib/leadership/data';
import Link from 'next/link';
import { cookies, headers } from 'next/headers';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { Radar } from '@/components/radar';
import { programmes, formatPrice, enquiry } from '@/lib/programmes';
import { getCatalogue, getSpecialProgrammeCatalogue } from '@/lib/catalogue';
import { ClassCalendar } from '@/components/class-calendar';
import { UpcomingClassCarousel } from './upcoming-class-carousel';
import { calendarPeriod } from '@/lib/learning/calendar';
import { getPublicSchedule } from '@/lib/learning/public-schedule';
import { previewsEnabled } from '@/lib/preview';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { startGuestCheckout } from '@/lib/billing/stripe-live';

async function beginGuestPayment(form:FormData){
 'use server';
 let url:string;
 try{url=await startGuestCheckout(String(form.get('programme')??''),String(form.get('kind')??''),String(form.get('session')??'')||undefined);}catch{redirect('/?notice=unavailable#programmes');}
 redirect(url);
}
function PayButton({programme,kind,label,session,full=false}:{programme:string;kind:string;label:string;session?:string;full?:boolean}){
 return <form action={beginGuestPayment} style={{display:full?'block':'inline-block',margin:0,width:full?'100%':undefined}}><input type="hidden" name="programme" value={programme}/><input type="hidden" name="kind" value={kind}/>{session&&<input type="hidden" name="session" value={session}/>}<button type="submit" className="btn secondary" style={full?{width:'100%',justifyContent:'space-between',textAlign:'left'}:undefined}>{label}</button></form>;
}
const programmeByName:Record<string,string>={'Adult':'adult','IT Student':'student','Kids':'kids','Breaking Barriers: Women in Cybersecurity 2027':'special-breaking-barriers-2027'};
export const dynamic = 'force-dynamic';
export const metadata = { alternates: { canonical: origin + '/' } };
const processSteps = [
  ['SELECT A TRACK','Choose a monthly programme, a trial session or an eligible one-time adult class.'],
  ['JOIN LIVE','Meet your instructor in a structured session. No passive video-only learning.'],
  ['SEE IT APPLIED','Connect security concepts to responsible, practical demonstrations.'],
  ['TRACK PROGRESS','Review attendance, modules, payments and eligible certificates through the planned student portal.'],
];
const faqs = [
  ['Are sessions live or recorded?','Training is instructor-guided and live, with practical demonstrations. Supporting resources may be provided after class.'],
  ['How does IT Student verification work?','The student rate is for eligible college, university, polytechnic or recognised IT students. Verification and class placement follow payment.'],
  ['Can adults book one class only?','Choose an Adult trial class and pay securely via Stripe.'],
  ['How are Kids accounts managed?','Kids accounts are intended to be guardian-controlled with linked progress and attendance. Independent child registration is not currently available.'],
];
function Heading({label,solid,outline,description}:{label:string;solid:string;outline:string;description?:string}) {
 return <div className="section-heading"><div><p className="eyebrow">{label}</p><h2>{solid}<br/><span className="outline">{outline}</span></h2></div>{description&&<p>{description}</p>}</div>;
}
const currencyByCountry:Record<string,string>={MY:'MYR',SG:'SGD',US:'USD',GB:'GBP',AU:'AUD',NZ:'NZD',CA:'CAD',ID:'IDR',PH:'PHP',TH:'THB',VN:'VND',IN:'INR',JP:'JPY',KR:'KRW',CN:'CNY',HK:'HKD',TW:'TWD',AE:'AED',SA:'SAR',CH:'CHF',NO:'NOK',SE:'SEK',DK:'DKK',PL:'PLN',CZ:'CZK',HU:'HUF',MX:'MXN',BR:'BRL',ZA:'ZAR',TR:'TRY',BD:'BDT',PK:'PKR',BN:'BND',DE:'EUR',FR:'EUR',IT:'EUR',ES:'EUR',NL:'EUR',BE:'EUR',IE:'EUR',AT:'EUR',PT:'EUR',FI:'EUR',GR:'EUR',LU:'EUR',SK:'EUR',SI:'EUR',HR:'EUR',EE:'EUR',LV:'EUR',LT:'EUR',CY:'EUR',MT:'EUR'};
// Country is presentation-only; Stripe always uses server-authoritative MYR prices.
const regionByZone:Record<string,string>={
 'Asia/Kuala_Lumpur':'MY','Asia/Kuching':'MY','Asia/Singapore':'SG','Asia/Brunei':'BN','Asia/Jakarta':'ID','Asia/Pontianak':'ID','Asia/Makassar':'ID','Asia/Jayapura':'ID','Asia/Manila':'PH','Asia/Bangkok':'TH','Asia/Ho_Chi_Minh':'VN','Asia/Saigon':'VN','Asia/Kolkata':'IN','Asia/Calcutta':'IN','Asia/Dhaka':'BD','Asia/Karachi':'PK','Asia/Tokyo':'JP','Asia/Seoul':'KR','Asia/Shanghai':'CN','Asia/Chongqing':'CN','Asia/Hong_Kong':'HK','Asia/Taipei':'TW','Asia/Dubai':'AE','Asia/Riyadh':'SA','Europe/London':'GB','Europe/Dublin':'IE','Europe/Paris':'FR','Europe/Berlin':'DE','Europe/Rome':'IT','Europe/Madrid':'ES','Europe/Amsterdam':'NL','Europe/Brussels':'BE','Europe/Vienna':'AT','Europe/Lisbon':'PT','Europe/Helsinki':'FI','Europe/Athens':'GR','Europe/Zurich':'CH','Europe/Oslo':'NO','Europe/Stockholm':'SE','Europe/Copenhagen':'DK','Europe/Warsaw':'PL','Europe/Prague':'CZ','Europe/Budapest':'HU','Europe/Istanbul':'TR','Africa/Johannesburg':'ZA','America/New_York':'US','America/Chicago':'US','America/Denver':'US','America/Los_Angeles':'US','America/Phoenix':'US','America/Detroit':'US','America/Anchorage':'US','America/Indiana/Indianapolis':'US','America/Boise':'US','Pacific/Honolulu':'US','America/Toronto':'CA','America/Vancouver':'CA','America/Edmonton':'CA','America/Winnipeg':'CA','America/Halifax':'CA','America/St_Johns':'CA','America/Mexico_City':'MX','America/Cancun':'MX','America/Sao_Paulo':'BR','America/Rio_Branco':'BR','Pacific/Auckland':'NZ','Pacific/Chatham':'NZ'};
function regionFromZone(zone:string){return regionByZone[zone]||(zone.startsWith('Australia/')?'AU':undefined);}
const timezoneCaptureScript=`(()=>{try{const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;if(!zone)return;const value=encodeURIComponent(zone);const name='hh_display_tz=';const saved=document.cookie.split('; ').find(x=>x.startsWith(name));if(saved===name+value)return;document.cookie=name+value+'; Path=/; Max-Age=86400; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'');if(document.cookie.split('; ').includes(name+value))location.reload();}catch{}})();`;
async function displayCurrency(){
 const h=await headers();const headerRegion=[h.get('cf-ipcountry'),h.get('x-vercel-ip-country'),h.get('x-country-code'),h.get('x-geo-country'),h.get('x-visitor-country')].map(v=>v?.trim().toUpperCase()).find(v=>v&&Object.hasOwn(currencyByCountry,v));
 let zone='';try{zone=decodeURIComponent((await cookies()).get('hh_display_tz')?.value||'');}catch{}
 const region=headerRegion||regionFromZone(zone)||'MY';
 const code=currencyByCountry[region]||'MYR';
 let rate=1;let currency=code;
 if(code!=='MYR'){try{const res=await fetch('https://api.frankfurter.dev/v2/rates?base=MYR&quotes='+code,{next:{revalidate:3600},signal:AbortSignal.timeout(2500)});if(!res.ok)throw new Error('FX unavailable');const rows=await res.json();const found=rows.find((r:{base:string;quote:string;rate:number})=>r.base==='MYR'&&r.quote===code);if(!found||!Number.isFinite(found.rate)||found.rate<=0)throw new Error('FX unavailable');rate=found.rate;}catch{currency='MYR';}}
 return {currency,region,requested:code,needsZone:!headerRegion,priceLabel:(sen:number|undefined|null)=>sen==null||currency==='MYR'?formatPrice(sen??undefined):'≈ '+new Intl.NumberFormat('en',{style:'currency',currency,currencyDisplay:'code'}).format(sen/100*rate)};
}
export default async function Home({searchParams}:{searchParams:Promise<{view?:string;date?:string;day?:string;enrol?:string;kind?:string;notice?:string}>}){
 const leadership=await publishedProfile();
 const query=await searchParams; const fx=await displayCurrency(); const {priceLabel}=fx; const period=calendarPeriod(query.view,query.date);
 const currentMonth=calendarPeriod('month',period.today); const nextMonth=calendarPeriod('month',currentMonth.next);
 const currentRequest=getPublicSchedule(currentMonth); const nextRequest=getPublicSchedule(nextMonth);
 const selectedRequest=period.view==='month'&&period.anchor.slice(0,7)===currentMonth.anchor.slice(0,7)?currentRequest:period.view==='month'&&period.anchor.slice(0,7)===nextMonth.anchor.slice(0,7)?nextRequest:getPublicSchedule(period);
 const [schedule,currentSchedule,nextSchedule]=await Promise.all([selectedRequest,currentRequest,nextRequest]);
 const upcomingSessions=Array.from(new Map([...currentSchedule.sessions,...nextSchedule.sessions].map(s=>[s.id,s] as const)).values()).filter(s=>+new Date(s.ends_at)>period.now).sort((a,b)=>+new Date(a.starts_at)-+new Date(b.starts_at));
 const instructorNames = new Map<string,string>();
 if (upcomingSessions.length) {
   try {
     const client = await createClient() as unknown as SupabaseClient;
     const results = await Promise.all([currentMonth,nextMonth].map(p=>client.rpc('public_class_instructors',{p_start:p.startInstant,p_end:p.endInstant})));
     for (const result of results) if (!result.error && Array.isArray(result.data)) for (const row of result.data as {session_id:string;instructor_name:string|null}[]) if (row.instructor_name) instructorNames.set(row.session_id,row.instructor_name);
   } catch { /* Keep the public schedule available when names cannot be loaded. */ }
 }
 const monthLabel=new Intl.DateTimeFormat('en-MY',{month:'long',year:'numeric',timeZone:'UTC'});
 const upcomingLabel=monthLabel.format(new Date(currentMonth.anchor+'T00:00:00Z'))+' – '+monthLabel.format(new Date(nextMonth.anchor+'T00:00:00Z'));
 const displayTime=new Intl.DateTimeFormat('en-MY',{timeZone:'Asia/Kuala_Lumpur',dateStyle:'medium',timeStyle:'short'});
 const [catalogue, specialProgrammes] = await Promise.all([getCatalogue(), getSpecialProgrammeCatalogue()]); const preview = previewsEnabled();
 const today = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const dateLabel = (date:string) => new Intl.DateTimeFormat('en-MY',{timeZone:'UTC',dateStyle:'long'}).format(new Date(date+'T00:00:00Z'));
 const priceNotice = catalogue.mode === 'live' ? 'Pay securely with Stripe, then register using the same email. Monthly prices cover one month; trials cover one session.' : catalogue.mode === 'reference' ? 'Initial reference catalogue · not live pricing. Confirm fees and availability by enquiry.' : 'Live pricing is temporarily unavailable. Contact us to confirm fees.';
 return <><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(structuredData).replace(/</g,'\\u003c')}}/><script dangerouslySetInnerHTML={{__html:webMcpScript.replace(/</g,'\\u003c')}}/>{fx.needsZone&&<script dangerouslySetInnerHTML={{__html:timezoneCaptureScript}}/>}<Header preview={preview}/><main id="main-content">
   {query.notice==='unavailable'&&<section className="wrap"><p role="alert">Stripe checkout is temporarily unavailable. No payment has been requested.</p></section>}{query.notice==='cancelled'&&<section className="wrap"><p role="status">Checkout cancelled.</p></section>}
   <section className="hero grid-bg" id="home"><div className="wrap hero-layout">
     <div className="hero-copy"><p className="eyebrow">{'// HACKTIVIST HAVEN / CYBER EDUCATION'}</p><h1>CYBER EDUCATION.<br/>REAL<br/>ENVIRONMENTS.<br/><span className="outline">PRACTICAL<br/>KNOWLEDGE.</span></h1>
       <p className="hero-description">Structured technology and cybersecurity education through guided learning, live instruction and practical, real-life demonstrations.</p>
       <div className="actions"><a className="btn primary" href="#programmes">VIEW PROGRAMS <span>↗</span></a><a className="btn secondary" href="#trials">TRIAL CLASS <span>→</span></a></div></div>
     <Radar preview={preview}/>
   </div></section>
   <div className="signal-band"><div className="wrap">{['GUIDED LEARNING','LIVE INSTRUCTION','REAL-LIFE DEMONSTRATION','STRUCTURED PROGRESS'].map(t=><span key={t}>{t}</span>)}</div></div>
   <section className="grid-bg"><div className="wrap section philosophy split"><div><p className="eyebrow">01 / TRAINING PHILOSOPHY</p><h2>DON&apos;T JUST<br/>WATCH.<br/><span className="outline">UNDERSTAND.</span></h2></div><div><p>Security knowledge becomes useful when it can be applied. Every Hacktivist Haven session combines clear instruction with guided practice and real-life demonstration.</p><blockquote>“Learn it. Understand it.<br/>See it demonstrated.”</blockquote></div></div></section>
   <section className="section" id="about"><div className="wrap"><div className="split about-intro"><div><p className="eyebrow">ABOUT / HACKTIVIST HAVEN MALAYSIA</p><h2>BUILT IN MALAYSIA.<br/><span className="outline">FOUNDED WITH<br/>PURPOSE.</span></h2></div><div><p>Hacktivist Haven is a Malaysian cybersecurity education and training platform dedicated to making technical knowledge accessible through structured live instruction and practical learning.</p><p>Managed by <a href="https://nexaris.my">Nexaris.my</a>, Hacktivist Haven retains its own training identity and educational direction.</p></div></div></div></section>
   {leadership&&<FounderIntro profile={leadership.profile}/>}
   <section id="programmes" className="section alt-bg"><div className="wrap"><Heading label="02 / TRAINING PROGRAMS" solid="CHOOSE YOUR" outline="TRAINING TRACK." description="Each monthly track combines live teaching, practical demonstration and documented learning outcomes—not just access to videos."/>
   <div className="included"><strong>INCLUDED WITH EVERY MONTHLY TRACK</strong><span>Live instruction · Practical demonstrations · Progress record · Attendance transcript · Graded certificate (if eligible)</span></div>
   <p className="data-note">{priceNotice} {fx.currency!=='MYR'&&'Converted prices are estimates; Stripe checkout is charged in MYR.'} {fx.requested!==fx.currency&&'Exchange rate unavailable; showing MYR.'} {(fx.region!=='MY'||fx.currency!=='MYR')&&'International VAT/GST may apply according to local tax rules.'}</p>
   <div className="three-grid programme-grid">{programmes.map((p,i)=><article className="programme" key={p.id}><p className="eyebrow">0{i+1} / {p.label}</p><h3>{p.title}</h3><p>{p.description}</p><div className="programme-list"><p className="eyebrow">WHAT YOU WILL GET</p><ul>{p.points.map(pt=><li key={pt}>{pt}</li>)}</ul></div><div className="price-line"><span>FROM / MONTH</span><strong>{priceLabel(catalogue.prices[p.id]?.monthly)}</strong></div><div className="programme-actions"><PayButton programme={p.id} kind="MONTHLY" label="ENROL ↗"/><PayButton programme={p.id} kind="TRIAL" label="TRY A CLASS →"/></div></article>)}</div>
   {specialProgrammes.map(p => {
     const closed = p.application_closes_on !== null && p.application_closes_on < today;
     return <article className="programme" key={p.slug} id={p.slug}>
       <p className="eyebrow">SPECIAL PROGRAMME</p>
       <h3>{p.name}</h3>
       <div className="price-line"><span>PER MONTH</span><strong>{priceLabel(p.price_sen)}</strong></div>
       {p.application_closes_on && <p>{closed ? 'Applications closed on ' : 'Applications close on '}{dateLabel(p.application_closes_on)}.</p>}
       {p.planned_start_on && <p>Planned start: {dateLabel(p.planned_start_on)}.</p>}
       <p>New learners: pay {priceLabel(p.price_sen)} for the first month, then register with the email used at checkout. Existing learners who already paid by bank transfer should register or sign in without paying again. Class placement follows registration.</p>
       <div className="programme-actions">{!closed&&p.slug==='special-breaking-barriers-2027'&&<PayButton programme={p.slug} kind="MONTHLY" label="ENROL / PAY →"/>}{closed&&<span>Applications closed</span>}<Link href="/register">ALREADY PAID? CREATE ACCOUNT →</Link><Link href="/login">SIGN IN</Link></div>
     </article>;
   })}
   <div className="three-grid benefit-grid">{[['CERTIFICATE','Issued only after eligibility checks and authorised issuance, with grade, date and verification identifier.'],['TRAINING TRANSCRIPT','A structured record of modules, learning status and attendance.'],['INSTRUCTOR RECORD','Progress notes and attendance are designed to reflect participation and demonstrated understanding.']].map(([t,d])=><article key={t}><h3>{t}</h3><p>{d}</p></article>)}</div></div></section>
   <section id="classes" className="section grid-bg"><div className="wrap"><Heading label="03 / UPCOMING OPERATIONS" solid="LIVE TRAINING." outline="REAL SESSIONS." description="Upcoming classes for this month and next month. Select a calendar date to view its lessons."/>{schedule.mode==='live'?<><ClassCalendar base="/" period={period} sessions={schedule.sessions} selectedValue={query.day} error={false} limited={schedule.limited} page={1} now={period.now} publicView/>{upcomingSessions.length>0&&<div style={{marginTop:28}}><UpcomingClassCarousel period={upcomingLabel}>{upcomingSessions.map(s=>{
 const slug=programmeByName[s.programme];const studentOnly=slug==='special-breaking-barriers-2027';const track=programmes.find(p=>p.id===slug);const special=specialProgrammes.find(p=>p.slug===slug);const monthly=track?catalogue.prices[track.id]?.monthly:special?.price_sen;const upcoming=+new Date(s.starts_at)>period.now;const seats=s.seatsRemaining;const bookable=upcoming&&!!slug&&seats!==0;const status=!upcoming?'PAST':seats===0?'FULL':seats===null?'CHECK AVAILABILITY':seats<=5?'LIMITED':'OPEN';const colour=status==='OPEN'?'#80bd93':status==='LIMITED'?'#d2a36b':'#b0b0b0';
 return <article key={s.id} style={{display:'flex',flexDirection:'column',background:'#101010',padding:'clamp(20px,3vw,30px)',minWidth:0}}>
 <div style={{display:'flex',alignItems:'flex-start',justifyContent:'space-between',gap:12,marginBottom:24}}><span className="eyebrow" style={{margin:0,overflowWrap:'anywhere'}}>{s.programme}</span><span style={{border:'1px solid '+colour,color:colour,font:'10px var(--mono)',padding:'5px 7px',whiteSpace:'nowrap'}}>{status}</span></div>
 <h3 style={{fontSize:'clamp(1.15rem,2vw,1.6rem)',lineHeight:1.35,textTransform:'uppercase',margin:'0 0 22px'}}>{s.title}</h3>
 <dl style={{display:'grid',margin:'auto 0 20px',font:'11px var(--mono)',gap:0}}>
 {[['INSTRUCTOR',instructorNames.get(s.id)||'To be confirmed'],[ 'DATE / TIME',displayTime.format(new Date(s.starts_at))+' MYT' ],['ENDS',displayTime.format(new Date(s.ends_at))+' MYT'],['SEATS',seats===null?'Enquire for availability':seats===0?'Fully allocated':seats+' available']].map(([label,value])=><div key={label} style={{display:'flex',justifyContent:'space-between',gap:12,padding:'12px 0',borderTop:'1px solid var(--line)'}}><dt style={{color:'#9a9a9a'}}>{label}</dt><dd style={{margin:0,textAlign:'right',overflowWrap:'anywhere'}}>{value}</dd></div>)}</dl>
 {bookable&&monthly!=null&&<div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,background:'#1b1011',borderLeft:'2px solid var(--red)',padding:'15px 12px',marginBottom:12,font:'11px var(--mono)'}}><span>MONTHLY PROGRAMME</span><strong>{priceLabel(monthly)} / MONTH</strong></div>}
 {studentOnly?<Link href="/login" className="btn secondary" style={{width:'100%',justifyContent:'space-between',textAlign:'left'}}>FOR STUDENT ONLY</Link>:bookable?<PayButton programme={slug} kind="MONTHLY" session={s.id} label="ENROL / PAY →" full/>:<span style={{font:'11px var(--mono)',color:'#a0a0a0'}}>Not available for online booking</span>}
 </article>})}</UpcomingClassCarousel>{(currentSchedule.limited||nextSchedule.limited)&&<p className="data-note">Some sessions exceed the public listing limit. Use the calendar week view to find additional sessions.</p>}</div>}<p className="data-note">{upcomingSessions.length?'Published sessions · Malaysia time (MYT). Breaking Barriers sessions are for registered students only. For other programmes, pay for the programme, then register for class placement.':'No published upcoming sessions for this month or next month.'}</p><a className="btn secondary" href={enquiry('Upcoming classes enquiry')}>ENQUIRE ABOUT CLASSES →</a></>:<div className="sessions-empty"><span className="eyebrow">TRAINING SCHEDULE</span><h3>{schedule.mode==='disabled'?'Class listings are not available yet.':'Class schedule is temporarily unavailable.'}</h3><p>Contact Hacktivist Haven to enquire about the next live session.</p><a className="btn secondary" href={enquiry('Upcoming classes enquiry')}>ENQUIRE ABOUT CLASSES →</a></div>}</div></section>
   <section id="feedback" className="section grid-bg" aria-labelledby="feedback-heading"><div className="wrap">
    <div className="section-heading"><div><h2 id="feedback-heading">What They <span className="outline">Thought</span></h2></div><p>Feedback from Breaking Barriers: Women in Cybersecurity 2027.</p></div>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 250px),1fr))',gap:1,background:'var(--line)',border:'1px solid var(--line)'}}>
     {[
      {name:'Ai',country:'MY',quote:"Im rooting for this programme to deepen my understanding, expose more hands-on and real cybersec experience, and help sharpening my technical skills."},
      {name:'Xierra',country:'MY',quote:"Even with zero programming experience, I've always been curious about how systems are protected and how vulnerabilities work. Lately, I've become really interested in diving deeper into cybersecurity, especially bug bounty hunting!"},
      {name:'Farah Cheong',country:'MY',quote:"Thanks to the organizers for giving person like me a chance to learn this and hopefully can apply it in my next career move."},
      {name:'Fathima',country:'SG',quote:"I would like to sincerely thank the team for providing this learning opportunity at such an affordable cost, I'm really grateful 🫶🏽"}
     ].map(({name,country,quote})=><figure key={name} style={{display:'flex',flexDirection:'column',minWidth:0,margin:0,padding:'clamp(22px,3vw,32px)',background:'var(--panel)'}}>
      <span aria-hidden="true" style={{fontFamily:'Georgia,serif',fontSize:'54px',lineHeight:0.8,color:'var(--red)',marginBottom:18}}>“</span>
      <blockquote style={{margin:'0 0 28px',fontSize:'1rem',lineHeight:1.7,color:'var(--text)'}}>{quote}</blockquote>
      <figcaption style={{marginTop:'auto',borderTop:'1px solid var(--line)',paddingTop:16,display:'flex',justifyContent:'space-between',alignItems:'baseline',gap:10}}><strong style={{fontSize:'0.9rem'}}>{name}</strong><span style={{font:'11px var(--mono)',color:'var(--muted)'}}>{country}</span></figcaption>
     </figure>)}
    </div>
   </div></section>
   <section id="trials" className="section trial-bg"><div className="wrap split"><div><p className="eyebrow">04 / TRIAL ACCESS</p><h2>OBSERVE THE<br/><span className="outline">DIFFERENCE.</span></h2><p>Join one live, instructor-led session before committing monthly. Trials include a practical demonstration.</p><p className="data-note">{priceNotice}</p></div><div className="trial-list">{programmes.map(p=><div key={p.id}><span>{p.label}</span><div><strong>{priceLabel(catalogue.prices[p.id]?.trial)}</strong><small> / TRIAL SESSION</small><PayButton programme={p.id} kind="TRIAL" label="ENROL →"/></div></div>)}</div></div></section>
   <section className="grid-bg"><div className="wrap section how"><p className="eyebrow">05 / HOW TRAINING WORKS</p><div className="four-grid process-grid">{processSteps.map(([t,d],i)=><article key={t}><span className="index">0{i+1}</span><h3>{t}</h3><p>{d}</p></article>)}</div></div></section>
   <section id="merchandise" className="section grid-bg"><div className="wrap"><div className="section-heading"><div><p className="eyebrow">06 / HH MERCHS</p><h2>REPRESENT THE<br/><span className="outline">CULTURE.</span></h2></div><p>Official Hacktivist Haven apparel, accessories and corporate gifts.</p></div><div className="three-grid benefit-grid">{[['Lanyard','RM 13'],['Hoodie','RM 90'],['Sticker Collection','RM 6'],['Corporate Gift','RM 50 · Pre-order']].map(([name,price])=><article key={name}><h3>{name}</h3><p>{price}</p></article>)}</div><Link className="btn primary" href="/merchandise">SHOP MERCHANDISE →</Link></div></section>
   <section id="faq" className="grid-bg"><div className="wrap section faq"><p className="eyebrow">07 / FAQ</p>{faqs.map(([q,a],i)=><details key={q} open={i===0}><summary>{q}<span aria-hidden="true"/></summary><p>{a}</p></details>)}</div></section>
   <section className="enrol-banner"><div className="wrap enrol-inner"><div><p className="eyebrow">ENROLMENT / ENQUIRIES</p><h2>KNOWLEDGE IS<br/>AN OPERATIONAL ADVANTAGE.</h2></div><a className="btn dark" href="#programmes">BEGIN ENROLMENT ↗</a></div></section>
   {preview&&<section className="preview-links wrap"><p className="eyebrow">DEVELOPMENT REVIEW / SYNTHETIC EMPTY STATES</p><div>{['admin','student','tutor','guardian','super-admin'].map(role=><Link className="btn secondary" key={role} href={'/preview/'+role}>{role.replace('-',' ').toUpperCase()} →</Link>)}</div></section>}
 <nav aria-label="About and contact" className="wrap" style={{display:"flex",gap:"1.25rem",flexWrap:"wrap",paddingBlock:"1rem"}}><Link href="/about">About Hacktivist Haven</Link><Link href="/contact">Contact</Link></nav></main><Footer/></>;
}







