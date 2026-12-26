// LOCAL QA ONLY: synthetic HTTP provider exercising the real SDK/SSR integration.
// This is not Supabase Auth, PostgREST, or an application runtime.
import http from 'node:http';
import { createHmac, createHash, randomUUID } from 'node:crypto';

const password = 'Qa-fixture-password!1';
const updatedPassword = 'Qa-new-fixture-pass!2';
const roles = [
  ['student', ['STUDENT']], ['admin', ['ADMIN']], ['superadmin',['SUPER_ADMIN']],
  ['tutor', ['INSTRUCTOR']], ['guardian',['GUARDIAN']], ['multi',['STUDENT','GUARDIAN']],
  ['suspended',['STUDENT']], ['unconfirmed',['STUDENT']], ['norole',[]], ['refresh',['STUDENT']], ['tutor2',['INSTRUCTOR']], ['onboard',['STUDENT']], ['otherlearner',['STUDENT']], ['newtutor',['STUDENT']], ['tracklearner',['STUDENT']], ['tracktutor',['INSTRUCTOR']], ['billingmulti',['ADMIN','STUDENT']],
];
const users = new Map(roles.map(([name, assigned], i) => {
  const id = '00000000-0000-4000-8000-' + String(i+1).padStart(12,'0');
  return [name + '@example.test', { id, name, email: name+'@example.test', password, assigned, confirmed: name !== 'unconfirmed', status: name === 'suspended' ? 'SUSPENDED' : 'ACTIVE' }];
}));
const programmes = [{slug:'adult',name:'Adult',active:true},{slug:'student',name:'IT Student',active:true},{slug:'kids',name:'Kids',active:true}];
const plans = programmes.flatMap((p,i)=>['MONTHLY','TRIAL'].map((kind,j)=>({
  id:'10000000-0000-4000-8000-'+String(i*2+j+1).padStart(12,'0'), programme_slug:p.slug, kind, active:true,
  price_sen:[[19900,5000],[12900,2900],[9900,2000]][i][j],
})));
const audit = [];
const learningClasses = [], learningSessions = [], invitations = [], admissions = [], enrolments = [];
const placements=[];
const batch10Modules=[],batch10Completions=[],batch10Notes=[],batch10Links=[],batch10Resources=[],batch10Objects=new Set();
const labFixtures=[],labAttemptFixtures=[],labResultFixtures=[];
const noticeFixtures=new Map(),noticePrefs=new Map();
const assessmentFixtures=[],assessmentAttempts=[],assessmentResults=[];
const eventFixtures=[],eventEntries=[],eventRegistrations=[],eventChallenges=[];
let financeFixture=false;
const attendanceRows=[], attendanceAudits=[], progressRows=[];
function admin(s){return s?.u.confirmed && s.u.status==='ACTIVE' && s.u.assigned.some(r=>r==='ADMIN'||r==='SUPER_ADMIN');}
function profile(u){return {id:u.id,display_name:'QA '+u.name,account_status:u.status,created_at:'2026-01-01T00:00:00Z',updated_at:'2026-01-01T00:00:00Z'};}
const sessions = new Map(), refreshes = new Map(), recoveries = new Map(), codes = new Map(), stats = { refresh: 0, password: 0 };
// Reset synthetic state before each independent test. Never part of app code.
const originalUsers = structuredClone(users);
const originalPlans = structuredClone(plans);
function resetFixture() {
  users.clear();
  for (const [email, user] of structuredClone(originalUsers)) users.set(email,user);
  plans.splice(0,plans.length,...structuredClone(originalPlans));
  for (const list of [audit,learningClasses,learningSessions,invitations,admissions,enrolments,placements,batch10Modules,batch10Completions,batch10Notes,batch10Links,batch10Resources,labFixtures,labAttemptFixtures,labResultFixtures,assessmentFixtures,assessmentAttempts,assessmentResults,eventFixtures,eventEntries,eventRegistrations,eventChallenges,attendanceRows,attendanceAudits,progressRows]) list.length=0;
  for (const map of [batch10Objects,noticeFixtures,noticePrefs,sessions,refreshes,recoveries,codes]) map.clear();
  financeFixture=false; stats.refresh=0; stats.password=0;
}
const secret = 'fixture-only-hmac-secret-not-real-credential';
const encode = x => Buffer.from(JSON.stringify(x)).toString('base64url');
function userJSON(u) { return { id:u.id, aud:'authenticated', role:'authenticated', email:u.email, is_anonymous:false, email_confirmed_at:u.confirmed ? '2026-01-01T00:00:00Z' : null, confirmed_at:u.confirmed ? '2026-01-01T00:00:00Z' : null, created_at:'2026-01-01T00:00:00Z', updated_at:'2026-01-01T00:00:00Z', app_metadata:{provider:'email',providers:['email']}, user_metadata:{role:'SUPER_ADMIN'}, identities:[] }; }
function makeSession(u, sessionId=randomUUID(), short=false) {
  const now = Math.floor(Date.now()/1000), exp = now + (short ? 20 : 3600);
  const jwt = encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:u.id,aud:'authenticated',role:'authenticated',exp,iat:now,session_id:sessionId,email:u.email});
  const token=jwt+'.'+createHmac('sha256',secret).update(jwt).digest('base64url');
  const refresh=randomUUID();
  const item={u,sessionId,exp,refresh};
  sessions.set(token,item); refreshes.set(refresh,item);
  return {access_token:token,token_type:'bearer',expires_in:exp-now,expires_at:exp,refresh_token:refresh,user:userJSON(u)};
}
function session(req) { const token=req.headers.authorization?.replace(/^Bearer /,''); const s=sessions.get(token); return s && s.exp > Date.now()/1000 ? s : null; }
function json(res, code, data) { res.writeHead(code, {'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data)); }
async function body(req) { let b=''; for await(const chunk of req)b+=chunk;return b?JSON.parse(b):{}; }
function fail(res,code=400) { json(res,code,{code:'invalid_credentials',message:'Synthetic QA rejection'}); }
function generateCode(email, challenge, type) {
  const code=randomUUID(); codes.set(code,{email,challenge,type}); return code;
}
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1:54329');
  const path=url.pathname;
  try {
    if(path==='/qa/reset'&&req.method==='POST'){resetFixture();return json(res,200,{ok:true});}
    if(path==='/qa/seed-membership'&&req.method==='POST'){financeFixture=true;return json(res,200,{ok:true});}
    if(path==='/qa/seed-placements'&&req.method==='POST'){
      const learner=users.get('onboard@example.test');
      if(!admissions.some(a=>a.student_id===learner.id))admissions.push({student_id:learner.id,invitation_id:randomUUID()});
      for(const code of ['A','B']) if(!learningClasses.some(c=>c.cohort_code===code)) learningClasses.push({revision:0,id:randomUUID(),title:'Breaking Barriers — Class '+code,programme_slug:'special-breaking-barriers-2027',cohort_code:code,preferred_window:'QA only',instructor_id:null,capacity:null,manual_enrolment_allowed:false});
      return json(res,200,{ok:true});
    }
    if(path==='/qa/seed-tracking'&&req.method==='POST'){
      const learner=users.get('tracklearner@example.test'),tutor=users.get('tracktutor@example.test');
      const c={id:randomUUID(),title:'QA tracking cohort',programme_slug:'adult',instructor_id:tutor.id,capacity:2,manual_enrolment_allowed:true};
      learningClasses.push(c);admissions.push({student_id:learner.id,invitation_id:randomUUID()});
      enrolments.push({id:randomUUID(),class_id:c.id,student_id:learner.id,seat_no:1,created_at:new Date(Date.now()-3*86400000).toISOString()});
      learningSessions.push({revision:0,cancelled_at:null,id:randomUUID(),class_id:c.id,title:'QA past lesson',starts_at:new Date(Date.now()-2*86400000).toISOString(),ends_at:new Date(Date.now()-86400000).toISOString()});
      return json(res,200,{classId:c.id});
    }
    if (path==='/qa/health') return json(res,200,{ready:true});
    if (path==='/qa/stats') return json(res,200,stats);
    if (path==='/qa/code') { const entry=recoveries.get(url.searchParams.get('email')); return entry ? json(res,200,{code:entry}) : fail(res,404); }
    if (path==='/auth/v1/token'&&req.method==='POST') {
      const data=await body(req); const grant=url.searchParams.get('grant_type');
      if(grant==='password'){
        stats.password++;
        const u=users.get(data.email); if (!u || u.password!==data.password) return fail(res);
        return json(res,200,makeSession(u,undefined,u.name==='refresh'));
      }
      if(grant==='refresh_token'){
        const old=refreshes.get(data.refresh_token);if(!old) return fail(res);
        refreshes.delete(data.refresh_token);stats.refresh++;
        return json(res,200,makeSession(old.u,old.sessionId));
      }
      if(grant==='pkce'){
        const entry=codes.get(data.auth_code);if(!entry) return fail(res);
        if(createHash('sha256').update(data.code_verifier||'').digest('base64url')!==entry.challenge) return fail(res);
        codes.delete(data.auth_code); const u=users.get(entry.email);if(!u)return fail(res);
        u.confirmed=true; return json(res,200,makeSession(u));
      }
      return fail(res);
    }
    if(path==='/auth/v1/signup'&&req.method==='POST'){
      const data=await body(req);
      if (users.has(data.email)) return json(res,200,userJSON(users.get(data.email)));
      const u={id:randomUUID(),name:'new learner',email:data.email,password:data.password,assigned:['STUDENT'],confirmed:false,status:'ACTIVE'};
      users.set(u.email,u); recoveries.set(u.email,generateCode(u.email,data.code_challenge,'signup'));
      return json(res,200,userJSON(u));
    }
    if(path==='/auth/v1/recover'&&req.method==='POST'){
      const data=await body(req);
      if(users.has(data.email)) recoveries.set(data.email,generateCode(data.email,data.code_challenge,'recovery'));
      return json(res,200,{});
    }
    if(path==='/auth/v1/user'){
      const s=session(req);if(!s)return fail(res,401);
      if(req.method==='PUT') {const data=await body(req);if(data.password!==updatedPassword)return fail(res);s.u.password=data.password;}
      return json(res,200,userJSON(s.u));
    }
    if(path==='/auth/v1/.well-known/jwks.json')return json(res,200,{keys:[]});
    if(path==='/auth/v1/logout'&&req.method==='POST'){
      const s=session(req);if(!s)return fail(res,401);
      for(const [token,item] of sessions)if(item.sessionId===s.sessionId||url.searchParams.get('scope')==='global'&&item.u.id===s.u.id){sessions.delete(token);refreshes.delete(item.refresh);}
      res.writeHead(204);return res.end();
    }
    if(path==='/rest/v1/profiles'||path==='/rest/v1/user_roles'){
      const s=session(req);if(!s)return fail(res,401);
      if(path.endsWith('profiles')){
        const id=url.searchParams.get('id');
        if(id==='eq.'+s.u.id)return json(res,200,[profile(s.u)]);
        if(admin(s)&&!id)return json(res,200,[...users.values()].map(profile));
        if(admin(s)&&id?.startsWith('in.')) { const ids=id.slice(4,-1).split(','); return json(res,200,[...users.values()].filter(u=>ids.includes(u.id)&&u.status==='ACTIVE').map(profile)); }
        return json(res,200,[]);
      }
      const target=url.searchParams.get('user_id');
      if(admin(s)&&url.searchParams.get('role')==='eq.INSTRUCTOR') return json(res,200,[...users.values()].filter(u=>u.assigned.includes('INSTRUCTOR')).map(u=>({user_id:u.id,role:'INSTRUCTOR'})));
      if(target==='eq.'+s.u.id&&s.u.status==='ACTIVE')return json(res,200,s.u.assigned.map(role=>({role,user_id:s.u.id})));
      if(admin(s)&&target?.startsWith('in.')){
        const ids=target.slice(4,-1).split(',');
        return json(res,200,[...users.values()].filter(u=>ids.includes(u.id)).flatMap(u=>u.assigned.map(role=>({user_id:u.id,role}))));
      }
      return json(res,200,[]);
    }
    if(['/rest/v1/attendance','/rest/v1/attendance_audit','/rest/v1/latest_learning_progress'].includes(path)||['/rest/v1/rpc/learning_roster','/rest/v1/rpc/record_attendance','/rest/v1/rpc/record_learning_progress'].includes(path)){
      const s=session(req);if(!s||!s.u.confirmed||s.u.status!=='ACTIVE')return fail(res,403);
      const manages=c=>admin(s)||learningClasses.some(x=>x.id===c&&x.instructor_id===s.u.id&&s.u.assigned.includes('INSTRUCTOR'));
      const own=r=>r.student_id===s.u.id&&s.u.assigned.includes('STUDENT')&&admissions.some(a=>a.student_id===s.u.id);
      const filter=r=>['class_id','student_id'].every(k=>!url.searchParams.has(k)||url.searchParams.get(k)==='eq.'+r[k]);
      if(req.method==='GET'){
        const data=path.endsWith('/attendance_audit')?attendanceAudits.filter(r=>manages(r.class_id)):path.endsWith('/attendance')?attendanceRows.filter(r=>manages(r.class_id)||own(r)):progressRows.filter(r=>manages(r.class_id)||own(r));
        return json(res,200,data.filter(filter));
      }
      if(req.method!=='POST')return fail(res,403);
      const d=await body(req);
      if(path.endsWith('/learning_roster'))return json(res,200,manages(d.p_class)?enrolments.filter(e=>e.class_id===d.p_class).map(e=>({student_id:e.student_id,display_name:profile([...users.values()].find(u=>u.id===e.student_id)).display_name,enrolled_at:e.created_at})):[]);
      const isAttendance=path.endsWith('/record_attendance'), lesson=learningSessions.find(x=>x.id===d.p_session), c=isAttendance?lesson?.class_id:d.p_class;
      if(!c||!manages(c)||!enrolments.some(e=>e.class_id===c&&e.student_id===d.p_student))return json(res,200,'denied');
      const stamp=new Date().toISOString();
      if(isAttendance){
        if(new Date(lesson.starts_at)>new Date())return json(res,200,'denied');
        const old=attendanceRows.find(x=>x.session_id===d.p_session&&x.student_id===d.p_student);
        if((old?.revision??0)!==d.p_expected)return json(res,200,'stale');
        if(old?.status===d.p_status)return json(res,200,'unchanged');
        if(old&&!d.p_reason.trim())return json(res,200,'reason-required');
        const record={id:old?.id??randomUUID(),session_id:d.p_session,class_id:c,student_id:d.p_student,status:d.p_status,revision:d.p_expected+1,updated_at:stamp};
        attendanceAudits.unshift({id:randomUUID(),attendance_id:record.id,class_id:c,actor_id:s.u.id,old_status:old?.status??null,new_status:record.status,revision:record.revision,reason:d.p_reason,changed_at:stamp});
        if(old)Object.assign(old,record);else attendanceRows.push(record);
      }else{
        const old=progressRows.find(x=>x.class_id===c&&x.student_id===d.p_student);
        if((old?.revision??0)!==d.p_expected)return json(res,200,'stale');
        if(old?.progress_percent===d.p_percent&&old?.feedback===d.p_feedback)return json(res,200,'unchanged');
        const record={id:randomUUID(),class_id:c,student_id:d.p_student,progress_percent:d.p_percent,feedback:d.p_feedback,revision:d.p_expected+1,recorded_at:stamp};
        if(old)Object.assign(old,record);else progressRows.push(record);
      }
      return json(res,200,'saved');
    }
    if(path.startsWith('/storage/v1/object/hh-learning-pdfs/')&&req.method==='POST'){
      const s=session(req),id=path.split('/').at(-1)?.replace(/\.pdf$/,'');const r=batch10Resources.find(x=>x.id===id);
      if(!s||!r||r.created_by!==s.u.id||r.status!=='PENDING')return fail(res,403);
      for await(const chunk of req){void chunk;}batch10Objects.add(id);return json(res,200,{Key:'hh-learning-pdfs/'+id+'.pdf',Id:id});
    }
    // Batch 14 browser-only fixtures; real SQL isolation and calculations tested separately.
    if(['/rest/v1/notifications','/rest/v1/notification_preferences','/rest/v1/rpc/inbox_open','/rest/v1/rpc/mark_notice','/rest/v1/rpc/set_notice_preferences','/rest/v1/rpc/sweep_notices','/rest/v1/rpc/report_rows'].includes(path)){
      const s=session(req);if(!s||!s.u.confirmed||s.u.status!=='ACTIVE')return fail(res,403);
      const uid=s.u.id;
      if(path.endsWith('/inbox_open'))return json(res,200,true);
      if(path.endsWith('/report_rows')){
        if(!admin(s))return fail(res,403);
        return json(res,200,[{section:'revenue',label:'Verified manual receipts (sen)',period:'current',value:1500,denominator:null},{section:'revenue',label:'Verified manual receipts (sen)',period:'previous',value:1000,denominator:null},{section:'revenue_by_product',label:'=SUM(1,2)',period:'current',value:1500,denominator:null},{section:'overview',label:'Assessment review required',period:'current',value:1,denominator:null}]);
      }
      if(!noticeFixtures.has(uid))noticeFixtures.set(uid,[{id:randomUUID(),recipient_id:uid,kind:'CLASS',message:'Synthetic class notice.',created_at:new Date().toISOString(),read_at:null}]);
      if(path.endsWith('/notifications'))return json(res,200,noticeFixtures.get(uid));
      if(path.endsWith('/notification_preferences'))return json(res,200,[{recipient_id:uid,reminders:noticePrefs.get(uid)??true}]);
      if(path.endsWith('/mark_notice')){const d=await body(req),n=noticeFixtures.get(uid).find(n=>n.id===d.p_id);if(n)n.read_at=new Date().toISOString();return json(res,200,!!n);}
      if(path.endsWith('/set_notice_preferences')){const d=await body(req);noticePrefs.set(uid,d.p_reminders);return json(res,200,true);}
      if(path.endsWith('/sweep_notices'))return admin(s)?json(res,200,0):fail(res,403);
    }
    // Batch 13 synthetic browser fixture. SQL tests exercise real scoring and flags.
    if(['/rest/v1/events','/rest/v1/ctf_entries','/rest/v1/event_registrations','/rest/v1/challenges','/rest/v1/rpc/events_open','/rest/v1/rpc/save_event','/rest/v1/rpc/event_transition','/rest/v1/rpc/create_challenge','/rest/v1/rpc/register_event','/rest/v1/rpc/ctf_scoreboard','/rest/v1/rpc/my_ctf_progress'].includes(path)){
      const s=session(req);if(!s||!s.u.confirmed||s.u.status!=='ACTIVE')return fail(res,403);
      const manages=c=>admin(s)||learningClasses.some(x=>x.id===c&&x.instructor_id===s.u.id&&s.u.assigned.includes('INSTRUCTOR'));
      const own=c=>enrolments.some(e=>e.class_id===c&&e.student_id===s.u.id)&&s.u.assigned.includes('STUDENT');
      const eventManage=id=>eventFixtures.some(e=>e.id===id&&manages(e.class_id));
      const myReg=id=>eventRegistrations.find(r=>r.event_id===id&&r.student_id===s.u.id);
      if(req.method==='GET'){
        let rows=path.endsWith('/events')?eventFixtures.filter(e=>manages(e.class_id)||(own(e.class_id)&&e.status==='PUBLISHED')):path.endsWith('/event_registrations')?eventRegistrations.filter(r=>eventManage(r.event_id)||r.student_id===s.u.id):path.endsWith('/ctf_entries')?eventEntries.filter(e=>eventManage(e.event_id)||myReg(e.event_id)?.entry_id===e.id):eventChallenges.filter(c=>eventManage(c.event_id));
        rows=rows.filter(r=>['id','event_id','student_id'].every(k=>!url.searchParams.get(k)?.startsWith('eq.')||url.searchParams.get(k)==='eq.'+r[k]));
        return json(res,200,rows);
      }
      const d=await body(req);
      if(path.endsWith('/events_open'))return json(res,200,true);
      if(path.endsWith('/save_event')){if(!manages(d.p_class))return fail(res,403);const e={id:randomUUID(),class_id:d.p_class,title:d.p_title,description:d.p_description,kind:d.p_kind,participation:d.p_participation,starts_at:d.p_start,ends_at:d.p_end,registration_closes_at:d.p_close,capacity:d.p_capacity,team_limit:d.p_team_limit,status:'DRAFT',created_by:s.u.id,created_at:new Date().toISOString()};eventFixtures.push(e);return json(res,200,e.id);}
      if(path.endsWith('/create_challenge')){if(!eventManage(d.p_event))return fail(res,403);const c={id:randomUUID(),event_id:d.p_event,title:d.p_title,description:d.p_description,category:d.p_category,points:d.p_points,hint_penalty:d.p_penalty,has_hint:!!d.p_hint,created_at:new Date().toISOString()};eventChallenges.push(c);return json(res,200,c.id);}
      if(path.endsWith('/event_transition')){const e=eventFixtures.find(x=>x.id===d.p_event);if(!e||!eventManage(e.id))return fail(res,403);e.status=d.p_state;return json(res,200,true);}
      if(path.endsWith('/register_event')){const e=eventFixtures.find(x=>x.id===d.p_event);if(!e||!own(e.class_id)||e.status!=='PUBLISHED')return fail(res,403);const entry={id:randomUUID(),event_id:e.id,alias:d.p_alias,created_by:s.u.id};eventEntries.push(entry);eventRegistrations.push({event_id:e.id,student_id:s.u.id,entry_id:entry.id});return json(res,200,entry.id);}
      if(path.endsWith('/ctf_scoreboard')){if(!eventManage(d.p_event)&&!myReg(d.p_event))return fail(res,403);return json(res,200,eventEntries.filter(e=>e.event_id===d.p_event).map(e=>({alias:e.alias,score:0,solves:0,last_solve:null})));}
      if(path.endsWith('/my_ctf_progress'))return json(res,200,[]);
      return fail(res,404);
    }
    // Synthetic UI fixture only; actual SQL authorization/scoring tested with PGlite.
    if(['/rest/v1/assessments','/rest/v1/assessment_submissions','/rest/v1/assessment_results','/rest/v1/certificate_rules','/rest/v1/certificates','/rest/v1/rpc/assessments_open','/rest/v1/rpc/my_learning_rank','/rest/v1/rpc/create_assessment','/rest/v1/rpc/publish_assessment','/rest/v1/rpc/submit_assessment','/rest/v1/rpc/review_assessment','/rest/v1/rpc/certificate_eligibility'].includes(path)){
      const s=session(req);if(!s||!s.u.confirmed||s.u.status!=='ACTIVE')return fail(res,403);
      const manages=c=>admin(s)||learningClasses.some(x=>x.id===c&&x.instructor_id===s.u.id&&s.u.assigned.includes('INSTRUCTOR'));
      const own=c=>enrolments.some(e=>e.class_id===c&&e.student_id===s.u.id)&&s.u.assigned.includes('STUDENT');
      const canSee=a=>manages(a.class_id)||a.student_id===s.u.id;
      if(req.method==='GET'){
        const rows=path.endsWith('/assessments')?assessmentFixtures.filter(a=>manages(a.class_id)||(own(a.class_id)&&a.published)):path.endsWith('/assessment_submissions')?assessmentAttempts.filter(canSee):path.endsWith('/assessment_results')?assessmentResults.filter(r=>assessmentAttempts.some(a=>a.id===r.submission_id&&canSee(a))):[];
        return json(res,200,rows.filter(r=>['class_id','student_id','published'].every(k=>!url.searchParams.get(k)?.startsWith('eq.')||url.searchParams.get(k)==='eq.'+r[k])));
      }
      const d=await body(req);
      if(path.endsWith('/assessments_open'))return json(res,200,true);
      if(path.endsWith('/my_learning_rank'))return json(res,200,'Foundation');
      if(path.endsWith('/certificate_eligibility'))return json(res,200,[]);
      if(path.endsWith('/create_assessment')){if(!manages(d.p_class))return fail(res,403);const a={id:randomUUID(),class_id:d.p_class,title:d.p_title,instructions:d.p_instructions,mode:d.p_mode,pass_score:d.p_pass,max_attempts:d.p_max,mandatory:d.p_mandatory,published:false,created_by:s.u.id,created_at:new Date().toISOString()};assessmentFixtures.push(a);return json(res,200,a.id);}
      if(path.endsWith('/publish_assessment')){const a=assessmentFixtures.find(x=>x.id===d.p_id);if(!a||!manages(a.class_id))return fail(res,403);a.published=true;return json(res,200,true);}
      if(path.endsWith('/submit_assessment')){const a=assessmentFixtures.find(x=>x.id===d.p_assessment);if(!a||!a.published||!own(a.class_id))return fail(res,403);assessmentAttempts.push({id:d.p_id,assessment_id:a.id,class_id:a.class_id,student_id:s.u.id,attempt_no:1,answer:d.p_answer,evidence:d.p_evidence,submitted_at:new Date().toISOString()});return json(res,200,d.p_id);}
      if(path.endsWith('/review_assessment')){const a=assessmentAttempts.find(x=>x.id===d.p_submission);if(!a||!manages(a.class_id)||a.student_id===s.u.id)return fail(res,403);assessmentResults.push({submission_id:a.id,score:d.p_score,passed:d.p_score>=70,feedback:d.p_feedback,reviewed_by:s.u.id,reviewed_at:new Date().toISOString()});return json(res,200,true);}
      return fail(res,404);
    }
    if(['/rest/v1/lab_assignments','/rest/v1/lab_attempts','/rest/v1/lab_results','/rest/v1/rpc/lab_workspace_open','/rest/v1/rpc/save_lab','/rest/v1/rpc/start_lab','/rest/v1/rpc/submit_lab','/rest/v1/rpc/review_lab'].includes(path)){
      const s=session(req);if(!s||!s.u.confirmed||s.u.status!=='ACTIVE')return fail(res,403);
      const manages=c=>admin(s)||learningClasses.some(x=>x.id===c&&x.instructor_id===s.u.id&&s.u.assigned.includes('INSTRUCTOR'));
      const own=c=>enrolments.some(e=>e.class_id===c&&e.student_id===s.u.id)&&s.u.assigned.includes('STUDENT');
      const canAttempt=a=>manages(a.class_id)||a.student_id===s.u.id;
      if(req.method==='GET'){
        let rows=path.endsWith('/lab_assignments')?labFixtures.filter(l=>manages(l.class_id)||(own(l.class_id)&&l.published&&!l.archived_at)):path.endsWith('/lab_attempts')?labAttemptFixtures.filter(canAttempt):labResultFixtures.filter(r=>labAttemptFixtures.some(a=>a.id===r.attempt_id&&canAttempt(a)));
        rows=rows.filter(r=>['id','class_id','student_id','published'].every(k=>!url.searchParams.get(k)?.startsWith('eq.')||url.searchParams.get(k)==='eq.'+r[k])).filter(r=>url.searchParams.get('archived_at')!=='is.null'||!r.archived_at);
        return json(res,200,rows);
      }
      const d=await body(req),stamp=new Date().toISOString();
      if(path.endsWith('/lab_workspace_open'))return json(res,200,true);
      if(path.endsWith('/save_lab')){if(!manages(d.p_class))return fail(res,403);const old=labFixtures.find(l=>l.id===d.p_id);const l={id:old?.id??randomUUID(),class_id:d.p_class,title:d.p_title,kind:d.p_kind,instructions:d.p_instructions,max_attempts:d.p_max,published:d.p_publish,archived_at:d.p_archive?stamp:null,due_at:d.p_due,revision:d.p_expected+1,created_by:s.u.id,updated_at:stamp};if(old)Object.assign(old,l);else labFixtures.push(l);return json(res,200,l.id);}
      if(path.endsWith('/start_lab')){const l=labFixtures.find(l=>l.id===d.p_lab);if(!l||!own(l.class_id)||!l.published||l.archived_at)return fail(res,403);const old=labAttemptFixtures.find(a=>a.lab_id===l.id&&a.student_id===s.u.id&&a.status==='OPEN');if(old)return json(res,200,old.id);const a={id:randomUUID(),lab_id:l.id,class_id:l.class_id,student_id:s.u.id,attempt_no:1,status:'OPEN',evidence:null,created_at:stamp,submitted_at:null};labAttemptFixtures.push(a);return json(res,200,a.id);}
      const a=labAttemptFixtures.find(a=>a.id===d.p_attempt);if(!a)return fail(res,403);
      if(path.endsWith('/submit_lab')){if(a.student_id!==s.u.id||a.status!=='OPEN')return fail(res,403);Object.assign(a,{status:d.p_abandon?'ABANDONED':'SUBMITTED',evidence:d.p_abandon?null:d.p_evidence,submitted_at:d.p_abandon?null:stamp});return json(res,200,true);}
      if(path.endsWith('/review_lab')){if(!manages(a.class_id)||a.student_id===s.u.id||a.status!=='SUBMITTED')return fail(res,403);labResultFixtures.push({attempt_id:a.id,outcome:d.p_outcome,feedback:d.p_feedback,reviewed_by:s.u.id,reviewed_at:stamp});return json(res,200,true);}
      return fail(res,404);
    }
    if(['/rest/v1/learning_modules','/rest/v1/learning_resources','/rest/v1/module_completions','/rest/v1/instructor_notes','/rest/v1/learning_workspace_audit','/rest/v1/guardian_relationships','/rest/v1/rpc/own_learning_classes','/rest/v1/rpc/save_learning_module','/rest/v1/rpc/mark_module_completion','/rest/v1/rpc/add_instructor_note','/rest/v1/rpc/link_guardian_email','/rest/v1/rpc/revoke_guardian_link','/rest/v1/rpc/guardian_summary','/rest/v1/rpc/reserve_learning_resource','/rest/v1/rpc/finish_learning_resource'].includes(path)){
      const s=session(req);if(!s||!s.u.confirmed||s.u.status!=='ACTIVE')return fail(res,403);
      const root=s.u.assigned.includes('SUPER_ADMIN'),manages=c=>admin(s)||learningClasses.some(x=>x.id===c&&x.instructor_id===s.u.id&&s.u.assigned.includes('INSTRUCTOR')),own=c=>enrolments.some(e=>e.class_id===c&&e.student_id===s.u.id);
      const filter=r=>['id','class_id','student_id','module_id','guardian_id'].every(k=>!url.searchParams.get(k)?.startsWith('eq.')||url.searchParams.get(k)==='eq.'+r[k]);
      if(req.method==='GET'){
        let rows=[];if(path.endsWith('/learning_modules'))rows=batch10Modules.filter(m=>manages(m.class_id)||(own(m.class_id)&&m.published&&!m.archived_at)).filter(m=>url.searchParams.get('published')!=='eq.true'||m.published).filter(m=>url.searchParams.get('archived_at')!=='is.null'||!m.archived_at);
        if(path.endsWith('/learning_resources'))rows=batch10Resources.filter(r=>batch10Modules.some(m=>m.id===r.module_id&&(manages(m.class_id)||(own(m.class_id)&&m.published&&!m.archived_at&&r.status==='READY'))));
        if(path.endsWith('/module_completions'))rows=batch10Completions.filter(m=>manages(m.class_id)||m.student_id===s.u.id);
        if(path.endsWith('/instructor_notes'))rows=batch10Notes.filter(m=>admin(s)||(manages(m.class_id)&&m.author_id===s.u.id));
        if(path.endsWith('/guardian_relationships'))rows=root?batch10Links:[];
        return json(res,200,rows.filter(filter));
      }
      const d=await body(req);
      if(path.endsWith('/own_learning_classes'))return json(res,200,learningClasses.filter(c=>own(c.id)).map(c=>({id:c.id,title:c.title})));
      if(path.endsWith('/save_learning_module')){
        if(!manages(d.p_class))return fail(res,403);const old=batch10Modules.find(m=>m.id===d.p_id&&m.class_id===d.p_class);
        if(d.p_id&&(!old||old.revision!==d.p_expected))return fail(res);
        const m={id:old?.id??randomUUID(),class_id:d.p_class,title:d.p_title,sequence_no:d.p_sequence,objectives:d.p_objectives,instructions:d.p_instructions,published:d.p_publish&&!d.p_archive,archived_at:d.p_archive?new Date().toISOString():null,revision:d.p_expected+1};
        if(old)Object.assign(old,m);else batch10Modules.push(m);return json(res,200,m.id);
      }
      if(path.endsWith('/reserve_learning_resource')){const m=batch10Modules.find(x=>x.id===d.p_module);if(!m||!manages(m.class_id))return fail(res,403);const id=randomUUID();batch10Resources.push({id,module_id:m.id,title:d.p_title,created_by:s.u.id,status:'PENDING',object_path:id+'.pdf',created_at:new Date().toISOString()});return json(res,200,id);}
      if(path.endsWith('/finish_learning_resource')){const r=batch10Resources.find(x=>x.id===d.p_id),m=r&&batch10Modules.find(x=>x.id===r.module_id);if(!m||!manages(m.class_id)||(!d.p_archive&&!batch10Objects.has(r.id)))return json(res,200,false);r.status=d.p_archive?'ARCHIVED':'READY';return json(res,200,true);}
      if(path.endsWith('/mark_module_completion')){
        const m=batch10Modules.find(m=>m.id===d.p_module);if(!m||!manages(m.class_id)||!enrolments.some(e=>e.class_id===m.class_id&&e.student_id===d.p_student))return json(res,200,false);
        const old=batch10Completions.find(x=>x.module_id===m.id&&x.student_id===d.p_student);if((old?.revision??0)!==d.p_expected)return json(res,200,false);
        const r={module_id:m.id,class_id:m.class_id,student_id:d.p_student,revision:d.p_expected+1,completed:d.p_completed};if(old)Object.assign(old,r);else batch10Completions.push(r);return json(res,200,true);
      }
      if(path.endsWith('/add_instructor_note')){if(!manages(d.p_class))return json(res,200,false);batch10Notes.push({id:randomUUID(),class_id:d.p_class,student_id:d.p_student,author_id:s.u.id,note:d.p_note,created_at:new Date().toISOString()});return json(res,200,true);}
      if(path.endsWith('/link_guardian_email')){const g=users.get(d.p_guardian_email),st=users.get(d.p_student_email);if(!root||!g||!st||!d.p_verified||!admissions.some(a=>a.student_id===st.id))return fail(res);const l={id:randomUUID(),guardian_id:g.id,student_id:st.id,revoked_at:null,verified_at:new Date().toISOString()};batch10Links.push(l);return json(res,200,l.id);}
      if(path.endsWith('/revoke_guardian_link')){const l=root&&batch10Links.find(x=>x.id===d.p_id);if(!l)return json(res,200,false);l.revoked_at=new Date().toISOString();return json(res,200,true);}
      if(path.endsWith('/guardian_summary')){return json(res,200,batch10Links.filter(l=>l.guardian_id===s.u.id&&!l.revoked_at).flatMap(l=>enrolments.filter(e=>e.student_id===l.student_id).map(e=>({student_id:l.student_id,display_name:profile([...users.values()].find(u=>u.id===l.student_id)).display_name,class_id:e.class_id,class_title:learningClasses.find(c=>c.id===e.class_id)?.title,marked_count:0,present_count:0,progress_percent:null,completed_modules:batch10Completions.filter(m=>m.class_id===e.class_id&&m.student_id===l.student_id&&m.completed).length}))));}
      return fail(res,404);
    }
    if(path==='/rest/v1/learning_invitations'||path==='/rest/v1/learner_admissions'||path==='/rest/v1/enrolments'||path==='/rest/v1/breaking_barriers_placements'||path.startsWith('/rest/v1/rpc/')){
      const s=session(req);if(!s||!s.u.confirmed||s.u.status!=='ACTIVE')return fail(res,403);
      const root=s.u.assigned.includes('SUPER_ADMIN');
      if(path.endsWith('/rpc/edit_class')||path.endsWith('/rpc/edit_session')){
        const d=await body(req), cls=path.endsWith('/rpc/edit_class');
        if(!root)return fail(res,403);
        const item=(cls?learningClasses:learningSessions).find(x=>x.id===(cls?d.p_class:d.p_session));
        if(!item||(item.revision??0)!==d.p_expected)return json(res,200,false);
        if(cls)Object.assign(item,{title:d.p_title,preferred_window:d.p_window,instructor_id:d.p_tutor,capacity:d.p_capacity});
        else if(d.p_cancel)item.cancelled_at=new Date().toISOString();
        else Object.assign(item,{title:d.p_title,starts_at:d.p_start,ends_at:d.p_end});
        item.revision=(item.revision??0)+1;return json(res,200,true);
      }
      if(path.endsWith('/learning_invitations')){
        if(!root)return fail(res,403);
        if(req.method==='POST'){
          const d=await body(req);
          if(!['STUDENT','INSTRUCTOR'].includes(d.invited_role)||invitations.some(i=>i.email===d.email&&i.invited_role===d.invited_role&&!i.claimed_at&&!i.revoked_at))return fail(res);
          invitations.push({id:randomUUID(),...d,created_at:new Date().toISOString(),expires_at:new Date(Date.now()+7*86400000).toISOString(),claimed_at:null,revoked_at:null,created_by:s.u.id});
          res.writeHead(201);return res.end();
        }
        return json(res,200,invitations);
      }
      if(path.endsWith('/breaking_barriers_placements'))return json(res,200,admin(s)?placements:[]);
      if(path.endsWith('/rpc/assign_breaking_barriers_placement')){
        const d=await body(req), old=placements.find(x=>x.student_id===d.p_student);
        if(!root||!admissions.some(a=>a.student_id===d.p_student)||!learningClasses.some(c=>c.id===d.p_class&&c.cohort_code))return fail(res,403);
        if((old?.revision??0)!==d.p_expected_revision)return json(res,200,false);
        if(old?.class_id===d.p_class)return json(res,200,true);
        const item={student_id:d.p_student,class_id:d.p_class,revision:d.p_expected_revision+1,assigned_at:new Date().toISOString()};
        if(old)Object.assign(old,item);else placements.push(item);
        return json(res,200,true);
      }
      if(path.endsWith('/rpc/my_breaking_barriers_placement')){
        const p=placements.find(p=>p.student_id===s.u.id), c=p&&learningClasses.find(c=>c.id===p.class_id);
        return json(res,200,c?[{cohort_code:c.cohort_code,class_title:c.title,preferred_window:c.preferred_window}]:[]);
      }
      if(path.endsWith('/rpc/create_programme_draft')){
        const d=await body(req);
        if(!root||programmes.some(p=>p.slug===d.p_slug)||!d.p_slug.startsWith('special-')||!Number.isInteger(d.p_price_sen)||d.p_price_sen<1)return fail(res,403);
        programmes.push({slug:d.p_slug,name:d.p_name,audience:'adult',active:false,application_closes_on:d.p_closes,planned_start_on:d.p_start});
        plans.push({id:randomUUID(),programme_slug:d.p_slug,kind:'MONTHLY',price_sen:d.p_price_sen,active:false});
        return json(res,200,true);
      }
      if(path.endsWith('/rpc/claim_learning_invitation')){
        const d=await body(req);const i=invitations.find(i=>i.email===s.u.email&&i.invited_role===d.p_role&&!i.claimed_at&&!i.revoked_at&&new Date(i.expires_at)>new Date());
        if(!i)return json(res,200,false);
        i.claimed_at=new Date().toISOString();i.claimed_by=s.u.id;
        if(!s.u.assigned.includes(d.p_role))s.u.assigned.push(d.p_role);
        if(d.p_role==='STUDENT'&&!admissions.some(a=>a.student_id===s.u.id))admissions.push({student_id:s.u.id,invitation_id:i.id,admitted_at:i.claimed_at});
        return json(res,200,true);
      }
      if(path.endsWith('/rpc/revoke_learning_invitation')){
        const d=await body(req);const i=root&&invitations.find(i=>i.id===d.p_id&&!i.claimed_at&&!i.revoked_at);
        if(!i)return json(res,200,false);i.revoked_at=new Date().toISOString();return json(res,200,true);
      }
      if(path.endsWith('/learner_admissions'))return json(res,200,admin(s)?admissions:admissions.filter(a=>a.student_id===s.u.id));
      if(path.endsWith('/enrolments')){
        if(req.method==='POST'){
          if(!admin(s))return fail(res,403);
          const d=await body(req);const c=learningClasses.find(c=>c.id===d.class_id&&c.manual_enrolment_allowed&&c.programme_slug==='adult');
          if(!c||!admissions.some(a=>a.student_id===d.student_id)||enrolments.filter(e=>e.class_id===d.class_id).length>=c.capacity||enrolments.some(e=>e.class_id===d.class_id&&e.student_id===d.student_id))return fail(res);
          enrolments.push({id:randomUUID(),...d,seat_no:enrolments.filter(e=>e.class_id===d.class_id).length+1,created_at:new Date().toISOString(),created_by:s.u.id});
          res.writeHead(201);return res.end();
        }
        return json(res,200,admin(s)?enrolments:enrolments.filter(e=>e.student_id===s.u.id||learningClasses.some(c=>c.id===e.class_id&&c.instructor_id===s.u.id)));
      }
      return fail(res,404);
    }
    if(path==='/rest/v1/classes'||path==='/rest/v1/sessions'){
      const s=session(req); if(!s||!s.u.confirmed||s.u.status!=='ACTIVE')return fail(res,403);
      const isClass=path.endsWith('classes');
      const accessible=admin(s)?learningClasses:learningClasses.filter(c=>(s.u.assigned.includes('INSTRUCTOR')&&c.instructor_id===s.u.id)||(s.u.assigned.includes('STUDENT')&&enrolments.some(e=>e.class_id===c.id&&e.student_id===s.u.id)));
      const visible=url.searchParams.get('manual_enrolment_allowed')==='eq.true'?accessible.filter(c=>c.manual_enrolment_allowed):url.searchParams.get('programme_slug')==='eq.special-breaking-barriers-2027'?accessible.filter(c=>c.programme_slug==='special-breaking-barriers-2027'&&c.cohort_code):accessible;
      if(req.method==='POST'){
        if(!admin(s))return fail(res,403);
        const data=await body(req);
        if(isClass){
          const u=[...users.values()].find(u=>u.id===data.instructor_id);
          if(!u||!u.assigned.includes('INSTRUCTOR')||!u.confirmed||u.status!=='ACTIVE')return fail(res);
          learningClasses.push({revision:0,id:randomUUID(),...data,created_at:new Date().toISOString(),created_by:s.u.id});
        }else{
          if(!learningClasses.some(c=>c.id===data.class_id)||data.ends_at<=data.starts_at||learningSessions.some(x=>x.class_id===data.class_id&&x.starts_at===data.starts_at))return fail(res);
          learningSessions.push({revision:0,cancelled_at:null,id:randomUUID(),...data,created_at:new Date().toISOString(),created_by:s.u.id});
        }
        res.writeHead(201);return res.end();
      }
      if(req.method!=='GET')return fail(res,403);
      return json(res,200,isClass?visible.filter(x=>!url.searchParams.get('id')?.startsWith('eq.')||x.id===url.searchParams.get('id').slice(3)):learningSessions.filter(x=>(!url.searchParams.get('id')?.startsWith('eq.')||x.id===url.searchParams.get('id').slice(3))&&(url.searchParams.get('cancelled_at')!=='is.null'||!x.cancelled_at)&&visible.some(c=>c.id===x.class_id)&&(!url.searchParams.get('starts_at')?.startsWith('lt.')||new Date(x.starts_at)<new Date(url.searchParams.get('starts_at').slice(3)))&&(!url.searchParams.get('ends_at')?.startsWith('gt.')||new Date(x.ends_at)>new Date(url.searchParams.get('ends_at').slice(3)))&&(!url.searchParams.has('class_id')||url.searchParams.get('class_id')==='eq.'+x.class_id||url.searchParams.get('class_id').startsWith('in.(')&&url.searchParams.get('class_id').slice(4,-1).split(',').includes(x.class_id))));
    }
    // Billing browser coverage uses an empty synthetic finance workspace; SQL tests exercise the lifecycle.
    if(['/rest/v1/invoices','/rest/v1/payment_receipts','/rest/v1/payment_settings','/rest/v1/qa_membership_status'].includes(path)){
      const s=session(req);if(!s||req.method!=='GET')return fail(res,403);
      if(financeFixture&&(s.u.name==='student'||admin(s))){
        const id='50000000-0000-4000-8000-000000000001',student=users.get('student@example.test').id;
        if(path.endsWith('/invoices'))return json(res,200,url.searchParams.has('student_id')&&url.searchParams.get('student_id')!=='eq.'+student?[]:[{id,student_id:student,programme_name:'Breaking Barriers',billing_month:'2026-12-01',amount_sen:1500,status:'PAID',settings_id:'50000000-0000-4000-8000-000000000002'}]);
        if(path.endsWith('/qa_membership_status'))return json(res,200,[{invoice_id:id,student_id:student,starts_at:'2026-11-30T16:00:00Z',ends_at:'2026-12-31T16:00:00Z',activated_at:'2026-12-25T06:00:00Z',state:'ACTIVE'}]);
      }
      return json(res,200,[]);
    }
    if(['/rest/v1/membership_plans','/rest/v1/programmes','/rest/v1/catalogue_price_audit'].includes(path)){
      const s=session(req);if(!admin(s))return fail(res,403);
      if(path.endsWith('programmes'))return json(res,200,programmes);
      if(path.endsWith('catalogue_price_audit'))return json(res,200,[...audit].reverse());
      if(req.method==='PATCH'){
        const data=await body(req);
        const plan=plans.find(p=>url.searchParams.get('id')==='eq.'+p.id&&url.searchParams.get('price_sen')==='eq.'+p.price_sen);
        if(!plan)return json(res,200,[]);
        if(!Number.isInteger(data.price_sen)||data.price_sen<0)return fail(res);
        if(plan.price_sen!==data.price_sen) audit.push({id:randomUUID(),actor_id:s.u.id,plan_id:plan.id,old_price_sen:plan.price_sen,new_price_sen:data.price_sen,changed_at:new Date().toISOString()});
        plan.price_sen=data.price_sen;
        return json(res,200,[{id:plan.id}]);
      }
      return json(res,200,url.searchParams.get('kind')==='eq.MONTHLY'?plans.filter(p=>p.kind==='MONTHLY'):plans);
    }
    return fail(res,404);
  } catch {return fail(res,500);}
});
server.listen(54329,'127.0.0.1',()=>console.log('LOCAL synthetic Auth provider ready (no external calls)'));
