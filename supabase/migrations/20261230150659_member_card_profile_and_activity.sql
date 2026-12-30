create table public.member_card_profiles (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 username text unique check (username is null or username ~ '^[a-z0-9_]{3,24}$'),
 bio text not null default '' check (char_length(bio)<=300)
);
alter table public.member_card_profiles enable row level security;
revoke all on public.member_card_profiles from public,anon,authenticated;
grant select,insert,update on public.member_card_profiles to authenticated;
create function hh_private.member_card_active() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles p join auth.users u on u.id=p.id where p.id=(select auth.uid()) and p.account_status='ACTIVE' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false))
$$;
revoke all on function hh_private.member_card_active() from public,anon,authenticated;
grant execute on function hh_private.member_card_active() to authenticated;
create policy member_card_read on public.member_card_profiles for select to authenticated using (user_id=(select auth.uid()) and (select hh_private.member_card_active()));
create policy member_card_insert on public.member_card_profiles for insert to authenticated with check (user_id=(select auth.uid()) and (select hh_private.member_card_active()));
create policy member_card_update on public.member_card_profiles for update to authenticated using (user_id=(select auth.uid()) and (select hh_private.member_card_active())) with check (user_id=(select auth.uid()) and (select hh_private.member_card_active()));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('hh-member-avatars','hh-member-avatars',false,2097152,array['image/jpeg','image/png']);
create policy member_avatar_read on storage.objects for select to authenticated using (bucket_id='hh-member-avatars' and name=(select auth.uid())::text||'/avatar' and (select hh_private.member_card_active()));
create policy member_avatar_insert on storage.objects for insert to authenticated with check (bucket_id='hh-member-avatars' and name=(select auth.uid())::text||'/avatar' and (select hh_private.member_card_active()));
create policy member_avatar_update on storage.objects for update to authenticated using (bucket_id='hh-member-avatars' and name=(select auth.uid())::text||'/avatar' and (select hh_private.member_card_active())) with check (bucket_id='hh-member-avatars' and name=(select auth.uid())::text||'/avatar' and (select hh_private.member_card_active()));
create policy member_avatar_delete on storage.objects for delete to authenticated using (bucket_id='hh-member-avatars' and name=(select auth.uid())::text||'/avatar' and (select hh_private.member_card_active()));
create function hh_private.member_activity_summary() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not hh_private.is_approved_student() then return null; end if;
 with eligible as (select a.student_id from public.learner_admissions a join public.profiles p on p.id=a.student_id join auth.users u on u.id=p.id join public.user_roles r on r.user_id=p.id and r.role='STUDENT' where p.account_status='ACTIVE' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)),
 att as (select student_id,count(distinct session_id)::bigint n from public.attendance where status in ('PRESENT','LATE') group by student_id),
 labs as (select a.student_id,count(distinct a.lab_id)::bigint n from public.lab_attempts a join public.lab_results r on r.attempt_id=a.id where r.outcome='COMPLETED' group by a.student_id),
 assessments as (select s.student_id,count(distinct s.assessment_id)::bigint n from public.assessment_submissions s join public.assessment_results r on r.submission_id=s.id where r.passed group by s.student_id),
 certs as (select student_id,count(distinct class_id)::bigint n from public.certificates where revoked_at is null group by student_id),
 ctf as (select solved_by student_id,count(*)::bigint n,coalesce(sum(points_awarded),0)::bigint points from hh_private.ctf_solves group by solved_by),
 counts as (select e.student_id,coalesce(a.n,0) attendance,coalesce(l.n,0) labs,coalesce(s.n,0) assessments,coalesce(c.n,0) certificates,coalesce(t.n,0) ctf_solves,coalesce(t.points,0) ctf_points from eligible e left join att a using(student_id) left join labs l using(student_id) left join assessments s using(student_id) left join certs c using(student_id) left join ctf t using(student_id)),
 totals as (select *,attendance*10+labs*25+assessments*50+certificates*100+ctf_solves*25 xp from counts),
 ranks as (select *,rank() over(order by xp desc) position from totals where xp>0)
 select jsonb_build_object('attendance',t.attendance,'labs',t.labs,'assessments',t.assessments,'certificates',t.certificates,'ctf_solves',t.ctf_solves,'ctf_points',t.ctf_points,'xp',t.xp,'level',1+t.xp/100,'position',r.position,'ranked_count',(select count(*) from ranks),'leaderboard',coalesce((select jsonb_agg(jsonb_build_object('position',x.position,'xp',x.xp) order by x.position) from (select position,xp from ranks group by position,xp order by position limit 10) x),'[]'::jsonb),'certificate_list',coalesce((select jsonb_agg(jsonb_build_object('title',c.title,'issued_at',c.issued_at) order by c.issued_at desc) from (select title,issued_at from public.certificates where student_id=auth.uid() and revoked_at is null order by issued_at desc limit 20) c),'[]'::jsonb)) into result from totals t left join ranks r using(student_id) where t.student_id=auth.uid();
 return result;
end $$;
revoke all on function hh_private.member_activity_summary() from public,anon,authenticated;
grant execute on function hh_private.member_activity_summary() to authenticated;
create function public.member_activity_summary() returns jsonb language sql stable security invoker set search_path='' as $$ select hh_private.member_activity_summary() $$;
revoke all on function public.member_activity_summary() from public,anon,authenticated;
grant execute on function public.member_activity_summary() to authenticated;
