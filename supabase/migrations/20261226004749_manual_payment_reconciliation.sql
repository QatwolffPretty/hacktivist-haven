-- Batch 9C-C: historical verified external payments. Locked until explicit release.
begin;
create table hh_private.manual_reconciliation_control (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false
);
insert into hh_private.manual_reconciliation_control(singleton) values(true);
revoke all on hh_private.manual_reconciliation_control from public,anon,authenticated;
alter table hh_private.manual_reconciliation_control enable row level security;

create table public.manual_payment_records (
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references public.learner_admissions(student_id) on delete restrict,
 plan_id uuid not null references public.membership_plans(id) on delete restrict,
 programme_name text not null,
 billing_month date not null check(isfinite(billing_month) and extract(day from billing_month)=1),
 amount_sen integer not null check(amount_sen between 1 and 1000000),
 received_on date not null check(isfinite(received_on)),
 bank_reference text not null unique check(bank_reference ~ '^[A-Z0-9][A-Z0-9._/-]{3,99}$'),
 recorded_by uuid not null references public.profiles(id) on delete restrict,
 recorded_at timestamptz not null default now(),
 voided_at timestamptz,
 voided_by uuid references public.profiles(id) on delete restrict,
 void_reason text,
 check((voided_at is null and voided_by is null and void_reason is null) or
       (voided_at is not null and voided_by is not null and char_length(btrim(void_reason)) between 1 and 500))
);
create unique index manual_payment_month_active_idx on public.manual_payment_records(student_id,plan_id,billing_month) where voided_at is null;
create index manual_payment_history_idx on public.manual_payment_records(student_id,recorded_at desc);
alter table public.manual_payment_records enable row level security;
revoke all on public.manual_payment_records from public,anon,authenticated;
grant select on public.manual_payment_records to authenticated;
create policy manual_payment_admin_read on public.manual_payment_records for select to authenticated using ((select hh_private.is_active_administrator()));

create function hh_private.manual_reconciliation_open() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select enabled from hh_private.manual_reconciliation_control where singleton),false)
$$;
revoke all on function hh_private.manual_reconciliation_open() from public,anon,authenticated;
grant execute on function hh_private.manual_reconciliation_open() to authenticated;
create function public.manual_reconciliation_open() returns boolean language sql security invoker set search_path='' as $$
 select hh_private.manual_reconciliation_open()
$$;
revoke all on function public.manual_reconciliation_open() from public,anon,authenticated;
grant execute on function public.manual_reconciliation_open() to authenticated;

