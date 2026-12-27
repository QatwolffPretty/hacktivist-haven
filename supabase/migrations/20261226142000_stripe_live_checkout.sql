-- Stripe live, one-time calendar-month purchases for approved Breaking Barriers learners.
-- Gate defaults OFF; no fixtures, settings or data changes to existing records.
begin;
create table hh_private.stripe_control(singleton boolean primary key default true check(singleton),enabled boolean not null default false);
insert into hh_private.stripe_control default values;
alter table hh_private.stripe_control enable row level security;
revoke all on hh_private.stripe_control from public,anon,authenticated;
create table public.stripe_orders(
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references public.learner_admissions(student_id),
 plan_id uuid not null references public.membership_plans(id),
 billing_month date not null check(extract(day from billing_month)=1),
 amount_sen integer not null check(amount_sen>0),
 price_id text not null,
 state text not null default 'RESERVED' check(state in ('RESERVED','PENDING','PAID','EXPIRED','FAILED','REVIEW')),
 session_id text unique,
 payment_intent_id text unique,
 created_at timestamptz not null default now(),
 paid_at timestamptz,
 check(state<>'PAID' or (paid_at is not null and payment_intent_id is not null and session_id is not null))
);
create unique index stripe_active_order_month on public.stripe_orders(student_id,plan_id,billing_month);
create index stripe_orders_history on public.stripe_orders(student_id,created_at desc);
alter table public.stripe_orders enable row level security;
revoke all on public.stripe_orders from public,anon,authenticated;
-- Expose only allowlisted non-provider fields, never writable by clients.
grant select(id,student_id,plan_id,billing_month,amount_sen,state,created_at,paid_at) on public.stripe_orders to authenticated;
create policy stripe_orders_read on public.stripe_orders for select to authenticated using(
 hh_private.is_active_administrator() or (student_id=auth.uid() and hh_private.is_approved_student()));
create table hh_private.stripe_events(id text primary key,kind text not null,processed_at timestamptz not null default now());
create table hh_private.stripe_risk(payment_intent_id text primary key,reason text not null,created_at timestamptz not null default now());
alter table hh_private.stripe_events enable row level security;
alter table hh_private.stripe_risk enable row level security;
revoke all on hh_private.stripe_events,hh_private.stripe_risk from public,anon,authenticated;

create function hh_private.stripe_open() returns boolean language sql stable security definer set search_path='' as $$
 select hh_private.production_mode() and coalesce((select enabled from hh_private.stripe_control where singleton),false)
$$;
revoke all on function hh_private.stripe_open() from public,anon,authenticated;
create function public.stripe_checkout_open() returns boolean language sql stable security definer set search_path='' as $$
 select hh_private.stripe_open() and hh_private.is_approved_student() and exists(
 select 1 from public.breaking_barriers_placements b join public.classes c on c.id=b.class_id
 join public.programmes p on p.slug=c.programme_slug join public.membership_plans m on m.programme_slug=p.slug
 where b.student_id=auth.uid() and p.slug='special-breaking-barriers-2027' and m.kind='MONTHLY')
$$;
revoke all on function public.stripe_checkout_open() from public,anon,authenticated;
grant execute on function public.stripe_checkout_open() to authenticated;
-- Special drafts must remain inactive under the public catalogue constraint.
-- Explicit private Stripe gate and verified placement authorize this one offer.
create function public.stripe_checkout_quote() returns integer language sql stable security definer set search_path='' as $$
 select case when public.stripe_checkout_open() then (select price_sen from public.membership_plans where programme_slug='special-breaking-barriers-2027' and kind='MONTHLY') else null end
$$;
revoke all on function public.stripe_checkout_quote() from public,anon,authenticated;
grant execute on function public.stripe_checkout_quote() to authenticated;

