import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {test} from 'node:test';
import assert from 'node:assert/strict';
test('Batch 9C-A class and session editing, audit, roster and cancellation',async()=>{
 const d=new PGlite();await d.waitReady;
 try {
 await d.exec(`create role anon nologin;create role authenticated nologin;create schema auth;
 create table auth.users(id uuid primary key,is_anonymous boolean default false,email_confirmed_at timestamptz,email text);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;
 create schema storage;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,metadata jsonb,unique(bucket_id,name));
 alter table storage.objects enable row level security;
 grant usage on schema storage to anon,authenticated;grant select,insert,update,delete on storage.objects to anon,authenticated;`);
 const dir=new URL('../supabase/migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(x=>x.endsWith('.sql')).sort())await d.exec(await readFile(new URL(f,dir),'utf8'));
 const [root,admin,student,other,tutor,guardian]=Array.from({length:6},(_,i)=>'20000000-0000-4000-8000-00000000000'+(i+1));
 for(const [id,role] of [[root,'SUPER_ADMIN'],[admin,'ADMIN'],[student,'STUDENT'],[other,'STUDENT'],[tutor,'INSTRUCTOR'],[guardian,'GUARDIAN']]){
  await d.query('insert into auth.users(id,email_confirmed_at,email) values($1,now(),$2)',[id,id+'@example.test']);
  await d.query('delete from public.user_roles where user_id=$1',[id]);await d.query('insert into public.user_roles(user_id,role) values($1,$2)',[id,role]);
 }
 const as=async(role,id,fn)=>{await d.exec('set role '+role);await d.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);try{return await fn();}finally{await d.exec('reset role');}};
 const call=async(fn,args=[])=> (await d.query('select public.'+fn+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as result',args)).rows[0].result;
 const row=async(table,id)=>(await d.query('select * from public.'+table+' where id=$1',[id])).rows[0];

 await as('authenticated',root,()=>call('create_programme_draft',['special-breaking-barriers-2027','Breaking Barriers',1500,'2026-12-30',null]));
 const cohort=(await d.query("insert into public.classes(programme_slug,title,cohort_code,preferred_window,created_by) values('special-breaking-barriers-2027','Class A','A','Evening',$1) returning id",[root])).rows[0].id;
 const cohortB=(await d.query("insert into public.classes(programme_slug,title,cohort_code,preferred_window,created_by) values('special-breaking-barriers-2027','Class B','B','Morning',$1) returning id",[root])).rows[0].id;
 const start=(await d.query("select (now()+interval '7 days')::text s,(now()+interval '7 days 1 hour')::text e,(now()+interval '8 days')::text s2,(now()+interval '8 days 1 hour')::text e2")).rows[0];
 const edit=(id=cohort,rev=0,teacher=null,cap=null)=>call('edit_class',[id,rev,'New title','Evening',teacher,cap,'QA reason']);
 const schedule=async(id,title,s=start.s,e=start.e)=>(await d.query('insert into public.sessions(class_id,title,starts_at,ends_at) values($1,$2,$3,$4) returning id',[id,title,s,e])).rows[0].id;
 let lesson;
 await as('authenticated',root,async()=>{
  assert.equal(await edit(),true);assert.equal((await row('classes',cohort)).title,'New title');
  assert.equal(await edit(),false);
  assert.equal(await edit(cohort,1,tutor,1),true);
  assert.equal((await row('classes',cohort)).revision,2);
  await assert.rejects(edit(cohort,2,student,1));
  lesson=await schedule(cohort,'Initial session');
  await assert.rejects(schedule(cohort,'Overlap',start.s,start.e));
  assert.equal(await call('edit_session',[lesson,0,'Rescheduled',start.s2,start.e2,false,'Reschedule']),true);
  assert.equal(await call('edit_session',[lesson,0,'Stale',start.s,start.e,false,'Stale']),false);
  assert.equal((await row('sessions',lesson)).title,'Rescheduled');
  assert.equal(await call('edit_session',[lesson,1,null,null,null,true,'Cancelled']),true);
  assert.ok((await row('sessions',lesson)).cancelled_at);
  await assert.rejects(call('edit_session',[lesson,2,'No restore',start.s,start.e,false,'Restore']));
  await schedule(cohort,'Replacement',start.s2,start.e2);
  await assert.rejects(d.query("update public.classes set title='Bypass'"));
  await assert.rejects(d.query('delete from public.sessions'));
  assert.equal((await d.query('select * from public.class_schedule_audit')).rows.length,4);
  await assert.rejects(d.query("delete from public.class_schedule_audit"));
 });
 for(const actor of [admin,tutor,student,other,guardian]){
  await as('authenticated',actor,async()=>{
    await assert.rejects(edit(cohort,2,tutor,1));
    await assert.rejects(call('edit_session',[lesson,2,null,null,null,true,'Forbidden']));
    assert.equal((await d.query('select * from public.class_schedule_audit')).rows.length,0);
  });
 }
 await as('anon','',()=>assert.rejects(edit()));
 for(const learner of [student,other]){
  await as('authenticated',root,()=>d.query("insert into public.learning_invitations(email,invited_role) values($1,'STUDENT')",[learner+'@example.test']));
  await as('authenticated',learner,()=>call('claim_learning_invitation',['STUDENT']));
 }
 await as('authenticated',root,async()=>{
  assert.equal(await call('assign_breaking_barriers_placement',[student,cohort,0]),true);
  await assert.rejects(call('assign_breaking_barriers_placement',[other,cohort,0]));
  assert.equal(await call('assign_breaking_barriers_placement',[other,cohortB,0]),true);
  assert.equal(await call('assign_breaking_barriers_placement',[student,cohortB,1]),true);
  assert.equal(await call('assign_breaking_barriers_placement',[student,cohort,1]),false);
  await assert.rejects(call('assign_cohort_tutor',[cohortB,tutor,1]));
  assert.equal(await call('assign_cohort_tutor',[cohortB,tutor,2]),true);
  await assert.rejects(edit(cohortB,1,tutor,1));
 });
 assert.equal((await d.query('select count(*)::int n from public.enrolments')).rows[0].n,0);
 // Public storefront: explicitly published sessions only, no private metadata.
 const publicQuery=()=>d.query("select * from public.public_class_schedule(now(),now()+interval '42 days')");
 const publicLesson=await as('authenticated',root,()=>schedule(cohortB,'PRIVATE COHORT TITLE',start.s,start.e));
 assert.equal(await as('anon','',async()=>(await publicQuery()).rows.length),0);
 await as('anon','',()=>assert.rejects(d.query('select * from public.sessions')));
 await as('anon','',()=>assert.rejects(d.query('select * from public.session_publications')));
 for(const actor of [admin,tutor,student,guardian]) await as('authenticated',actor,()=>assert.rejects(call('publish_class_session',[publicLesson,'Public attempt',true])));
 await as('authenticated',root,()=>call('publish_class_session',[publicLesson,'Networking fundamentals',true]));
 const visible=await as('anon','',async()=>(await publicQuery()).rows);
 assert.equal(visible.length,1);assert.equal(visible[0].title,'Networking fundamentals');assert.equal(visible[0].seats_remaining,0);
 assert.deepEqual(Object.keys(visible[0]).sort(),['ends_at','id','programme','seats_remaining','starts_at','title']);
 assert.equal(await as('anon','',async()=>(await d.query("select * from public.public_class_schedule(now(),now()+interval '43 days')")).rows.length),0);
 await as('authenticated',root,()=>call('edit_session',[publicLesson,0,'Private updated title',start.s2,start.e2,false,'Move session']));
 const moved=await as('anon','',async()=>(await publicQuery()).rows[0]);
 assert.equal(+new Date(moved.starts_at),+new Date(start.s2));assert.equal(moved.title,'Networking fundamentals');
 await as('authenticated',root,()=>call('publish_class_session',[publicLesson,'Networking fundamentals',false]));
 assert.equal(await as('anon','',async()=>(await publicQuery()).rows.length),0);
 await as('authenticated',root,()=>call('publish_class_session',[publicLesson,'Networking fundamentals',true]));
 await as('authenticated',root,()=>call('edit_session',[publicLesson,1,null,null,null,true,'Cancelled']));
 assert.equal(await as('anon','',async()=>(await publicQuery()).rows.length),0);
 assert.equal((await d.query('select count(*)::int n from hh_storefront_private.publication_audit')).rows[0].n,3);
 // Cancelled session attendance blocked even at direct SQL writer boundary.
 await assert.rejects(d.query("insert into public.attendance(session_id,class_id,student_id,status,revision,marked_by) values($1,$2,$3,'PRESENT',1,$4)",[lesson,cohort,student,root]),/Cancelled session/);
 }finally{await d.close();}
});
