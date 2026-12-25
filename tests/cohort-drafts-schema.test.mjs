import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {test} from 'node:test';
import assert from 'node:assert/strict';
test('draft cohorts are private, have no fictitious tutor/capacity, and only Super Admin assigns verified tutor once',async()=>{
 const d=new PGlite();await d.waitReady;
 try {
 await d.exec(`create role anon nologin;create role authenticated nologin;create schema auth;
 create table auth.users(id uuid primary key,is_anonymous boolean default false,email_confirmed_at timestamptz,email text);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;`);
 for(const file of ['20261217134912_identity_and_catalogue.sql','20261218033100_admin_catalogue_management.sql','20261224165848_learning_classes_sessions.sql','20261224175150_approved_onboarding_and_enrolments.sql','20261225030222_attendance_and_learning_progress.sql','20261225061733_programme_drafts.sql','20261225065044_breaking_barriers_cohort_drafts.sql']) await d.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
 const root='20000000-0000-4000-8000-000000000001',admin='20000000-0000-4000-8000-000000000002',student='20000000-0000-4000-8000-000000000003',tutor='20000000-0000-4000-8000-000000000004',other='20000000-0000-4000-8000-000000000005',unverified='20000000-0000-4000-8000-000000000006';
 for(const [id,role] of [[root,'SUPER_ADMIN'],[admin,'ADMIN'],[student,'STUDENT'],[tutor,'INSTRUCTOR'],[other,'INSTRUCTOR'],[unverified,'INSTRUCTOR']]){
   await d.query("insert into auth.users(id,email_confirmed_at,email) values($1,case when $3::boolean then now() else null end,$2)",[id,id+'@example.test',id!==unverified]);
   await d.query('delete from public.user_roles where user_id=$1',[id]);await d.query('insert into public.user_roles(user_id,role) values($1,$2)',[id,role]);
 }
 const as=async(role,id,fn)=>{await d.exec('set role '+role);await d.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);try{return await fn();}finally{await d.exec('reset role');}};
 await as('authenticated',root,()=>d.query("select public.create_programme_draft('special-breaking-barriers-2027','Breaking Barriers: Women in Cybersecurity 2027',1500,'2026-12-30',null)"));
 const insert=(creator,code='A')=>d.query("insert into public.classes(programme_slug,title,cohort_code,preferred_window,created_by) values('special-breaking-barriers-2027','Class A',$1,'Weekday evening',$2) returning id",[code,creator]);
 await assert.rejects(insert(admin));
 const id=(await insert(root)).rows[0].id;
 await assert.rejects(insert(root));
 const read=()=>d.query('select id,instructor_id,capacity,manual_enrolment_allowed from public.classes where id=$1',[id]);
 await as('authenticated',root,async()=>{assert.deepEqual((await read()).rows,[{id,instructor_id:null,capacity:null,manual_enrolment_allowed:false}]);await assert.rejects(d.query("insert into public.classes(programme_slug,title) values('adult','fake')"));});
 for(const actor of [student,tutor,other])await as('authenticated',actor,async()=>assert.equal((await read()).rows.length,0));
 const assign=(to=tutor,cap=25)=>d.query('select public.assign_cohort_tutor($1,$2,$3) as ok',[id,to,cap]);
 for(const actor of [admin,student,tutor])await as('authenticated',actor,()=>assert.rejects(assign()));
 await as('anon','',()=>assert.rejects(assign()));
 await as('authenticated',root,async()=>{
   await assert.rejects(assign(student));await assert.rejects(assign(unverified));await assert.rejects(assign(tutor,0));
   assert.equal((await assign()).rows[0].ok,true);
   assert.equal((await assign(other)).rows[0].ok,false);
   await assert.rejects(d.query('update public.classes set instructor_id=$1 where id=$2',[other,id]));
 });
 const audit=(await d.query('select instructor_id,capacity,assigned_by,assigned_at is not null as audited from public.classes where id=$1',[id])).rows[0];
 assert.deepEqual(audit,{instructor_id:tutor,capacity:25,assigned_by:root,audited:true});
 await as('authenticated',tutor,async()=>assert.equal((await read()).rows.length,1));
 await as('authenticated',other,async()=>assert.equal((await read()).rows.length,0));
 }finally{await d.close();}
});
