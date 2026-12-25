-- Private planning cohorts: unassigned rows are not enrollable; assignment is audited.
begin;
alter table public.classes alter column instructor_id drop not null;
alter table public.classes alter column capacity drop not null;
alter table public.classes add column cohort_code text;
alter table public.classes add column preferred_window text;
alter table public.classes add column assigned_by uuid references public.profiles(id) on delete restrict;
alter table public.classes add column assigned_at timestamptz;
alter table public.classes add constraint classes_cohort_shape check (
 (cohort_code is null and preferred_window is null) or
 (programme_slug='special-breaking-barriers-2027' and cohort_code is not null
  and cohort_code in ('A','B','C','FLEX') and preferred_window is not null
  and char_length(btrim(preferred_window)) between 1 and 120)
);
alter table public.classes add constraint classes_assignment_shape check (
 (instructor_id is null and capacity is null and cohort_code is not null
  and not manual_enrolment_allowed and assigned_by is null and assigned_at is null)
 or
 (instructor_id is not null and capacity is not null and (cohort_code is null
  or (assigned_by is not null and assigned_at is not null)))
);
create unique index classes_unique_cohort on public.classes(programme_slug,cohort_code) where cohort_code is not null;
-- Preserve existing active instructor validation. A draft requires an eligible creator.
create or replace function hh_private.check_class_instructor()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.instructor_id is null then
   if tg_op <> 'INSERT' or new.cohort_code is null or new.manual_enrolment_allowed or new.capacity is not null
      or not exists (
       select 1 from public.profiles p join auth.users u on u.id=p.id
       join public.user_roles r on r.user_id=p.id
       where p.id=new.created_by and p.account_status='ACTIVE' and r.role='SUPER_ADMIN'
       and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
      ) then
     raise exception 'Super Admin draft required' using errcode='23514';
   end if;
   return new;
 end if;
 if not exists (
   select 1 from public.profiles p join auth.users u on u.id=p.id
   join public.user_roles r on r.user_id=p.id
   where p.id=new.instructor_id and r.role='INSTRUCTOR' and p.account_status='ACTIVE'
    and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
 ) then raise exception 'Active verified instructor required' using errcode='23514'; end if;
 return new;
end; $$;
-- No added direct insert/update grants. Existing staff class creation still requires a tutor.
create function hh_private.assign_cohort_tutor(p_class uuid,p_tutor uuid,p_capacity integer)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not hh_private.is_active_super_admin() then
   raise exception 'Super Admin required' using errcode='42501';
 end if;
 if p_class is null or p_tutor is null or p_capacity is null or p_capacity not between 1 and 500 then
   raise exception 'Invalid assignment' using errcode='22023';
 end if;
 update public.classes set instructor_id=p_tutor,capacity=p_capacity,assigned_by=auth.uid(),assigned_at=now()
 where id=p_class and programme_slug='special-breaking-barriers-2027' and cohort_code is not null
 and instructor_id is null;
 return found;
end; $$;
revoke all on function hh_private.assign_cohort_tutor(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function hh_private.assign_cohort_tutor(uuid,uuid,integer) to authenticated;
create function public.assign_cohort_tutor(p_class uuid,p_tutor uuid,p_capacity integer)
returns boolean language sql security invoker set search_path='' as $$
 select hh_private.assign_cohort_tutor(p_class,p_tutor,p_capacity)
$$;
revoke all on function public.assign_cohort_tutor(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.assign_cohort_tutor(uuid,uuid,integer) to authenticated;
commit;
