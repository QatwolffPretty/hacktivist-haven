// Calendar dates are civil dates in Malaysia (UTC+8). UTC dates are used only
// for arithmetic; midnight query boundaries are converted to actual instants.
export type CalendarView = 'month' | 'week';
const DAY = 86_400_000;
const OFFSET = 8 * 3_600_000;
const fmt = (d: Date) => d.toISOString().slice(0,10);
export function validDay(value: unknown): string | null {
  if (typeof value !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+d) && fmt(d) === value ? value : null;
}
export const malaysiaDay = (value: string | Date) => fmt(new Date(+new Date(value) + OFFSET));
const civil = (day: string) => new Date(day + 'T00:00:00Z');
export const shiftDay = (day: string, amount: number) => fmt(new Date(+civil(day)+DAY*amount));
const monday = (day: string) => shiftDay(day, -(civil(day).getUTCDay()+6)%7);
const instant = (day: string) => new Date(+civil(day)-OFFSET).toISOString();
export function calendarPeriod(viewValue: unknown, dateValue: unknown, now = new Date()) {
  const today = malaysiaDay(now);
  const view: CalendarView = viewValue === 'week' ? 'week' : 'month';
  const anchor = validDay(dateValue) ?? today;
  const monthStart = anchor.slice(0,7)+'-01';
  const m = civil(monthStart);
  const nextMonth = fmt(new Date(Date.UTC(m.getUTCFullYear(),m.getUTCMonth()+1,1)));
  const prevMonth = fmt(new Date(Date.UTC(m.getUTCFullYear(),m.getUTCMonth()-1,1)));
  const first = monday(view==='month'?monthStart:anchor);
  const end = view==='week'?shiftDay(first,7):shiftDay(monday(shiftDay(nextMonth,-1)),7);
  const days: string[] = [];
  for(let day=first; day<end;day=shiftDay(day,1)) days.push(day);
  return {now:now.getTime(),view,anchor,today,days,first,end,startInstant:instant(first),endInstant:instant(end),
    previous:view==='week'?shiftDay(first,-7):prevMonth,next:view==='week'?end:nextMonth};
}
export type CalendarSession = {id:string;title:string;classTitle:string;classLabel?:string;programme:string;starts_at:string;ends_at:string;seatsRemaining?:number|null};
export function sessionsForDay(sessions:CalendarSession[],day:string) {
  const start=instant(day), end=instant(shiftDay(day,1));
  return sessions.filter(s=>+new Date(s.starts_at)<+new Date(end) && +new Date(s.ends_at)>+new Date(start));
}
