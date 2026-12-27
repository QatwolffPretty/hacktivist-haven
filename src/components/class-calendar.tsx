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
          return <Link key={day} href={url(view,anchor,day)+(publicView?'':'#day-agenda')} aria-label={dayFmt.format(civil(day))+' · '+items.length+' sessions'+(items.length?' · '+items.map(s=>s.title).join(', '):'')} aria-current={day===selected?'date':undefined}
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
        {selectedSessions.length===0?<p>No sessions scheduled for this date.</p>:<ul>{selectedSessions.map(s=><li key={s.id}><div><strong>{s.title}</strong><span>{publicView?s.programme:s.classTitle+' · '+s.programme}</span>{publicView&&<span>{s.seatsRemaining==null?'Enquire for availability':s.seatsRemaining===0?'Fully allocated':s.seatsRemaining+' seats available'}</span>}</div><span>{sessionTime(s)}</span>{manage&&+new Date(s.starts_at)>now&&<Link className="btn secondary" href={url(view,anchor,selected)+'&editSession='+encodeURIComponent(s.id)+'#edit-session'}>EDIT SESSION</Link>}</li>)}</ul>}
      </div>
    </>}
  </section>;
}
