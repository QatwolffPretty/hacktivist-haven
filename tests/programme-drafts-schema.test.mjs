import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {test} from 'node:test';
import assert from 'node:assert/strict';
test('programme drafts are transactional, Super Admin only and private',async()=>{
 const d=new PGlite();await d.waitReady;
 try {
 await d.exec(`create role anon nologin;create role authenticated nologin;create schema auth;
 create table auth.users(id uuid primary key,is_anonymous boolean default false,email_confirmed_at timestamptz,email text);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;`);
 for(const file of ['20261217134912_identity_and_catalogue.sql','20261218033100_admin_catalogue_management.sql','20261224165848_learning_classes_sessions.sql','20261224175150_approved_onboarding_and_enrolments.sql','20261225030222_attendance_and_learning_progress.sql','20261225061733_programme_drafts.sql']) await d.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
 const root='10000000-0000-4000-8000-000000000001',admin='10000000-0000-4000-8000-000000000002',student='10000000-0000-4000-8000-000000000003';
 for(const [id,role] of [[root,'SUPER_ADMIN'],[admin,'ADMIN'],[student,'STUDENT']]){
   await d.query("insert into auth.users(id,email_confirmed_at,email) values($1,now(),$2)",[id,id+'@example.test']);
   await d.query('delete from public.user_roles where user_id=$1',[id]);await d.query('insert into public.user_roles(user_id,role) values($1,$2)',[id,role]);
 }
 const as=async(role,id,fn)=>{await d.exec('set role '+role);await d.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);try{return await fn();}finally{await d.exec('reset role');}};
 const create=(slug='special-breaking-barriers-2027',price=1500)=>d.query("select public.create_programme_draft($1,'Breaking Barriers: Women in Cybersecurity 2027',$2,'2026-12-30',null)",[slug,price]);
 for(const [role,id] of [['anon',''],['authenticated',admin],['authenticated',student]])await as(role,id,()=>assert.rejects(create()));
 await as('authenticated',root,async()=>{
   await assert.rejects(create('adult'));
   await assert.rejects(create('special-invalid',0));
   await assert.rejects(d.query("select public.create_programme_draft('special-bad','Bad',1500,'2027-01-02','2027-01-01')"));
   assert.equal((await create()).rows[0].create_programme_draft,true);
   await assert.rejects(create());
   await assert.rejects(d.query("update public.programmes set active=true where slug='special-breaking-barriers-2027'"));
 });
 assert.deepEqual((await d.query("select price_sen,active from public.membership_plans where programme_slug='special-breaking-barriers-2027'")).rows,[{price_sen:1500,active:false}]);
 assert.equal((await d.query("select price_sen from public.membership_plans where programme_slug='adult' and kind='MONTHLY'")).rows[0].price_sen,19900);
 for(const [role,id] of [['anon',''],['authenticated',student]])await as(role,id,async()=>{
   assert.equal((await d.query("select slug from public.programmes where slug='special-breaking-barriers-2027'")).rows.length,0);
   assert.equal((await d.query("select price_sen from public.membership_plans where programme_slug='special-breaking-barriers-2027'")).rows.length,0);
 });
 }finally{await d.close();}
});
