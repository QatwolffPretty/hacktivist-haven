-- Batch 9: private pre-enrolment cohort planning. Never creates a paid entitlement or class enrolment.
begin;
create table public.breaking_barriers_placements (
 student_id uuid primary key references public.learner_admissions(student_id) on delete restrict,
 class_id uuid not null references public.classes(id) on delete restrict,
 revision integer not null check (revision > 0),
 assigned_by uuid not null references public.profiles(id) on delete restrict,
 assigned_at timestamptz not null default now()
);
create index breaking_barriers_placements_class_idx on public.breaking_barriers_placements(class_id);
create table public.breaking_barriers_placement_events (
 student_id uuid not null references public.learner_admissions(student_id) on delete restrict,
 revision integer not null check (revision > 0),
 old_class_id uuid references public.classes(id) on delete restrict,
 new_class_id uuid not null references public.classes(id) on delete restrict,
 actor_id uuid not null references public.profiles(id) on delete restrict,
 changed_at timestamptz not null default now(),
 primary key (student_id, revision),
 check ((revision=1 and old_class_id is null) or (revision>1 and old_class_id is not null and old_class_id<>new_class_id))
);
alter table public.breaking_barriers_placements enable row level security;
alter table public.breaking_barriers_placement_events enable row level security;
revoke all on public.breaking_barriers_placements,public.breaking_barriers_placement_events from public,anon,authenticated;
grant select on public.breaking_barriers_placements,public.breaking_barriers_placement_events to authenticated;
create policy bb_placements_staff_read on public.breaking_barriers_placements for select to authenticated
 using ((select hh_private.is_active_administrator()));
create policy bb_placement_history_super_admin on public.breaking_barriers_placement_events for select to authenticated
 using ((select hh_private.is_active_super_admin()));

create function hh_private.assign_breaking_barriers_placement(p_student uuid,p_class uuid,p_expected_revision integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare old_row public.breaking_barriers_placements%rowtype;
 actor uuid := auth.uid();
 new_revision integer;
begin
 if not hh_private.is_active_super_admin() then raise exception 'Super Admin required' using errcode='42501'; end if;
 if p_student is null or p_class is null or p_expected_revision is null or p_expected_revision<0 then
   raise exception 'Invalid placement' using errcode='22023';
 end if;
 -- One placement per eligible learner, serialized even on first assignment.
 perform 1 from public.learner_admissions a join public.profiles p on p.id=a.student_id
  join auth.users u on u.id=p.id join public.user_roles r on r.user_id=p.id
  where a.student_id=p_student and p.account_status='ACTIVE' and r.role='STUDENT'
    and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
  for update of a;
 if not found then raise exception 'Approved active learner required' using errcode='23514'; end if;
 if not exists(select 1 from public.classes c where c.id=p_class
  and c.programme_slug='special-breaking-barriers-2027' and c.cohort_code is not null
  and not c.manual_enrolment_allowed) then raise exception 'Breaking Barriers cohort required' using errcode='23514'; end if;
 select * into old_row from public.breaking_barriers_placements where student_id=p_student;
 if coalesce(old_row.revision,0)<>p_expected_revision then return false; end if;
 if old_row.class_id=p_class then return true; end if;
 new_revision:=coalesce(old_row.revision,0)+1;
 insert into public.breaking_barriers_placements(student_id,class_id,revision,assigned_by)
 values(p_student,p_class,new_revision,actor)
 on conflict(student_id) do update set class_id=excluded.class_id,revision=excluded.revision,assigned_by=actor,assigned_at=now();
 insert into public.breaking_barriers_placement_events(student_id,revision,old_class_id,new_class_id,actor_id)
 values(p_student,new_revision,old_row.class_id,p_class,actor);
 return true;
end; $$;
revoke all on function hh_private.assign_breaking_barriers_placement(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function hh_private.assign_breaking_barriers_placement(uuid,uuid,integer) to authenticated;
create function public.assign_breaking_barriers_placement(p_student uuid,p_class uuid,p_expected_revision integer)
returns boolean language sql security invoker set search_path='' as $$
 select hh_private.assign_breaking_barriers_placement(p_student,p_class,p_expected_revision)
$$;
revoke all on function public.assign_breaking_barriers_placement(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.assign_breaking_barriers_placement(uuid,uuid,integer) to authenticated;

-- Only the caller's own placement label; no roster, tutor, schedule or paid content.
create function hh_private.my_breaking_barriers_placement()
returns table(cohort_code text, class_title text, preferred_window text) language sql stable security definer set search_path='' as $$
 select c.cohort_code,c.title,c.preferred_window from public.breaking_barriers_placements p
 join public.classes c on c.id=p.class_id
 where p.student_id=auth.uid() and hh_private.is_approved_student()
$$;
revoke all on function hh_private.my_breaking_barriers_placement() from public,anon,authenticated;
grant execute on function hh_private.my_breaking_barriers_placement() to authenticated;
create function public.my_breaking_barriers_placement()
returns table(cohort_code text,class_title text,preferred_window text) language sql stable security invoker set search_path='' as $$
 select * from hh_private.my_breaking_barriers_placement()
$$;
revoke all on function public.my_breaking_barriers_placement() from public,anon,authenticated;
grant execute on function public.my_breaking_barriers_placement() to authenticated;
commit;
