import {parseUuid} from '@/lib/admin/policy';
export type ReportFilters={p_start:string;p_end:string;p_programme:string|null;p_class:string|null;p_instructor:string|null;p_group:string};
export type ReportRow={section:string;label:string;period:string;value:number|null;denominator:number|null};
export function filterReport(q:Record<string,unknown>,now=new Date()):ReportFilters|null{
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 const tomorrow=new Date(Date.parse(today+'T00:00:00Z')+86400000).toISOString().slice(0,10);
 const start=q.start??today.slice(0,7)+'-01',end=q.end??tomorrow,group=q.group??'day';
 const valid=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v&&v>='2000-01-01'&&v<='2100-01-01';
 if(!valid(start)||!valid(end)||end<=start||Date.parse(end)-Date.parse(start)>366*86400000||typeof group!=='string'||!['day','week','month'].includes(group))return null;
 const programme=q.programme||null,cls=q.class||null,tutor=q.instructor||null;
 if(programme!==null&&(typeof programme!=='string'||!/^[a-z0-9-]{1,100}$/.test(programme)))return null;
 if((cls!==null&&!parseUuid(cls))||(tutor!==null&&!parseUuid(tutor)))return null;
 return {p_start:start,p_end:end,p_programme:programme,p_class:parseUuid(cls),p_instructor:parseUuid(tutor),p_group:group};
}
export function asQuery(f:ReportFilters){
 return new URLSearchParams({start:f.p_start,end:f.p_end,programme:f.p_programme??'',class:f.p_class??'',instructor:f.p_instructor??'',group:f.p_group}).toString();
}
export function calculated(r:ReportRow){
 if(r.denominator!==null)return r.denominator>0&&r.value!==null?(r.label==='Average assessment score'?r.value/r.denominator:100*r.value/r.denominator):null;
 return r.value;
}
export function csvCell(v:unknown){
 let s=String(v??'');if(typeof v==='string'&&(/^[\s\u0000-\u001f]*[=+\-@]/u.test(s)||/^[\t\r\n]/.test(s)))s="'"+s;
 return '"'+s.replaceAll('"','""')+'"';
}
export function reportCSV(rows:ReportRow[]){
 if(rows.length>5000)throw new Error('Export limit exceeded');
 return ['section,label,period,value,denominator',...rows.map(r=>[r.section,r.label,r.period,r.value,r.denominator].map(csvCell).join(','))].join('\r\n')+'\r\n';
}

export function reportRows(data:unknown):ReportRow[]|null {
 if(!Array.isArray(data)||!data.every(r=>r&&typeof r==='object'&&typeof r.section==='string'&&typeof r.label==='string'&&(r.period==='current'||r.period==='previous')&&(r.value===null||typeof r.value==='number')&&(r.denominator===null||typeof r.denominator==='number')))return null;
 return data as ReportRow[];
}
