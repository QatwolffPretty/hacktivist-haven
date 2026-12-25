-- Batch 8B: email-bound learning approval and explicitly manual adult cohorts.
-- No Auth admin key, password handling, payment fulfilment or child admission.
begin;

create function hh_private.is_active_super_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(
    select 1 from public.profiles p join auth.users u on u.id=p.id
    join public.user_roles r on r.user_id=p.id
    where p.id=(select auth.uid()) and p.account_status='ACTIVE'
      and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
      and r.role='SUPER_ADMIN'
  )
$$;
revoke all on function hh_private.is_active_super_admin() from public, anon, authenticated;
grant execute on function hh_private.is_active_super_admin() to authenticated;

create table public.learning_invitations(
  id uuid primary key default gen_random_uuid(),
  email text not null check (email=lower(btrim(email)) and char_length(email) between 3 and 254
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  invited_role text not null check (invited_role in ('STUDENT','INSTRUCTOR')),
  created_by uuid not null default auth.uid() references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '7 days'),
  claimed_at timestamptz,
  claimed_by uuid references public.profiles(id) on delete restrict,
  revoked_at timestamptz,
  revoked_by uuid references public.profiles(id) on delete restrict,
  check (expires_at > created_at),
  check ((claimed_at is null) = (claimed_by is null)),
  check ((revoked_at is null) = (revoked_by is null)),
  check (claimed_at is null or revoked_at is null)
);
-- Expired pending approval must be revoked before reissuing. Preserve history.
create unique index learning_invite_one_pending on public.learning_invitations(email,invited_role)
  where claimed_at is null and revoked_at is null;
create index learning_invite_created_idx on public.learning_invitations(created_at desc);

create table public.learner_admissions(
  student_id uuid primary key references public.profiles(id) on delete restrict,
  invitation_id uuid not null unique references public.learning_invitations(id) on delete restrict,
  admitted_at timestamptz not null default now()
);

alter table public.learning_invitations enable row level security;
alter table public.learner_admissions enable row level security;
revoke all on public.learning_invitations, public.learner_admissions from public, anon, authenticated;
grant select on public.learning_invitations, public.learner_admissions to authenticated;
grant insert(email,invited_role) on public.learning_invitations to authenticated;

create policy invite_super_admin_read on public.learning_invitations for select to authenticated
  using ((select hh_private.is_active_super_admin()));
create policy invite_super_admin_create on public.learning_invitations for insert to authenticated
  with check ((select hh_private.is_active_super_admin()) and created_by=(select auth.uid()));

create function hh_private.is_approved_student()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(
    select 1 from public.learner_admissions a
    join public.profiles p on p.id=a.student_id
    join auth.users u on u.id=p.id
    join public.user_roles r on r.user_id=p.id and r.role='STUDENT'
    where p.id=(select auth.uid()) and p.account_status='ACTIVE'
      and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
  )
$$;
revoke all on function hh_private.is_approved_student() from public, anon, authenticated;
grant execute on function hh_private.is_approved_student() to authenticated;

create policy admissions_admin_read on public.learner_admissions for select to authenticated
  using ((select hh_private.is_active_administrator()));
create policy admissions_self_read on public.learner_admissions for select to authenticated
  using (student_id=(select auth.uid()) and (select hh_private.is_approved_student()));

-- Internal privileged function; authenticated wrapper only. Always derive actor/email
-- from verified Auth and protected profile. No metadata or email from caller trusted.
create function hh_private.claim_learning_invitation(p_role text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  actor_email text;
  invitation uuid;
begin
  if p_role is null or p_role not in ('STUDENT','INSTRUCTOR') or actor is null then return false; end if;
  select lower(btrim(u.email)) into actor_email
    from auth.users u join public.profiles p on p.id=u.id
    where u.id=actor and p.account_status='ACTIVE'
      and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false);
  if actor_email is null then return false; end if;

  select i.id into invitation
    from public.learning_invitations i
    join public.profiles issuer on issuer.id=i.created_by
    join auth.users iu on iu.id=issuer.id
    join public.user_roles ir on ir.user_id=issuer.id and ir.role='SUPER_ADMIN'
    where i.email=actor_email and i.invited_role=p_role
      and i.claimed_at is null and i.revoked_at is null and i.expires_at>now()
      and issuer.account_status='ACTIVE' and iu.email_confirmed_at is not null
      and not coalesce(iu.is_anonymous,false)
    for update of i;
  if invitation is null then return false; end if;

  update public.learning_invitations set claimed_at=now(), claimed_by=actor where id=invitation;
  insert into public.user_roles(user_id,role) values(actor,p_role) on conflict do nothing;
  if p_role='STUDENT' then
    insert into public.learner_admissions(student_id,invitation_id) values(actor,invitation)
      on conflict(student_id) do nothing;
  end if;
  return true;
end;
$$;
revoke all on function hh_private.claim_learning_invitation(text) from public, anon, authenticated;
grant execute on function hh_private.claim_learning_invitation(text) to authenticated;

