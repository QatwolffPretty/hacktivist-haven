import { createClient } from '@/lib/supabase/server';
import { readAccount } from '@/lib/auth/account';
import { publicScheduleEnabled } from '@/lib/learning/public-schedule';
export const dynamic='force-dynamic';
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

const missing=()=>new Response('Calendar event unavailable',{status:404,headers:{'Cache-Control':'private, no-store'}});
export async function GET(request:Request) {
  const q=new URL(request.url).searchParams,id=q.get('id'),date=q.get('date');
  if(!id||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return missing();
  try {
    const client=await createClient();
    let event:{title:string;starts_at:string;ends_at:string;programme:string}|undefined;
    if(q.get('visibility')==='public'){
      if(!publicScheduleEnabled()||!date||!/^20\d{2}-\d{2}-\d{2}$/.test(date))return missing();
      const from=new Date(date+'T00:00:00Z');if(!Number.isFinite(+from))return missing();
      const to=new Date(+from+86400000);
      const {data,error}=await client.rpc('public_class_schedule',{p_start:from.toISOString(),p_end:to.toISOString()});
      if(error)return missing();
      event=data?.find(row=>row.id===id);
    }else{
      if((await readAccount()).status!=='active')return missing();
      const {data:session,error}=await client.from('sessions').select('title,class_id,starts_at,ends_at,cancelled_at').eq('id',id).maybeSingle();
      if(error||!session||session.cancelled_at)return missing();
      const {data:group,error:groupError}=await client.from('classes').select('title,programme_slug').eq('id',session.class_id).maybeSingle();
      if(groupError||!group)return missing();
      event={title:group.title+' — '+session.title,starts_at:session.starts_at,ends_at:session.ends_at,programme:group.programme_slug};
    }
    if(!event||+new Date(event.ends_at)<=Date.now())return missing();
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Hacktivist Haven//Learning Schedule//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH','BEGIN:VEVENT','UID:'+id+'@hacktivisthaven.tech','DTSTAMP:'+calendarTimestamp(new Date()),'DTSTART:'+calendarTimestamp(event.starts_at),'DTEND:'+calendarTimestamp(event.ends_at),'SUMMARY:'+escapeCalendarText(event.title),'DESCRIPTION:'+escapeCalendarText('Hacktivist Haven | '+event.programme),'END:VEVENT','END:VCALENDAR'];
    return new Response(lines.map(foldCalendarLine).join('\r\n')+'\r\n',{headers:{'Content-Type':'text/calendar; charset=utf-8','Content-Disposition':'inline; filename="hacktivist-haven-lesson.ics"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
  }catch{return missing();}
}
