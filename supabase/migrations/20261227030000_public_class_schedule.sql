-- Public schedule is opt-in, never a public grant on private classes/sessions.
begin;
create schema hh_storefront_private;
revoke all on schema hh_storefront_private from public,anon,authenticated;
grant usage on schema hh_storefront_private to anon,authenticated;
create table public.session_publications (
 session_id uuid primary key references public.sessions(id) on delete restrict,
 public_title text not null check(char_length(btrim(public_title)) between 1 and 120),
 published boolean not null default false,
 updated_by uuid not null references public.profiles(id),
 updated_at timestamptz not null default now()
);
alter table public.session_publications enable row level security;
revoke all on public.session_publications from public,anon,authenticated;
grant select on public.session_publications to authenticated;
create policy publication_admin_read on public.session_publications for select to authenticated using ((select hh_private.is_active_super_admin()));
create table hh_storefront_private.publication_audit (
 id uuid primary key default gen_random_uuid(), session_id uuid not null references public.sessions(id),
 actor_id uuid not null references public.profiles(id), changed_at timestamptz not null default now(),
 old_state jsonb, new_state jsonb not null
);
alter table hh_storefront_private.publication_audit enable row level security;
revoke all on hh_storefront_private.publication_audit from public,anon,authenticated;
-- A deliberately narrow published projection: no private titles, internal class IDs,
-- cohort codes, meeting URLs, tutor identities, student rows or private notes.
create function hh_storefront_private.schedule(p_start timestamptz,p_end timestamptz)
returns table(id uuid,title text,programme text,starts_at timestamptz,ends_at timestamptz,seats_remaining integer)
language sql stable security definer set search_path='' as $$
 select s.id, sp.public_title, p.name, s.starts_at,s.ends_at,
 case when c.programme_slug='adult' and c.manual_enrolment_allowed then
  greatest(0,c.capacity-(select count(*)::int from public.enrolments e where e.class_id=c.id))
 when c.programme_slug='special-breaking-barriers-2027' then
  greatest(0,c.capacity-(select count(*)::int from public.breaking_barriers_placements b where b.class_id=c.id))
 else null end
 from public.session_publications sp join public.sessions s on s.id=sp.session_id
 join public.classes c on c.id=s.class_id join public.programmes p on p.slug=c.programme_slug
 join public.profiles t on t.id=c.instructor_id join auth.users u on u.id=t.id
 where p_start is not null and p_end is not null and isfinite(p_start) and isfinite(p_end)
 and p_end>p_start and p_end-p_start<=interval '42 days'
 and p_end>now() and p_start<now()+interval '1 year'
 and sp.published and s.cancelled_at is null and s.ends_at>now()
 and s.starts_at<p_end and s.ends_at>p_start and c.capacity is not null
 and t.account_status='ACTIVE' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
 and exists(select 1 from public.user_roles r where r.user_id=t.id and r.role='INSTRUCTOR')
 and (p.active or c.programme_slug='special-breaking-barriers-2027')
 order by s.starts_at,s.id limit 251
$$;
revoke all on function hh_storefront_private.schedule(timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function hh_storefront_private.schedule(timestamptz,timestamptz) to anon,authenticated;
create function public.public_class_schedule(p_start timestamptz,p_end timestamptz)
returns table(id uuid,title text,programme text,starts_at timestamptz,ends_at timestamptz,seats_remaining integer)
language sql stable security invoker set search_path='' as $$
 select * from hh_storefront_private.schedule(p_start,p_end)
$$;
revoke all on function public.public_class_schedule(timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.public_class_schedule(timestamptz,timestamptz) to anon,authenticated;
create function hh_storefront_private.publish(p_session uuid,p_title text,p_publish boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare s public.sessions%rowtype; c public.classes%rowtype; before_row public.session_publications%rowtype; after_row public.session_publications%rowtype;
begin
 if auth.uid() is null or not hh_private.is_active_super_admin() then raise exception 'Denied' using errcode='42501'; end if;
 if p_title is null or char_length(btrim(p_title)) not between 1 and 120 or p_publish is null then raise exception 'Invalid publication'; end if;
 select * into s from public.sessions where id=p_session for update;
 if not found then raise exception 'Session unavailable'; end if;
 select * into c from public.classes where id=s.class_id;
 if p_publish and (s.cancelled_at is not null or s.starts_at<=now() or c.instructor_id is null or c.capacity is null or not exists(
 select 1 from public.profiles t join auth.users u on u.id=t.id join public.user_roles r on r.user_id=t.id
 where t.id=c.instructor_id and t.account_status='ACTIVE' and r.role='INSTRUCTOR' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
 ) or not exists(select 1 from public.programmes p where p.slug=c.programme_slug and (p.active or p.slug='special-breaking-barriers-2027'))) then raise exception 'Only confirmed future sessions may be published'; end if;
 select * into before_row from public.session_publications where session_id=p_session;
 insert into public.session_publications(session_id,public_title,published,updated_by)
 values(p_session,btrim(p_title),p_publish,auth.uid()) on conflict(session_id) do update
 set public_title=excluded.public_title,published=excluded.published,updated_by=excluded.updated_by,updated_at=now()
 returning * into after_row;
 insert into hh_storefront_private.publication_audit(session_id,actor_id,old_state,new_state)
 values(p_session,auth.uid(),case when before_row.session_id is null then null else to_jsonb(before_row) end,to_jsonb(after_row));
 return true;
end $$;
revoke all on function hh_storefront_private.publish(uuid,text,boolean) from public,anon,authenticated;
grant execute on function hh_storefront_private.publish(uuid,text,boolean) to authenticated;
create function public.publish_class_session(p_session uuid,p_title text,p_publish boolean)
returns boolean language sql security invoker set search_path='' as $$
 select hh_storefront_private.publish(p_session,p_title,p_publish)
$$;
revoke all on function public.publish_class_session(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.publish_class_session(uuid,text,boolean) to authenticated;
commit;
