import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {test} from 'node:test';
import assert from 'node:assert/strict';
test('Leadership publication isolates drafts and original certificates',async()=>{
 const d=new PGlite();await d.waitReady;
 try{
 await d.exec(`create role anon nologin;create role authenticated nologin;create schema hh_private;
 create function hh_private.is_active_super_admin() returns boolean language sql stable as $$select current_setting('request.jwt.claim.sub',true)='root'$$;
 grant usage on schema hh_private to authenticated;
 revoke all on function hh_private.is_active_super_admin() from public;grant execute on function hh_private.is_active_super_admin() to authenticated;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);
 alter table storage.objects enable row level security;grant usage on schema storage to anon,authenticated;grant select,insert on storage.objects to anon,authenticated;`);
 await d.exec(await readFile(new URL('../supabase/migrations/20270101070000_leadership_profile.sql',import.meta.url),'utf8'));
 const as=async(role,id,fn)=>{await d.exec('set role '+role);await d.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);try{return await fn()}finally{await d.exec('reset role')}};
 const publicRow=async()=> (await d.query('select content from public.leadership_public')).rows[0]?.content;
 await as('anon','',async()=>{assert.equal((await publicRow()).name,'Siti Nur Afiqah Nadzim');assert.equal((await publicRow()).credentials.length,7);await assert.rejects(d.query('select * from public.leadership_draft'));await assert.rejects(d.query('select public.publish_leadership()'))});
 await as('authenticated','student',async()=>{assert.equal((await d.query('select * from public.leadership_draft')).rows.length,0);await assert.rejects(d.query('select public.publish_leadership()'))});
 await d.exec("insert into storage.objects(bucket_id,name) values('hh-leadership-originals','abc.pdf'),('hh-leadership-approved','abc.pdf')");
 await as('authenticated','root',async()=>{const draft=(await d.query('select content from public.leadership_draft')).rows[0].content;draft.name='Draft only';draft.credentials[1].original='abc.pdf';draft.credentials[1].approved='abc.pdf';draft.credentials[1].credentialId='private-id';draft.credentials[1].privacyReviewed=true;await d.query('update public.leadership_draft set content=$1',[draft]);assert.notEqual((await publicRow()).name,'Draft only');await d.query('select public.publish_leadership()')});
 await as('anon','',async()=>{const p=await publicRow();assert.equal(p.name,'Draft only');assert.ok(!JSON.stringify(p).includes('private-id'));assert.ok(!JSON.stringify(p).includes('"original"'));assert.deepEqual((await d.query('select bucket_id from storage.objects')).rows,[{bucket_id:'hh-leadership-approved'}])});
 await as('authenticated','root',()=>d.query('select public.unpublish_leadership()'));
 await as('anon','',async()=>{assert.equal(await publicRow(),undefined);assert.equal((await d.query('select * from storage.objects')).rows.length,0)});
 }finally{await d.close()}
});
