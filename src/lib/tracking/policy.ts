export const attendanceStatuses = ['PRESENT','ABSENT','LATE','EXCUSED'] as const;
export function attendanceValue(value:unknown) {
 return typeof value==='string'&&attendanceStatuses.includes(value as typeof attendanceStatuses[number])?value as typeof attendanceStatuses[number]:null;
}
export function boundedInteger(value:unknown,max:number) {
 if(typeof value!=='string'||!/^\d{1,10}$/.test(value))return null;
 const n=Number(value);return Number.isSafeInteger(n)&&n>=0&&n<=max?n:null;
}
export function boundedText(value:unknown,max:number) {
 if(typeof value!=='string')return null;
 const text=value.trim();return text.length<=max?text:null;
}
export function trackingRoute(role:string){return ['super-admin','admin','tutor','student'].includes(role);}
