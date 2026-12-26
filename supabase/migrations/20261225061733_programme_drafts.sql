-- QA-only candidate: private Super Admin-created adult programme drafts.
-- Reuse catalogue prices; no payment, publication or enrolment fulfilment.
begin;
alter table public.programmes drop constraint programmes_slug_check;
alter table public.programmes add constraint programmes_slug_check check (
  slug in ('adult','student','kids') or
  (char_length(slug)<=64 and slug ~ '^special-[a-z0-9]+(-[a-z0-9]+)*$')
);
alter table public.programmes add column audience text;
update public.programmes set audience=slug where slug in ('adult','student','kids');
alter table public.programmes alter column audience set not null;
alter table public.programmes add constraint programmes_audience_check check (audience in ('adult','student','kids'));
alter table public.programmes add column application_closes_on date;
alter table public.programmes add column planned_start_on date;
alter table public.programmes add column created_by uuid references public.profiles(id) on delete restrict;
alter table public.programmes add column created_at timestamptz;
alter table public.programmes add constraint programme_draft_dates_check check (
  planned_start_on is null or application_closes_on is null or planned_start_on>=application_closes_on
);
alter table public.programmes add constraint programme_special_check check (
  slug in ('adult','student','kids') or (audience='adult' and not active and created_by is not null and created_at is not null)
);
-- The existing public read policy excludes all inactive rows; this adds no direct write grant.
create function hh_private.create_programme_draft(p_slug text,p_name text,p_price_sen integer,p_closes date,p_start date)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if not hh_private.is_active_super_admin() then
    raise exception 'Super Admin required' using errcode='42501';
  end if;
  if p_slug is null or char_length(p_slug)>64 or p_slug !~ '^special-[a-z0-9]+(-[a-z0-9]+)*$'
    or p_name is null or char_length(btrim(p_name)) not between 1 and 100
    or p_price_sen is null or p_price_sen<1
    or (p_closes is not null and not isfinite(p_closes))
    or (p_start is not null and not isfinite(p_start))
    or (p_start is not null and p_closes is not null and p_start<p_closes)
  then raise exception 'Invalid programme draft' using errcode='22023'; end if;
  insert into public.programmes(slug,name,audience,active,application_closes_on,planned_start_on,created_by,created_at)
    values(p_slug,btrim(p_name),'adult',false,p_closes,p_start,auth.uid(),now());
  insert into public.membership_plans(programme_slug,kind,price_sen,active)
    values(p_slug,'MONTHLY',p_price_sen,false);
  return true;
end; $$;
revoke all on function hh_private.create_programme_draft(text,text,integer,date,date) from public,anon,authenticated;
grant execute on function hh_private.create_programme_draft(text,text,integer,date,date) to authenticated;
create function public.create_programme_draft(p_slug text,p_name text,p_price_sen integer,p_closes date,p_start date)
returns boolean language sql security invoker set search_path='' as $$
  select hh_private.create_programme_draft(p_slug,p_name,p_price_sen,p_closes,p_start)
$$;
revoke all on function public.create_programme_draft(text,text,integer,date,date) from public,anon,authenticated;
grant execute on function public.create_programme_draft(text,text,integer,date,date) to authenticated;
commit;
