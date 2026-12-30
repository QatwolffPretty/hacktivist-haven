import Link from 'next/link';
import { calendarPeriod, malaysiaDay, sessionsForDay, validDay, type CalendarSession } from '@/lib/learning/calendar';

const dayFmt = new Intl.DateTimeFormat('en-MY',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
const monthFmt = new Intl.DateTimeFormat('en-MY',{month:'long',year:'numeric',timeZone:'UTC'});
const shortFmt = new Intl.DateTimeFormat('en-MY',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const timeFmt = new Intl.DateTimeFormat('en-MY',{hour:'numeric',minute:'2-digit',timeZone:'Asia/Kuala_Lumpur'});
const civil = (d:string) => new Date(d+'T00:00:00Z');
const dateTimeFmt = new Intl.DateTimeFormat('en-MY',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'Asia/Kuala_Lumpur'});
function sessionTime(s:CalendarSession) {
  const format=malaysiaDay(s.starts_at)===malaysiaDay(s.ends_at)?timeFmt:dateTimeFmt;
  return `${format.format(new Date(s.starts_at))} – ${format.format(new Date(s.ends_at))}`;
}

// Calendar exports contain only information already shown in this calendar.
// UTC timestamps preserve the actual event time on any device/time zone.
const calendarTimestamp=(value:string|Date)=>new Date(value).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
const escapeCalendarText=(value:string)=>value.replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
function foldCalendarLine(line:string) {
  const encoder=new TextEncoder();
  let parts:string[]=[], current='', length=0;
  for(const character of line){
    const size=encoder.encode(character).length;
    if(length+size>75){parts.push(current);current=' ';length=1;}
    current+=character;length+=size;
  }
  parts.push(current);
  return parts.join('\r\n');
}
function CalendarExport({session,publicView}:{session:CalendarSession;publicView:boolean}) {
  const start=calendarTimestamp(session.starts_at), end=calendarTimestamp(session.ends_at);
  const title=publicView?session.title:session.classTitle+' — '+session.title;
  const description='Hacktivist Haven | '+session.programme;
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Hacktivist Haven//Class Schedule//EN','CALSCALE:GREGORIAN',
    'BEGIN:VEVENT','UID:'+encodeURIComponent(session.id)+'@hacktivisthaven.tech','DTSTAMP:'+calendarTimestamp(new Date()),
    'DTSTART:'+start,'DTEND:'+end,'SUMMARY:'+escapeCalendarText(title),'DESCRIPTION:'+escapeCalendarText(description),
    'END:VEVENT','END:VCALENDAR'];
  const ics=lines.map(foldCalendarLine).join('\r\n')+'\r\n';
  const google='https://calendar.google.com/calendar/render?'+new URLSearchParams({action:'TEMPLATE',text:title,dates:start+'/'+end,details:description,ctz:'Asia/Kuala_Lumpur'}).toString();
  return <details style={{flex:'0 0 100%',paddingTop:4}}>
    <summary style={{cursor:'pointer',fontSize:'.8rem',fontWeight:600}}>ADD TO CALENDAR</summary>
    <div style={{display:'flex',flexWrap:'wrap',gap:8,paddingTop:8}}>
      <a className="btn secondary" href={'data:text/calendar;charset=utf-8,'+encodeURIComponent(ics)} download="hacktivist-haven-session.ics">APPLE / OUTLOOK (.ICS)</a>
      <a className="btn secondary" href={google} target="_blank" rel="noopener noreferrer">GOOGLE CALENDAR</a>
    </div>
  </details>;
}