-- Reservation serializes with external reconciliation and with other Checkout requests.
create function public.stripe_reserve(p_student uuid,p_month date,p_amount integer,p_price text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.stripe_orders%rowtype; plan uuid; current_month date:=date_trunc('month',now() at time zone 'Asia/Kuala_Lumpur')::date;
begin
 if not hh_private.stripe_open() or not hh_private.active_student(p_student) then raise exception 'Checkout unavailable' using errcode='42501';end if;
 if p_month is null or not isfinite(p_month) or extract(day from p_month)<>1 or p_month<greatest(current_month,date '2027-01-01') or p_month>(current_month+interval '1 month')::date then raise exception 'Invalid month';end if;
 perform 1 from public.learner_admissions where student_id=p_student for update;
 if not exists(select 1 from public.breaking_barriers_placements b join public.classes c on c.id=b.class_id where b.student_id=p_student and c.programme_slug='special-breaking-barriers-2027') then raise exception 'Placement required';end if;
 select m.id into plan from public.membership_plans m join public.programmes p on p.slug=m.programme_slug where p.slug='special-breaking-barriers-2027' and m.kind='MONTHLY' and m.price_sen=p_amount for share of m,p;
 if plan is null or p_price is distinct from 'price_1UquDM3W3WRtjrtjXVu5odRh' then raise exception 'Catalogue mismatch';end if;
 if exists(select 1 from public.manual_payment_records where student_id=p_student and plan_id=plan and billing_month=p_month and voided_at is null) then raise exception 'External payment recorded';end if;
 select * into o from public.stripe_orders where student_id=p_student and plan_id=plan and billing_month=p_month for update;
 if not found then
  insert into public.stripe_orders(student_id,plan_id,billing_month,amount_sen,price_id) values(p_student,plan,p_month,p_amount,p_price) returning * into o;
 elsif o.state<>'RESERVED' or o.amount_sen<>p_amount or o.price_id<>p_price or (o.session_id is null and o.created_at<now()-interval '20 hours') then raise exception 'Existing payment requires reconciliation';end if;
 return to_jsonb(o);
end $$;
-- Guard external record insertion even when both payment pathways are enabled.
create function hh_private.stripe_manual_conflict() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.voided_at is null then
  perform 1 from public.learner_admissions where student_id=new.student_id for update;
  if exists(select 1 from public.stripe_orders where student_id=new.student_id and plan_id=new.plan_id and billing_month=new.billing_month and state not in ('EXPIRED','FAILED')) then raise exception 'Stripe payment or reservation exists';end if;
 end if;
 return new;
end $$;
revoke all on function hh_private.stripe_manual_conflict() from public,anon,authenticated;
create trigger stripe_manual_conflict before insert or update on public.manual_payment_records for each row execute function hh_private.stripe_manual_conflict();

create function public.stripe_bind(p_order uuid,p_session text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not hh_private.stripe_open() or p_session is null or p_session !~ '^cs_live_[A-Za-z0-9]+$' then raise exception 'Invalid session';end if;
 update public.stripe_orders set session_id=p_session where id=p_order and state='RESERVED' and (session_id is null or session_id=p_session);
 return found;
end $$;
-- Process only trusted server-verified provider facts. Event and state changes are one transaction.
create function public.stripe_session_event(p_event text,p_session text,p_state text,p_amount integer,p_price text,p_intent text,p_paid_at timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
declare o public.stripe_orders%rowtype;
begin
 if not hh_private.production_mode() then raise exception 'Wrong environment';end if;
 if p_event is null or p_event !~ '^evt_[A-Za-z0-9]+$' or p_state is null or p_state not in ('PENDING','PAID','EXPIRED','FAILED') then raise exception 'Invalid event';end if;
 select * into o from public.stripe_orders where session_id=p_session for update;
 if not found then return false;end if;
 if o.amount_sen is distinct from p_amount or o.price_id is distinct from p_price then raise exception 'Payment snapshot mismatch';end if;
 insert into hh_private.stripe_events(id,kind) values(p_event,p_state) on conflict do nothing;
 if not found then return true;end if;
 if o.state in ('PAID','REVIEW') then return true;end if;
 -- A late success after a terminal failure is a reconciliation exception, not a second entitlement.
 if p_state='PAID' then
  if p_intent is null or p_intent !~ '^pi_[A-Za-z0-9]+$' or p_paid_at is null or not isfinite(p_paid_at) then raise exception 'Missing paid facts';end if;
  perform pg_advisory_xact_lock(hashtextextended(p_intent,0));
  update public.stripe_orders set payment_intent_id=p_intent,paid_at=p_paid_at,
   state=case when o.state in ('EXPIRED','FAILED') or exists(select 1 from hh_private.stripe_risk where payment_intent_id=p_intent) or not hh_private.active_student(o.student_id) then 'REVIEW' else 'PAID' end
   where id=o.id;
 elsif o.state not in ('EXPIRED','FAILED') then
  update public.stripe_orders set state=p_state where id=o.id;
 end if;
 return true;
end $$;

create function public.stripe_risk_event(p_event text,p_intent text,p_reason text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not hh_private.production_mode() or p_event is null or p_event !~ '^evt_[A-Za-z0-9]+$' or p_intent is null or p_intent !~ '^pi_[A-Za-z0-9]+$' or p_reason is null or p_reason not in ('refund','dispute','fraud_warning') then raise exception 'Invalid risk event';end if;
 -- Lock order first, then intent lock, same order as fulfilment. Risk before fulfilment is persisted.
 perform 1 from public.stripe_orders where payment_intent_id=p_intent for update;
 perform pg_advisory_xact_lock(hashtextextended(p_intent,0));
 insert into hh_private.stripe_events(id,kind) values(p_event,p_reason) on conflict do nothing;
 if not found then return true;end if;
 insert into hh_private.stripe_risk(payment_intent_id,reason) values(p_intent,p_reason) on conflict do nothing;
 update public.stripe_orders set state='REVIEW' where payment_intent_id=p_intent and state='PAID';
 return true;
end $$;
revoke all on function public.stripe_reserve(uuid,date,integer,text),public.stripe_bind(uuid,text),public.stripe_session_event(text,text,text,integer,text,text,timestamptz),public.stripe_risk_event(text,text,text) from public,anon,authenticated;
-- real Supabase has service_role; some disposable PGlite fixtures do not.
do $$begin if exists(select 1 from pg_roles where rolname='service_role') then
 grant execute on function public.stripe_reserve(uuid,date,integer,text),public.stripe_bind(uuid,text),public.stripe_session_event(text,text,text,integer,text,text,timestamptz),public.stripe_risk_event(text,text,text) to service_role;
end if;end$$;

create function hh_private.stripe_paid_at(p_student uuid,p_class uuid,p_time timestamptz) returns boolean language sql stable security definer set search_path='' as $$
 select hh_private.production_mode() and hh_private.active_student(p_student) and exists(
 select 1 from public.stripe_orders o join public.breaking_barriers_placements b on b.student_id=o.student_id join public.classes c on c.id=b.class_id join public.membership_plans m on m.id=o.plan_id
 where o.student_id=p_student and c.id=p_class and c.programme_slug='special-breaking-barriers-2027' and m.programme_slug=c.programme_slug and m.kind='MONTHLY'
 and o.state='PAID' and o.paid_at<=now() and p_time>=o.billing_month::timestamp at time zone 'Asia/Kuala_Lumpur' and p_time<(o.billing_month+interval '1 month') at time zone 'Asia/Kuala_Lumpur')
$$;
revoke all on function hh_private.stripe_paid_at(uuid,uuid,timestamptz) from public,anon,authenticated;
create or replace function hh_private.paid_class_at(p_student uuid,p_class uuid,p_time timestamptz) returns boolean language sql stable security definer set search_path='' as $$
 select hh_private.stripe_paid_at(p_student,p_class,p_time) or (hh_private.active_student(p_student) and exists(select 1 from public.breaking_barriers_placements b
 join public.classes c on c.id=b.class_id where b.student_id=p_student and c.id=p_class and c.programme_slug='special-breaking-barriers-2027'
 and (case when hh_private.manual_reconciliation_open() then exists(select 1 from public.manual_payment_records m
 join public.membership_plans p on p.id=m.plan_id where m.student_id=b.student_id and m.voided_at is null and p.programme_slug=c.programme_slug and p.kind='MONTHLY'
 and p_time>=m.billing_month::timestamp at time zone 'Asia/Kuala_Lumpur' and p_time<(m.billing_month+interval '1 month') at time zone 'Asia/Kuala_Lumpur')
 else hh_private.qa_mode() and exists(select 1 from public.qa_memberships m join public.invoices i on i.id=m.invoice_id join public.membership_plans p on p.id=i.plan_id
 where i.student_id=b.student_id and i.status='PAID' and i.method='DUITNOW_QA' and p.programme_slug=c.programme_slug and p.kind='MONTHLY'
 and p_time>=m.starts_at and p_time<m.ends_at and m.activated_at<=now()) end)))
$$;
revoke all on function hh_private.paid_class_at(uuid,uuid,timestamptz) from public,anon,authenticated;
create function hh_private.stripe_schedule(p_class uuid,p_start timestamptz) returns boolean language sql stable security definer set search_path='' as $$
 select hh_private.stripe_paid_at(auth.uid(),p_class,now()) and (p_start is null or hh_private.stripe_paid_at(auth.uid(),p_class,p_start))
$$;
revoke all on function hh_private.stripe_schedule(uuid,timestamptz) from public,anon,authenticated;
grant execute on function hh_private.stripe_schedule(uuid,timestamptz) to authenticated;
create policy stripe_paid_class_read on public.classes for select to authenticated using(hh_private.stripe_schedule(id,null));
create policy stripe_paid_session_read on public.sessions for select to authenticated using(hh_private.stripe_schedule(class_id,starts_at));
commit;