create function public.claim_learning_invitation(p_role text)
returns boolean language sql security invoker set search_path = '' as $$
  select hh_private.claim_learning_invitation(p_role)
$$;
revoke all on function public.claim_learning_invitation(text) from public, anon, authenticated;
grant execute on function public.claim_learning_invitation(text) to authenticated;

create function hh_private.revoke_learning_invitation(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not hh_private.is_active_super_admin() then return false; end if;
  update public.learning_invitations set revoked_at=now(), revoked_by=auth.uid()
    where id=p_id and claimed_at is null and revoked_at is null;
  return found;
end;
$$;
revoke all on function hh_private.revoke_learning_invitation(uuid) from public, anon, authenticated;
grant execute on function hh_private.revoke_learning_invitation(uuid) to authenticated;

create function public.revoke_learning_invitation(p_id uuid)
returns boolean language sql security invoker set search_path = '' as $$
  select hh_private.revoke_learning_invitation(p_id)
$$;
revoke all on function public.revoke_learning_invitation(uuid) from public, anon, authenticated;
grant execute on function public.revoke_learning_invitation(uuid) to authenticated;

-- Safe-by-default: existing and paid/IT Student/Kids classes stay ineligible.
alter table public.classes add column manual_enrolment_allowed boolean not null default false;
alter table public.classes add constraint manual_adult_only
  check (not manual_enrolment_allowed or programme_slug='adult');
grant insert(manual_enrolment_allowed) on public.classes to authenticated;

create table public.enrolments(
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete restrict,
  student_id uuid not null references public.learner_admissions(student_id) on delete restrict,
  seat_no integer not null check (seat_no between 1 and 500),
  created_by uuid not null default auth.uid() references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique(class_id,student_id),
  unique(class_id,seat_no)
);
create index enrolments_student_idx on public.enrolments(student_id);

-- Serialize allocation by class. Unique seat and bounded sequence prevent
-- oversubscription even with a stale transaction snapshot: a conflict fails closed.
create function hh_private.allocate_enrolment_seat()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  class_capacity integer;
begin
  if not hh_private.is_active_administrator() then
    raise exception 'Authorised administrator required' using errcode='42501';
  end if;
  select c.capacity into class_capacity from public.classes c
    where c.id=new.class_id and c.programme_slug='adult' and c.manual_enrolment_allowed
    for update;
  if class_capacity is null then
    raise exception 'Class not eligible for manual enrolment' using errcode='23514';
  end if;
  if not exists(
    select 1 from public.learner_admissions a join public.profiles p on p.id=a.student_id
      join auth.users u on u.id=p.id join public.user_roles r on r.user_id=p.id and r.role='STUDENT'
    where p.id=new.student_id and p.account_status='ACTIVE'
      and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
  ) then raise exception 'Approved active learner required' using errcode='23514'; end if;
  select slot into new.seat_no from generate_series(1,class_capacity) slot
    where not exists(select 1 from public.enrolments e where e.class_id=new.class_id and e.seat_no=slot)
    order by slot limit 1;
  if new.seat_no is null then raise exception 'Class capacity reached' using errcode='23514'; end if;
  return new;
end;
$$;
revoke all on function hh_private.allocate_enrolment_seat() from public, anon, authenticated;
create trigger hh_allocate_enrolment before insert on public.enrolments
  for each row execute function hh_private.allocate_enrolment_seat();

alter table public.enrolments enable row level security;
revoke all on public.enrolments from public, anon, authenticated;
grant select on public.enrolments to authenticated;
grant insert(class_id,student_id) on public.enrolments to authenticated;
create policy enrolments_admin_read on public.enrolments for select to authenticated
  using ((select hh_private.is_active_administrator()));
create policy enrolments_admin_create on public.enrolments for insert to authenticated
  with check ((select hh_private.is_active_administrator()) and created_by=(select auth.uid()));
create policy enrolments_student_read on public.enrolments for select to authenticated
  using (student_id=(select auth.uid()) and (select hh_private.is_approved_student()));
-- Internal lookup prevents policy recursion across classes/enrolments.
create function hh_private.has_own_enrolment(p_class uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select hh_private.is_approved_student() and exists(
    select 1 from public.enrolments e where e.class_id=p_class and e.student_id=(select auth.uid())
  )
$$;
revoke all on function hh_private.has_own_enrolment(uuid) from public, anon, authenticated;
grant execute on function hh_private.has_own_enrolment(uuid) to authenticated;
create policy classes_enrolled_student on public.classes for select to authenticated
  using (hh_private.has_own_enrolment(id));
create policy sessions_enrolled_student on public.sessions for select to authenticated
  using (hh_private.has_own_enrolment(class_id));
create policy enrolments_assigned_tutor on public.enrolments for select to authenticated
  using ((select hh_private.is_active_instructor()) and exists(
    select 1 from public.classes c where c.id=class_id and c.instructor_id=(select auth.uid())
  ));
-- No delete/update, paid access, resource access, guardian/child link or billing grant.
commit;
