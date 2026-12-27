import {readAccount} from '@/lib/auth/account';
import {hasRoute} from '@/lib/auth/policy';
import {learningWorkspaceEnabled} from '@/lib/learning/config';
import {createClient} from '@/lib/supabase/server';
import {filterReport,reportCSV,calculated,reportRows} from '@/lib/reporting/filters';
export const dynamic='force-dynamic';
export async function GET(req:Request,{params}:{params:Promise<{role:string}>}){
 const {role}=await params,a=await readAccount();
 if(!(await learningWorkspaceEnabled())||!['admin','super-admin'].includes(role)||a.status!=='active'||!hasRoute(a.account.roles,role))return new Response('Not found',{status:404,headers:{'Cache-Control':'no-store'}});
 const q=Object.fromEntries(new URL(req.url).searchParams),f=filterReport(q);
 if(!f)return new Response('Invalid filters',{status:400});
 const db=await createClient(),r=await db.rpc('report_rows',f);
 const data=reportRows(r.data);
 if(r.error||!data)return new Response('Report unavailable',{status:503,headers:{'Cache-Control':'no-store'}});
 if(data.length>5000)return new Response('Narrow filters to export at most 5,000 rows',{status:413});
 const rows=data.filter(x=>(!q.section||q.section==='all'||x.section===q.section)&&(!q.search||x.label.toLowerCase().includes(q.search.slice(0,100).toLowerCase()))).sort((a,b)=>q.sort==='value'?(calculated(b)??-1)-(calculated(a)??-1):a.label.localeCompare(b.label));
 return new Response(reportCSV(rows),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="hh-report.csv"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}
