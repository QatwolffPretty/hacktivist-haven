begin;

create function hh_private.is_active_administrator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join auth.users u on u.id = p.id
    join public.user_roles r on r.user_id = p.id
    where p.id = (select auth.uid())
      and p.account_status = 'ACTIVE'
      and u.email_confirmed_at is not null
      and not coalesce(u.is_anonymous, false)
      and r.role in ('ADMIN', 'SUPER_ADMIN')
  );
$$;

revoke all
on function hh_private.is_active_administrator()
from public, anon, authenticated;

grant usage on schema hh_private
to authenticated;

grant execute
on function hh_private.is_active_administrator()
to authenticated;

create policy administrators_read_profiles
on public.profiles
for select to authenticated
using ((select hh_private.is_active_administrator()));

create policy administrators_read_roles
on public.user_roles
for select to authenticated
using ((select hh_private.is_active_administrator()));

create policy administrators_read_programmes
on public.programmes
for select to authenticated
using ((select hh_private.is_active_administrator()));

create policy administrators_read_plans
on public.membership_plans
for select to authenticated
using ((select hh_private.is_active_administrator()));

grant update(price_sen)
on public.membership_plans
to authenticated;

create policy administrators_update_plan_price
on public.membership_plans
for update to authenticated
using ((select hh_private.is_active_administrator()))
with check ((select hh_private.is_active_administrator()));

create table public.catalogue_price_audit (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null,
  plan_id uuid not null,
  old_price_sen integer not null
    check (old_price_sen >= 0),
  new_price_sen integer not null
    check (
      new_price_sen >= 0
      and new_price_sen <> old_price_sen
    ),
  changed_at timestamptz not null default now()
);

create index catalogue_price_audit_recent
on public.catalogue_price_audit(changed_at desc, id desc);

alter table public.catalogue_price_audit
enable row level security;

revoke all
on public.catalogue_price_audit
from public, anon, authenticated;

grant select
on public.catalogue_price_audit
to authenticated;

create policy administrators_read_price_audit
on public.catalogue_price_audit
for select to authenticated
using ((select hh_private.is_active_administrator()));

create function hh_private.audit_price_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not hh_private.is_active_administrator() then
    raise exception
      'Authorised administrator required for a price change'
      using errcode = '42501';
  end if;

  if old.price_sen is distinct from new.price_sen then
    new.updated_at := now();

    insert into public.catalogue_price_audit (
      actor_id,
      plan_id,
      old_price_sen,
      new_price_sen
    )
    values (
      auth.uid(),
      old.id,
      old.price_sen,
      new.price_sen
    );
  end if;

  return new;
end;
$$;

revoke all
on function hh_private.audit_price_change()
from public, anon, authenticated;

create trigger hh_audit_price_change
before update of price_sen
on public.membership_plans
for each row
execute function hh_private.audit_price_change();

commit;
