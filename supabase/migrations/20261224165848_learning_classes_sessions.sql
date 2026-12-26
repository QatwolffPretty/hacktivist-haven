-- Batch 8A: private learning schedule foundation. QA only.
begin;

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  programme_slug text not null references public.programmes(slug) on delete restrict,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  instructor_id uuid not null references public.profiles(id) on delete restrict,
  capacity integer not null check (capacity between 1 and 500),
  created_by uuid not null default auth.uid() references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index classes_instructor_idx on public.classes(instructor_id);
create index classes_programme_idx on public.classes(programme_slug);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_by uuid not null default auth.uid() references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  check (isfinite(starts_at) and isfinite(ends_at) and ends_at > starts_at),
  unique(class_id, starts_at)
);
create index sessions_start_idx on public.sessions(starts_at);

-- Only a verified, active instructor assigned to a class may see it.
-- SECURITY DEFINER isolates the protected Auth and role lookup from caller RLS.
create function hh_private.is_active_instructor()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    join auth.users u on p.id = u.id
    join public.user_roles r on r.user_id = p.id
    where p.id = (select auth.uid()) and r.role = 'INSTRUCTOR'
      and p.account_status = 'ACTIVE' and u.email_confirmed_at is not null
      and not coalesce(u.is_anonymous, false)
  )
$$;
revoke all on function hh_private.is_active_instructor() from public, anon, authenticated;
grant execute on function hh_private.is_active_instructor() to authenticated;

-- Trigger enforces target eligibility independently of the UI. No callable public RPC.
create function hh_private.check_class_instructor()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.profiles p
    join auth.users u on u.id = p.id
    join public.user_roles r on r.user_id = p.id
    where p.id = new.instructor_id and r.role = 'INSTRUCTOR'
      and p.account_status = 'ACTIVE' and u.email_confirmed_at is not null
      and not coalesce(u.is_anonymous, false)
  ) then
    raise exception 'Active verified instructor required' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function hh_private.check_class_instructor() from public, anon, authenticated;
create trigger hh_check_class_instructor before insert or update of instructor_id
on public.classes for each row execute function hh_private.check_class_instructor();

alter table public.classes enable row level security;
alter table public.sessions enable row level security;
revoke all on public.classes, public.sessions from public, anon, authenticated;
grant select on public.classes, public.sessions to authenticated;
grant insert(programme_slug,title,instructor_id,capacity) on public.classes to authenticated;
grant insert(class_id,title,starts_at,ends_at) on public.sessions to authenticated;

create policy classes_admin_read on public.classes for select to authenticated
  using ((select hh_private.is_active_administrator()));
create policy classes_instructor_read on public.classes for select to authenticated
  using (instructor_id = (select auth.uid()) and (select hh_private.is_active_instructor()));
create policy classes_admin_create on public.classes for insert to authenticated
  with check ((select hh_private.is_active_administrator()) and created_by = (select auth.uid()));

create policy sessions_admin_read on public.sessions for select to authenticated
  using ((select hh_private.is_active_administrator()));
create policy sessions_instructor_read on public.sessions for select to authenticated
  using ((select hh_private.is_active_instructor()) and exists (
    select 1 from public.classes c where c.id = class_id and c.instructor_id = (select auth.uid())
  ));
create policy sessions_admin_create on public.sessions for insert to authenticated
  with check ((select hh_private.is_active_administrator()) and created_by = (select auth.uid()));

-- No public schedule, learner access, edits, cancellations, entitlement fulfilment
-- or enrolments are authorized by this slice. Later migrations implement those workflows.
commit;