create function hh_private.record_manual_payment(p_student uuid,p_month date,p_amount_sen integer,p_received date,p_reference text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_ref text:=upper(btrim(p_reference)); v_now date:=(now() at time zone 'Asia/Kuala_Lumpur')::date; v_plan uuid; v_name text; v_id uuid; existing public.manual_payment_records%rowtype;
begin
 if not hh_private.is_active_super_admin() or not hh_private.manual_reconciliation_open() or p_student=auth.uid() then
  raise exception 'Reconciliation unavailable or not authorized' using errcode='42501';
 end if;
 if p_student is null or p_month is null or not isfinite(p_month) or extract(day from p_month)<>1 or p_month<date '2000-01-01' or p_month>date_trunc('month',v_now)+interval '12 months'
 or p_received is null or not isfinite(p_received) or p_received<date '2000-01-01' or p_received>v_now
 or p_amount_sen is null or p_amount_sen not between 1 and 1000000 or v_ref is null or v_ref !~ '^[A-Z0-9][A-Z0-9._/-]{3,99}$' then
  raise exception 'Invalid payment snapshot' using errcode='22023';
 end if;
 perform 1 from public.learner_admissions a join public.profiles p on p.id=a.student_id
 join auth.users u on u.id=p.id join public.user_roles ur on ur.user_id=p.id and ur.role='STUDENT'
 join public.breaking_barriers_placements b on b.student_id=p.id join public.classes c on c.id=b.class_id
 where p.id=p_student and p.account_status='ACTIVE' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
 and c.programme_slug='special-breaking-barriers-2027' and c.cohort_code is not null for update of a;
 if not found then raise exception 'Eligible placed learner required' using errcode='23514'; end if;
 select m.id,p.name into v_plan,v_name from public.membership_plans m join public.programmes p on p.slug=m.programme_slug
 where p.slug='special-breaking-barriers-2027' and m.kind='MONTHLY';
 if v_plan is null then raise exception 'Programme unavailable' using errcode='23514'; end if;
 select * into existing from public.manual_payment_records where bank_reference=v_ref;
 if found then
  if existing.student_id=p_student and existing.plan_id=v_plan and existing.billing_month=p_month and existing.amount_sen=p_amount_sen and existing.received_on=p_received and existing.voided_at is null then return existing.id; end if;
  raise exception 'Reference already recorded' using errcode='23505';
 end if;
 -- Full paid monthly fee explicitly attested by the Super Admin; never infer price from today's catalogue.
 insert into public.manual_payment_records(student_id,plan_id,programme_name,billing_month,amount_sen,received_on,bank_reference,recorded_by)
 values(p_student,v_plan,v_name,p_month,p_amount_sen,p_received,v_ref,auth.uid()) returning id into v_id;
 return v_id;
end $$;
revoke all on function hh_private.record_manual_payment(uuid,date,integer,date,text) from public,anon,authenticated;
grant execute on function hh_private.record_manual_payment(uuid,date,integer,date,text) to authenticated;
create function public.record_manual_payment(p_student uuid,p_month date,p_amount_sen integer,p_received date,p_reference text)
returns uuid language sql security invoker set search_path='' as $$
 select hh_private.record_manual_payment(p_student,p_month,p_amount_sen,p_received,p_reference)
$$;
revoke all on function public.record_manual_payment(uuid,date,integer,date,text) from public,anon,authenticated;
grant execute on function public.record_manual_payment(uuid,date,integer,date,text) to authenticated;

create function hh_private.void_manual_payment(p_id uuid,p_reason text) returns boolean language plpgsql security definer set search_path='' as $$
declare item public.manual_payment_records%rowtype;
begin
 if not hh_private.is_active_super_admin() or not hh_private.manual_reconciliation_open() then raise exception 'Not authorized' using errcode='42501'; end if;
 if p_reason is null or char_length(btrim(p_reason)) not between 1 and 500 then raise exception 'Reason required' using errcode='22023'; end if;
 select * into item from public.manual_payment_records where id=p_id for update;
 if not found or item.student_id=auth.uid() then return false; end if;
 if item.voided_at is not null then return item.void_reason=btrim(p_reason); end if;
 update public.manual_payment_records set voided_at=now(),voided_by=auth.uid(),void_reason=btrim(p_reason) where id=p_id;
 return true;
end $$;
revoke all on function hh_private.void_manual_payment(uuid,text) from public,anon,authenticated;
grant execute on function hh_private.void_manual_payment(uuid,text) to authenticated;
create function public.void_manual_payment(p_id uuid,p_reason text) returns boolean language sql security invoker set search_path='' as $$ select hh_private.void_manual_payment(p_id,p_reason) $$;
revoke all on function public.void_manual_payment(uuid,text) from public,anon,authenticated;
grant execute on function public.void_manual_payment(uuid,text) to authenticated;

-- Student receives own minimal history; no bank reference, internal correction reason or reviewer identity.
create function hh_private.manual_payment_history(p_own boolean,p_offset integer)
returns table(id uuid,student_id uuid,programme_name text,billing_month date,amount_sen integer,received_on date,recorded_at timestamptz,state text,bank_reference text)
language sql stable security definer set search_path='' as $$
 select r.id,r.student_id,r.programme_name,r.billing_month,r.amount_sen,r.received_on,r.recorded_at,
 case when r.voided_at is not null then 'VOIDED'
 when not hh_private.manual_reconciliation_open() then 'LOCKED'
 when now()>=(r.billing_month+interval '1 month') at time zone 'Asia/Kuala_Lumpur' then 'EXPIRED'
 when now()<r.billing_month::timestamp at time zone 'Asia/Kuala_Lumpur' then 'SCHEDULED'
 else 'ACTIVE' end,
 case when not coalesce(p_own,true) and hh_private.is_active_administrator() then r.bank_reference else null end
 from public.manual_payment_records r where
 (not coalesce(p_own,true) and hh_private.is_active_administrator())
 or (r.student_id=auth.uid() and hh_private.is_approved_student())
 order by r.recorded_at desc,r.id desc offset greatest(0,least(coalesce(p_offset,0),100000)) limit 21
$$;
revoke all on function hh_private.manual_payment_history(boolean,integer) from public,anon,authenticated;
grant execute on function hh_private.manual_payment_history(boolean,integer) to authenticated;
create function public.manual_payment_history(p_own boolean,p_offset integer)
returns table(id uuid,student_id uuid,programme_name text,billing_month date,amount_sen integer,received_on date,recorded_at timestamptz,state text,bank_reference text)
language sql stable security invoker set search_path='' as $$ select * from hh_private.manual_payment_history(p_own,p_offset) $$;
revoke all on function public.manual_payment_history(boolean,integer) from public,anon,authenticated;
grant execute on function public.manual_payment_history(boolean,integer) to authenticated;

-- Live access is independent of all QA payment records, with automatic monthly expiry.
create function hh_private.has_manual_paid_schedule(p_class uuid,p_start timestamptz)
returns boolean language sql stable security definer set search_path='' as $$
 select hh_private.manual_reconciliation_open() and hh_private.is_approved_student() and exists(
 select 1 from public.manual_payment_records r join public.breaking_barriers_placements b on b.student_id=r.student_id
 join public.classes c on c.id=b.class_id join public.membership_plans p on p.id=r.plan_id
 where r.student_id=auth.uid() and r.voided_at is null and c.id=p_class and c.programme_slug='special-breaking-barriers-2027'
 and p.programme_slug=c.programme_slug and p.kind='MONTHLY'
 and now()>=r.billing_month::timestamp at time zone 'Asia/Kuala_Lumpur' and now()<(r.billing_month+interval '1 month') at time zone 'Asia/Kuala_Lumpur'
 and (p_start is null or (p_start>=r.billing_month::timestamp at time zone 'Asia/Kuala_Lumpur' and p_start<(r.billing_month+interval '1 month') at time zone 'Asia/Kuala_Lumpur')))
$$;
revoke all on function hh_private.has_manual_paid_schedule(uuid,timestamptz) from public,anon,authenticated;
grant execute on function hh_private.has_manual_paid_schedule(uuid,timestamptz) to authenticated;
create policy manual_paid_class_read on public.classes for select to authenticated using(hh_private.has_manual_paid_schedule(id,null));
create policy manual_paid_session_read on public.sessions for select to authenticated using(hh_private.has_manual_paid_schedule(class_id,starts_at));
-- When live reconciliation is enabled, QA terms cannot unlock the schedule.
alter policy qa_membership_class_read on public.classes using(not hh_private.manual_reconciliation_open() and hh_private.has_qa_class_entitlement(id,null));
alter policy qa_membership_session_read on public.sessions using(not hh_private.manual_reconciliation_open() and hh_private.has_qa_class_entitlement(class_id,starts_at));
commit;
