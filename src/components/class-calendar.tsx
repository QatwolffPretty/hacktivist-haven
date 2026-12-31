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
function CalendarExport({session,publicView}:{session:CalendarSession;publicView:boolean}) {
  const start=calendarTimestamp(session.starts_at), end=calendarTimestamp(session.ends_at);
  const title=publicView?session.title:session.classTitle+' — '+session.title;
  const description='Hacktivist Haven | '+session.programme;
  const apple='/api/calendar?'+new URLSearchParams({id:session.id,visibility:publicView?'public':'private',date:session.starts_at.slice(0,10)}).toString();
  const google='https://calendar.google.com/calendar/render?'+new URLSearchParams({action:'TEMPLATE',text:title,dates:start+'/'+end,details:description,ctz:'Asia/Kuala_Lumpur'}).toString();
  const iconStyle={display:'inline-grid',placeItems:'center',width:44,height:44,flexShrink:0,border:'1px solid #4a4a4a',background:'#101010'} as const;
  return <div role="group" aria-label="Session links" style={{display:'flex',flexWrap:'wrap',gap:8,alignItems:'center'}}>
    <a href="https://discord.gg/HXyzhsXmv" target="_blank" rel="noopener noreferrer" aria-label="Join Hacktivist Haven Discord server" title="Join Discord server" style={iconStyle}><svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24"><path fill="#5865F2" d="M19.7 5.1a18 18 0 0 0-4.4-1.4l-.6 1.2a16 16 0 0 0-5.4 0l-.6-1.2a18 18 0 0 0-4.4 1.4C1.5 9.3.6 13.5 1 17.7a18 18 0 0 0 5.4 2.7l1.2-1.9a12 12 0 0 1-1.8-.9l.4-.3a13.4 13.4 0 0 0 11.6 0l.4.3a12 12 0 0 1-1.8.9l1.2 1.9a18 18 0 0 0 5.4-2.7c.5-4.8-.9-9-3.3-12.6ZM8.2 15.6c-1.1 0-2-1-2-2.2s.9-2.2 2-2.2 2 1 2 2.2-.9 2.2-2 2.2Zm7.6 0c-1.1 0-2-1-2-2.2s.9-2.2 2-2.2 2 1 2 2.2-.9 2.2-2 2.2Z"/></svg></a>
    <a href={apple} aria-label="Add to Apple Calendar" title="Add to Apple Calendar" style={iconStyle}><svg aria-hidden="true" width="26" height="26" viewBox="0 0 28 28"><rect x="1" y="1" width="26" height="26" rx="6" fill="#fff"/><path d="M1 7a6 6 0 0 1 6-6h14a6 6 0 0 1 6 6v3H1Z" fill="#f03d43"/><text x="14" y="22" textAnchor="middle" fontSize="13" fontWeight="600" fill="#202124" fontFamily="Arial,sans-serif">31</text></svg></a>
    <a href={google} target="_blank" rel="noopener noreferrer" aria-label="Add to Google Calendar" title="Add to Google Calendar" style={iconStyle}><svg aria-hidden="true" width="26" height="26" viewBox="0 0 28 28"><path d="M3 1h22v8H9v16H1V3a2 2 0 0 1 2-2Z" fill="#4285f4"/><path d="M25 1h2v17l-8 8V9h6Z" fill="#34a853"/><path d="M1 19h18v8H3a2 2 0 0 1-2-2Z" fill="#fbbc04"/><path d="M19 19h8l-8 8Z" fill="#ea4335"/><rect x="8" y="8" width="13" height="13" fill="#fff"/><text x="14.5" y="18" textAnchor="middle" fontSize="10" fontWeight="600" fill="#4285f4" fontFamily="Arial,sans-serif">31</text></svg></a>
  </div>;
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
  const url=(v:string,d:string,day?:string) => base+'?'+new URLSearchParams({view:v,date:d,page:String(page),...(day?{day}:{}),...(!publicView?{tab:'calendar'}:{})}).toString()+(publicView?'#classes':'');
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
        {manage&&<Link className="btn secondary" href={url(view,anchor,selected).replace('tab=calendar','tab=classes')+'#schedule-session'}>SCHEDULE LESSON ON THIS DATE</Link>}
        {selectedSessions.length===0?<p>No sessions scheduled for this date.</p>:<ul>{selectedSessions.map(s=><li key={s.id}><div><strong>{s.title}</strong><span>{publicView?s.programme:s.classTitle+' · '+s.programme}</span>{publicView&&<span>{s.seatsRemaining==null?'Enquire for availability':s.seatsRemaining===0?'Fully allocated':s.seatsRemaining+' seats available'}</span>}</div><span>{sessionTime(s)}</span>{manage&&+new Date(s.starts_at)>now&&<Link className="btn secondary" href={url(view,anchor,selected)+'&editSession='+encodeURIComponent(s.id)+'#edit-session'}>EDIT SESSION</Link>}{+new Date(s.ends_at)>now&&<CalendarExport session={s} publicView={publicView}/>}</li>)}</ul>}
      </div>
    </>}
  </section>;
}