export function ClassCalendar({base,period,sessions,selectedValue,error,limited,page,manage=false,now,publicView=false}:{
  base:string;period:ReturnType<typeof calendarPeriod>;sessions:CalendarSession[];
  selectedValue:unknown;error:boolean;limited:boolean;page:number;manage?:boolean;now:number;publicView?:boolean
}) {
  const {days,anchor,today,view,previous,next}=period;
  const requested=validDay(selectedValue);
  const selected=requested && days.includes(requested)?requested:days.includes(today)?today:
    days.find(d=>sessionsForDay(sessions,d).length>0)??days[0];
  const selectedSessions=sessionsForDay(sessions,selected);
  const url=(v:string,d:string,day?:string) => base+'?'+new URLSearchParams({view:v,date:d,page:String(page),...(day?{day}:{})}).toString()+(publicView?'#classes':'');
  const heading=view==='month'?monthFmt.format(civil(anchor)):`${shortFmt.format(civil(days[0]))} – ${shortFmt.format(civil(days.at(-1)!))}`;
  return <section className="portal-card hh-calendar" aria-label="Class calendar">
    <div className="hh-calendar-head">
      <div><p className="eyebrow">CLASS SCHEDULE / MYT</p><h2>{heading}</h2></div>
      <nav className="hh-calendar-controls" aria-label="Calendar controls">
        <div className="hh-calendar-toggle"><Link href={url('month',selected,selected)} aria-current={view==='month'?'page':undefined}>Month</Link><Link href={url('week',selected,selected)} aria-current={view==='week'?'page':undefined}>Week</Link></div>
        <Link href={url(view,previous)} aria-label="Previous period">←</Link><Link href={url(view,today)}>Today</Link><Link href={url(view,next)} aria-label="Next period">→</Link>
      </nav>
    </div>
    {error?<p role="alert">Calendar data unavailable. Please retry.</p>:<>
      {limited&&<p role="status">This period contains more than 250 sessions. Switch to Week to narrow the results.</p>}
      <div className="hh-calendar-grid">
        {['MON','TUE','WED','THU','FRI','SAT','SUN'].map(d=><div key={d} className="hh-calendar-weekday">{d}</div>)}
        {days.map(day=>{
          const items=sessionsForDay(sessions,day);
          return <Link key={day} href={url(view,anchor,day).replace(/#classes$/,'')+'#day-agenda'} aria-label={dayFmt.format(civil(day))+' · '+items.length+' sessions'+(items.length?' · '+items.map(s=>s.title).join(', '):'')} aria-current={day===selected?'date':undefined}
            className={'hh-calendar-day'+(day===selected?' is-selected':'')+(day===today?' is-today':'')+(items.length?' has-sessions':'')+(day.slice(0,7)!==anchor.slice(0,7)&&view==='month'?' is-outside':'')}>
            <span className="hh-calendar-date">{Number(day.slice(-2))}</span>
            {items.slice(0,3).map(s=><span className="hh-calendar-event" key={s.id}><time>{timeFmt.format(new Date(s.starts_at))}</time><span className="hh-calendar-event-class">{s.classLabel??s.classTitle}</span>{!publicView&&<span className="hh-calendar-event-title">{s.title}</span>}</span>)}
            {items.length>3&&<span className="hh-calendar-more">+{items.length-3} more</span>}
          </Link>;
        })}
      </div>
      <div id="day-agenda" className="hh-calendar-agenda">
        <h3>{dayFmt.format(civil(selected))}</h3>
        {manage&&<Link className="btn secondary" href={url(view,anchor,selected)+'#schedule-session'}>ADD SESSION ON THIS DATE</Link>}
        {selectedSessions.length===0?<p>No sessions scheduled for this date.</p>:<ul>{selectedSessions.map(s=><li key={s.id}><div><strong>{s.title}</strong><span>{publicView?s.programme:s.classTitle+' · '+s.programme}</span>{publicView&&<span>{s.seatsRemaining==null?'Enquire for availability':s.seatsRemaining===0?'Fully allocated':s.seatsRemaining+' seats available'}</span>}</div><span>{sessionTime(s)}</span>{manage&&+new Date(s.starts_at)>now&&<Link className="btn secondary" href={url(view,anchor,selected)+'&editSession='+encodeURIComponent(s.id)+'#edit-session'}>EDIT SESSION</Link>}{+new Date(s.ends_at)>now&&<CalendarExport session={s} publicView={publicView}/>}</li>)}</ul>}
      </div>
    </>}
  </section>;
}
