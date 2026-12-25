-- Batch 9C-B: QA-only, transactionally granted calendar-month membership.
-- No real money, seat enrolment, resource, assessment or runtime access.
begin;

create table public.qa_memberships (
  invoice_id uuid primary key references public.invoices(id) on delete restrict,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  activated_at timestamptz not null,
  approved_receipt_id uuid not null unique references public.payment_receipts(id) on delete restrict,
  check (starts_at < ends_at),
  check (isfinite(starts_at) and isfinite(ends_at) and isfinite(activated_at))
);
alter table public.qa_memberships enable row level security;
revoke all on public.qa_memberships from public,anon,authenticated;
grant select on public.qa_memberships to authenticated;
create policy qa_memberships_read on public.qa_memberships for select to authenticated
  using (exists(select 1 from public.invoices i where i.id=qa_memberships.invoice_id));

-- Expose state from authoritative database time, never from a browser clock.
create view public.qa_membership_status with (security_invoker=true) as
select m.invoice_id,i.student_id,m.starts_at,m.ends_at,m.activated_at,
 case when i.status<>'PAID' then 'REVOKED'
      when now()>=m.ends_at then 'EXPIRED'
      when now()<m.starts_at or now()<m.activated_at then 'SCHEDULED'
      else 'ACTIVE' end as state
from public.qa_memberships m join public.invoices i on i.id=m.invoice_id;
revoke all on public.qa_membership_status from public,anon,authenticated;
grant select on public.qa_membership_status to authenticated;

-- Fail closed on pre-existing paid rows: no retroactive fulfilment without a
-- separate audited reconciliation. The inspected QA database had no invoices.
do $$ begin
  if exists(select 1 from public.invoices where status='PAID') then
    raise exception 'Existing paid QA invoices require separate reconciliation';
  end if;
end $$;

create function hh_private.fulfil_qa_membership() returns trigger
language plpgsql security definer set search_path='' as $$
declare r public.payment_receipts%rowtype;
begin
  if new.method<>'DUITNOW_QA' or new.paid_at is null
     or not hh_private.is_active_administrator() or new.student_id=auth.uid() then
    raise exception 'Verified QA approval required' using errcode='42501';
  end if;
  select * into r from public.payment_receipts
    where invoice_id=new.id and status='APPROVED' and reviewed_by=auth.uid()
    and reviewed_at=new.paid_at and bank_reference is not null;
  if not found then raise exception 'Approved receipt required' using errcode='23514'; end if;
  -- Recheck learner eligibility and placement at fulfilment, not only issuance.
  perform 1 from public.learner_admissions a
    join public.profiles p on p.id=a.student_id
    join auth.users u on u.id=p.id
    join public.user_roles ur on ur.user_id=p.id and ur.role='STUDENT'
    join public.breaking_barriers_placements b on b.student_id=p.id
    join public.classes c on c.id=b.class_id
    join public.membership_plans mp on mp.id=new.plan_id
    where p.id=new.student_id and p.account_status='ACTIVE'
      and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
      and mp.kind='MONTHLY' and mp.programme_slug='special-breaking-barriers-2027'
      and c.programme_slug=mp.programme_slug and c.cohort_code is not null
    for update of a;
  if not found then raise exception 'Eligible placed learner required' using errcode='23514'; end if;
  insert into public.qa_memberships(invoice_id,starts_at,ends_at,activated_at,approved_receipt_id)
  values(new.id,new.billing_month::timestamp at time zone 'Asia/Kuala_Lumpur',
    (new.billing_month+interval '1 month') at time zone 'Asia/Kuala_Lumpur',new.paid_at,r.id);
  return new;
end $$;
revoke all on function hh_private.fulfil_qa_membership() from public,anon,authenticated;
create trigger qa_fulfil_paid_invoice after update of status on public.invoices
for each row when (new.status='PAID' and old.status is distinct from new.status)
execute function hh_private.fulfil_qa_membership();

-- Entitlement follows the learner's current audited cohort placement. It
-- expires automatically, is restricted to the paid session dates, and never
-- fabricates a permanent enrolment or attendance record.
create function hh_private.has_qa_class_entitlement(p_class uuid,p_session_start timestamptz)
returns boolean language sql stable security definer set search_path='' as $$
  select hh_private.is_approved_student() and exists(
    select 1 from public.qa_memberships m
      join public.invoices i on i.id=m.invoice_id
      join public.membership_plans mp on mp.id=i.plan_id
      join public.breaking_barriers_placements b on b.student_id=i.student_id
      join public.classes c on c.id=b.class_id
    where i.student_id=auth.uid() and i.status='PAID' and i.method='DUITNOW_QA'
      and c.id=p_class and c.programme_slug='special-breaking-barriers-2027'
      and c.programme_slug=mp.programme_slug and mp.kind='MONTHLY'
      and m.starts_at<=now() and now()<m.ends_at and m.activated_at<=now()
      and (p_session_start is null or (p_session_start>=m.starts_at and p_session_start<m.ends_at))
  )
$$;
revoke all on function hh_private.has_qa_class_entitlement(uuid,timestamptz) from public,anon,authenticated;
grant execute on function hh_private.has_qa_class_entitlement(uuid,timestamptz) to authenticated;
create policy qa_membership_class_read on public.classes for select to authenticated
  using (hh_private.has_qa_class_entitlement(id,null));
create policy qa_membership_session_read on public.sessions for select to authenticated
  using (hh_private.has_qa_class_entitlement(class_id,starts_at));

commit;
