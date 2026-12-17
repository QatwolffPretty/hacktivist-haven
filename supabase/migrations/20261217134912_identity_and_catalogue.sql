-- Target: new isolated HH development database only.
-- Never apply until the existing remote schema/history are inspected.
-- No production data is read, copied, overwritten or deleted.
begin;

create schema hh_private;
revoke all on schema hh_private from public, anon, authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (char_length(display_name) <= 100),
  account_status text not null default 'ACTIVE'
    check (account_status in ('ACTIVE', 'SUSPENDED', 'DISABLED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('SUPER_ADMIN','ADMIN','INSTRUCTOR','STUDENT','GUARDIAN')),
  assigned_at timestamptz not null default now(),
  primary key (user_id, role)
);
create index user_roles_role_idx on public.user_roles(role);

-- The Auth hook is a trusted database trigger, not an exposed RPC.
-- Ignore user-supplied role metadata. Anonymous accounts must not obtain profiles/roles.
create function hh_private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.is_anonymous, false) then
    return new;
  end if;
  insert into public.profiles(id) values(new.id);
  insert into public.user_roles(user_id, role) values(new.id, 'STUDENT');
  return new;
end;
$$;
revoke all on function hh_private.handle_new_user() from public, anon, authenticated;
create trigger hh_on_auth_user_created after insert on auth.users
  for each row execute function hh_private.handle_new_user();

create function hh_private.touch_profile()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function hh_private.touch_profile() from public, anon, authenticated;
create trigger hh_touch_profile before update on public.profiles
  for each row execute function hh_private.touch_profile();

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
revoke all on public.profiles, public.user_roles from public, anon, authenticated;
grant select on public.profiles, public.user_roles to authenticated;
grant update(display_name) on public.profiles to authenticated;

create policy profile_read_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profile_update_own_active on public.profiles for update to authenticated
  using (id = (select auth.uid()) and account_status = 'ACTIVE')
  with check (id = (select auth.uid()) and account_status = 'ACTIVE');
create policy roles_read_own_active on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) and exists (
    select 1 from public.profiles p where p.id = user_id and p.account_status = 'ACTIVE'
  ));

create table public.programmes (
  slug text primary key check (slug in ('adult','student','kids')),
  name text not null check (char_length(name) between 1 and 100),
  active boolean not null default false
);
create table public.membership_plans (
  id uuid primary key default gen_random_uuid(),
  programme_slug text not null references public.programmes(slug) on delete restrict,
  kind text not null check (kind in ('MONTHLY','TRIAL')),
  price_sen integer not null check (price_sen >= 0),
  active boolean not null default false,
  updated_at timestamptz not null default now(),
  unique(programme_slug, kind)
);
alter table public.programmes enable row level security;
alter table public.membership_plans enable row level security;
revoke all on public.programmes, public.membership_plans from public, anon, authenticated;
grant select on public.programmes, public.membership_plans to anon, authenticated;
create policy read_active_programmes on public.programmes for select to anon, authenticated
  using (active);
create policy read_active_plans on public.membership_plans for select to anon, authenticated
  using (active and exists (
    select 1 from public.programmes p where p.slug = programme_slug and p.active
  ));

-- Initial approved catalogue values; not student records or payment fixtures.
-- Keep inactive until an authorised operator explicitly publishes the catalogue.
insert into public.programmes(slug,name) values
  ('adult','Adult'),('student','IT Student'),('kids','Kids');
insert into public.membership_plans(programme_slug,kind,price_sen) values
  ('adult','MONTHLY',19900),('adult','TRIAL',5000),
  ('student','MONTHLY',12900),('student','TRIAL',2900),
  ('kids','MONTHLY',9900),('kids','TRIAL',2000);
commit;
