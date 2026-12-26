import { readFile,readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { test } from 'node:test';
import assert from 'node:assert/strict';
test('Batch 8C learning tracking policies and atomic revisions',async t=>{
 const db=new PGlite();await db.waitReady;
 const ids=Array.from({length:8},(_,i)=>'51000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
 const [owner,admin,tutor,otherTutor,alice,bob,other,guardian]=ids;
 const q=async(sql,params=[]) => (await db.query(sql,params)).rows;
 const as=async(uid,fn,role='authenticated')=>{await db.exec('set role '+role);await q("select set_config('request.jwt.claim.sub',$1,false)",[uid]);try{return await fn();}finally{await db.exec('reset role');}};
 try{
 await db.exec("create role anon nologin;create role authenticated nologin;create schema auth;create table auth.users(id uuid primary key,email text,is_anonymous boolean default false,email_confirmed_at timestamptz);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;");
 // Supabase-managed Storage catalogues are represented by disposable PostgreSQL fixtures.
 await db.exec(`create schema storage;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,metadata jsonb,unique(bucket_id,name));
 alter table storage.objects enable row level security;`);
 for(const name of (await readdir(new URL('../supabase/migrations/',import.meta.url))).filter(n=>/^\d+_.*\.sql$/.test(n)).sort())await db.exec(await readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8'));
 for(const [i,id] of ids.entries()){
  await q("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())",[id,i+'@example.test']);
  await q('delete from public.user_roles where user_id=$1',[id]);
  await q('insert into public.user_roles(user_id,role) values($1,$2)',[id,['SUPER_ADMIN','ADMIN','INSTRUCTOR','INSTRUCTOR','STUDENT','STUDENT','STUDENT','GUARDIAN'][i]]);
 }
 for(const i of [4,5]){await as(owner,()=>q("insert into public.learning_invitations(email,invited_role) values($1,'STUDENT')",[i+'@example.test']));await as(ids[i],async()=>assert.equal((await q("select public.claim_learning_invitation('STUDENT') ok"))[0].ok,true));}
 const create=async(title,inst,student)=>as(admin,async()=>{
  const c=(await q("insert into public.classes(programme_slug,title,instructor_id,capacity,manual_enrolment_allowed) values('adult',$1,$2,5,true) returning id",[title,inst]))[0].id;
  await q('insert into public.enrolments(class_id,student_id) values($1,$2)',[c,student]);return c;
 });
 const a=await create('QA class A',tutor,alice), b=await create('QA class B',otherTutor,bob);
 await q("update public.enrolments set created_at=now()-interval '3 days'");
 const session=async(c,start,end)=>as(admin,async()=>(await q("insert into public.sessions(class_id,title,starts_at,ends_at) values($1,'QA lesson',now()+$2::interval,now()+$3::interval) returning id",[c,start,end]))[0].id);
 const s=await session(a,'-2 days','-1 day'),sb=await session(b,'-2 days','-1 day'),future=await session(a,'1 day','2 days'),early=await session(a,'-5 days','-4 days');
 const mark=async(st=alice,status='PRESENT',rev=0,reason='',ses=s)=>(await q('select public.record_attendance($1,$2,$3,$4,$5) result',[ses,st,status,rev,reason]))[0].result;
 const progress=async(st=alice,pct=20,feedback='First lesson',rev=0,c=a)=>(await q('select public.record_learning_progress($1,$2,$3,$4,$5) result',[c,st,pct,feedback,rev]))[0].result;
 await t.test('staff-only roster and write RPCs, anonymous grants revoked',async()=>{
  for(const user of [alice,bob,other,guardian,otherTutor])await as(user,async()=>{assert.equal(await mark(),'denied');assert.equal(await progress(),'denied');assert.deepEqual(await q('select * from public.learning_roster($1)',[a]),[]);});
  await as('',async()=>{await assert.rejects(q('select * from public.attendance'));await assert.rejects(q('select * from public.latest_learning_progress'));await assert.rejects(mark());},'anon');
  await as(tutor,async()=>{const r=await q('select * from public.learning_roster($1)',[a]);assert.deepEqual(r.map(i=>i.student_id),[alice]);assert.deepEqual(Object.keys(r[0]),['student_id','display_name','enrolled_at']);});
 });
 await t.test('future, pre-enrolment, unrelated student and invalid status rejected',async()=>as(tutor,async()=>{
  assert.equal(await mark(alice,'PRESENT',0,'',future),'denied');assert.equal(await mark(alice,'PRESENT',0,'',early),'denied');
  assert.equal(await mark(other),'denied');assert.equal(await mark(bob),'denied');assert.equal(await mark(alice,'X'),'invalid');assert.equal(await progress(alice,101),'invalid');
 }));
 await t.test('attendance initial mark, unchanged retry, stale revision, reason-required correction',async()=>as(tutor,async()=>{
  assert.equal(await mark(),'saved');assert.equal(await mark(alice,'PRESENT',1),'unchanged');assert.equal(await mark(),'stale');
  assert.equal(await mark(alice,'LATE',1),'reason-required');assert.equal(await mark(alice,'LATE',1,'Corrected arrival'),'saved');
  assert.deepEqual(await q('select status,revision from public.attendance'),[{status:'LATE',revision:2}]);
  assert.deepEqual(await q('select revision,old_status,new_status from public.attendance_audit order by revision'),[{revision:1,old_status:null,new_status:'PRESENT'},{revision:2,old_status:'PRESENT',new_status:'LATE'}]);
 }));
 await t.test('admin can mark class B; learner only sees own attendance; audit remains staff-only',async()=>{
  await as(admin,async()=>assert.equal(await mark(bob,'EXCUSED',0,'',sb),'saved'));
  await as(alice,async()=>{assert.deepEqual(await q('select student_id from public.attendance'),[{student_id:alice}]);assert.deepEqual(await q('select id from public.attendance_audit'),[]);});
  await as(otherTutor,async()=>assert.deepEqual(await q('select student_id from public.attendance'),[{student_id:bob}]));
  await as(guardian,async()=>assert.deepEqual(await q('select id from public.attendance'),[]));
 });
 await t.test('progress revisions, feedback validation and own-only latest view',async()=>{
  await as(tutor,async()=>{assert.equal(await progress(),'saved');assert.equal(await progress(alice,20,'First lesson',1),'unchanged');assert.equal(await progress(),'stale');assert.equal(await progress(alice,30,'x'.repeat(1001),1),'invalid');assert.equal(await progress(alice,40,'Practised safely',1),'saved');assert.equal((await q('select id from public.progress_records')).length,2);});
  await as(admin,async()=>assert.equal(await progress(bob,10,'Other feedback',0,b),'saved'));
  await as(alice,async()=>assert.deepEqual(await q('select student_id,revision,progress_percent,feedback from public.latest_learning_progress'),[{student_id:alice,revision:2,progress_percent:40,feedback:'Practised safely'}]));
  await as(otherTutor,async()=>assert.deepEqual(await q('select student_id from public.latest_learning_progress'),[{student_id:bob}]));
  await as(guardian,async()=>assert.deepEqual(await q('select id from public.latest_learning_progress'),[]));
 });
 await t.test('direct DML denied even to admin; suspended identity loses access',async()=>{
  for(const uid of [admin,tutor,alice])await as(uid,async()=>{for(const table of ['attendance','attendance_audit','progress_records']){await assert.rejects(q('insert into public.'+table+' default values'));await assert.rejects(q('update public.'+table+' set id=id'));await assert.rejects(q('delete from public.'+table));}});
  await q("update public.profiles set account_status='SUSPENDED' where id=$1",[alice]);
  await as(alice,async()=>{assert.deepEqual(await q('select id from public.attendance'),[]);assert.deepEqual(await q('select id from public.latest_learning_progress'),[]);});
  await as(tutor,async()=>{assert.equal(await mark(alice,'ABSENT',2,'Reason'),'denied');assert.equal(await progress(alice,60,'Feedback',2),'denied');});
 });
 }finally{await db.close();}
});
