import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {test} from 'node:test';
import assert from 'node:assert/strict';
test('draft cohorts, tutor and student placements enforce private RLS, audit and no paid enrolment',async()=>{
 const d=new PGlite();await d.waitReady;
 try {
 await d.exec(`create role anon nologin;create role authenticated nologin;create schema auth;
 create table auth.users(id uuid primary key,is_anonymous boolean default false,email_confirmed_at timestamptz,email text);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;`);
 for(const file of ['20261217134912_identity_and_catalogue.sql','20261218033100_admin_catalogue_management.sql','20261224165848_learning_classes_sessions.sql','20261224175150_approved_onboarding_and_enrolments.sql','20261225030222_attendance_and_learning_progress.sql','20261225061733_programme_drafts.sql','20261225065044_breaking_barriers_cohort_drafts.sql','20261225075800_breaking_barriers_placements.sql']) await d.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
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
 // Batch 9: private group planning before payment and before staffing.
 await as('authenticated',root,()=>d.query("insert into public.learning_invitations(email,invited_role) values($1,'STUDENT')",[student+'@example.test']));
 await as('authenticated',student,()=>d.query("select public.claim_learning_invitation('STUDENT')"));
 const second=(await insert(root,'B')).rows[0].id;
 const place=(target=id,revision=0,learner=student)=>d.query('select public.assign_breaking_barriers_placement($1,$2,$3) ok',[learner,target,revision]);
 for(const actor of [admin,student,tutor,other]) await as('authenticated',actor,()=>assert.rejects(place()));
 await as('anon','',()=>assert.rejects(place()));
 await as('authenticated',root,async()=>{
   await assert.rejects(place(id,0,unverified)); await assert.rejects(place(root));
   assert.equal((await place()).rows[0].ok,true);
   assert.equal((await place()).rows[0].ok,false);
   assert.equal((await place(id,1)).rows[0].ok,true);
   assert.equal((await place(second,1)).rows[0].ok,true);
   assert.equal((await place(id,1)).rows[0].ok,false);
   await assert.rejects(d.query('update public.breaking_barriers_placements set class_id=$1 where student_id=$2',[id,student]));
   await assert.rejects(d.query('delete from public.breaking_barriers_placement_events'));
   const history=(await d.query('select revision,old_class_id,new_class_id,actor_id from public.breaking_barriers_placement_events order by revision')).rows;
   assert.deepEqual(history,[{revision:1,old_class_id:null,new_class_id:id,actor_id:root},{revision:2,old_class_id:id,new_class_id:second,actor_id:root}]);
   assert.equal((await d.query('select * from public.enrolments where student_id=$1',[student])).rows.length,0);
   await assert.rejects(d.query('insert into public.enrolments(student_id,class_id) values($1,$2)',[student,second]));
 });
 await as('authenticated',admin,async()=>{assert.equal((await d.query('select * from public.breaking_barriers_placements')).rows.length,1);assert.equal((await d.query('select * from public.breaking_barriers_placement_events')).rows.length,0);});
 await as('authenticated',student,async()=>{
   assert.equal((await d.query('select * from public.breaking_barriers_placements')).rows.length,0);
   assert.deepEqual((await d.query('select * from public.my_breaking_barriers_placement()')).rows,[{cohort_code:'B',class_title:'Class A',preferred_window:'Weekday evening'}]);
   assert.equal((await d.query('select id from public.classes where id=$1',[second])).rows.length,0);
 });
 await as('authenticated',tutor,async()=>{assert.equal((await d.query('select * from public.breaking_barriers_placements')).rows.length,0);assert.equal((await d.query('select * from public.my_breaking_barriers_placement()')).rows.length,0);});
 await as('anon','',()=>assert.rejects(d.query('select * from public.my_breaking_barriers_placement()')));

 }finally{await d.close();}
});
