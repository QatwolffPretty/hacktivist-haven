-- Calendar-month recurring billing, separate release flag; no existing records altered.
begin;
create table hh_private.stripe_recurring_control(singleton boolean primary key default true check(singleton), enabled boolean not null default false);
insert into hh_private.stripe_recurring_control default values;
alter table hh_private.stripe_recurring_control enable row level security;
revoke all on hh_private.stripe_recurring_control from public,anon,authenticated;
create table public.stripe_subscriptions(
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references public.learner_admissions(student_id),
 plan_id uuid not null references public.membership_plans(id),
 first_month date not null check(extract(day from first_month)=1),
 amount_sen int not null check(amount_sen>0),
 price_id text not null,
 session_id text unique,
 subscription_id text unique,
 customer_id text,
 state text not null default 'RESERVED' check(state in ('RESERVED','ACTIVE','PAST_DUE','CANCEL_AT_END','CANCELLED','REVIEW','EXPIRED')),
 created_at timestamptz not null default now(),
 unique(student_id,plan_id)
);
create table public.stripe_recurring_periods(
 id uuid primary key default gen_random_uuid(),
 reservation_id uuid not null references public.stripe_subscriptions(id),
 billing_month date not null check(extract(day from billing_month)=1),
 invoice_id text not null unique,
 payment_intent_id text not null unique,
 amount_sen int not null check(amount_sen>0),
 paid_at timestamptz not null,
 state text not null check(state in ('PAID','REVIEW')),
 unique(reservation_id,billing_month)
);
alter table public.stripe_subscriptions enable row level security;
alter table public.stripe_recurring_periods enable row level security;
revoke all on public.stripe_subscriptions,public.stripe_recurring_periods from public,anon,authenticated;
grant select(id,student_id,first_month,amount_sen,state,created_at) on public.stripe_subscriptions to authenticated;
grant select(id,reservation_id,billing_month,amount_sen,paid_at,state) on public.stripe_recurring_periods to authenticated;
create policy recurring_owner on public.stripe_subscriptions for select to authenticated using(hh_private.is_active_administrator() or (student_id=auth.uid() and hh_private.is_approved_student()));
create policy recurring_period_owner on public.stripe_recurring_periods for select to authenticated using(hh_private.is_active_administrator() or exists(select 1 from public.stripe_subscriptions s where s.id=reservation_id and s.student_id=auth.uid()));
create function public.stripe_recurring_open() returns boolean language sql stable security definer set search_path='' as $$
 select public.stripe_checkout_open() and coalesce((select enabled from hh_private.stripe_recurring_control where singleton),false)
$$;
revoke all on function public.stripe_recurring_open() from public,anon,authenticated;
grant execute on function public.stripe_recurring_open() to authenticated;
-- All pathways serialize on the same admissions row, before checking conflicts.
create function hh_private.recurring_conflict() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.learner_admissions where student_id=new.student_id for update;
 if exists(select 1 from public.stripe_subscriptions s where s.student_id=new.student_id and s.plan_id=new.plan_id and s.first_month<=new.billing_month and
 s.state<>'EXPIRED') then
 raise exception 'Recurring subscription or paid period exists';end if;
 return new;
end $$;
revoke all on function hh_private.recurring_conflict() from public,anon,authenticated;
create trigger recurring_manual_order_guard before insert on public.stripe_orders for each row execute function hh_private.recurring_conflict();
create trigger recurring_external_guard before insert on public.manual_payment_records for each row execute function hh_private.recurring_conflict();
create trigger recurring_external_restore_guard before update of voided_at on public.manual_payment_records for each row when (new.voided_at is null and old.voided_at is not null) execute function hh_private.recurring_conflict();
create function public.stripe_recurring_reserve(p_student uuid,p_amount int,p_price text) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.stripe_subscriptions%rowtype; plan uuid; m date:=greatest((date_trunc('month',now() at time zone 'Asia/Kuala_Lumpur')+interval '1 month')::date,date '2027-01-01');
begin
 if not hh_private.stripe_open() or not coalesce((select enabled from hh_private.stripe_recurring_control where singleton),false) or not hh_private.active_student(p_student) then raise exception 'Unavailable';end if;
 perform 1 from public.learner_admissions where student_id=p_student for update;
 if not exists(select 1 from public.breaking_barriers_placements b join public.classes c on c.id=b.class_id where b.student_id=p_student and c.programme_slug='special-breaking-barriers-2027') then raise exception 'Placement required';end if;
 select id into plan from public.membership_plans where programme_slug='special-breaking-barriers-2027' and kind='MONTHLY' and price_sen=p_amount for share;
 if plan is null or p_price is distinct from 'price_1UquEC3W3WRtjrtj2Z8OOjto' then raise exception 'Catalogue mismatch';end if;
 if exists(select 1 from public.stripe_orders where student_id=p_student and plan_id=plan and billing_month>=m and state not in ('EXPIRED','FAILED')) or exists(select 1 from public.manual_payment_records where student_id=p_student and plan_id=plan and billing_month>=m and voided_at is null) then raise exception 'Existing payment';end if;
 select * into s from public.stripe_subscriptions where student_id=p_student and plan_id=plan for update;
 if not found then insert into public.stripe_subscriptions(student_id,plan_id,first_month,amount_sen,price_id) values(p_student,plan,m,p_amount,p_price) returning * into s;
 elsif s.state<>'RESERVED' or s.first_month<>m or s.amount_sen<>p_amount or s.price_id<>p_price or s.created_at<now()-interval '20 hours' then raise exception 'Existing subscription requires review';end if;
 return to_jsonb(s);
end $$;
create function public.stripe_recurring_bind(p_order uuid,p_session text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not hh_private.stripe_open() or p_session !~ '^cs_live_[A-Za-z0-9]+$' then raise exception 'Invalid session';end if;
 update public.stripe_subscriptions set session_id=p_session where id=p_order and state='RESERVED' and (session_id is null or session_id=p_session);
 return found;
end $$;
create function public.stripe_recurring_complete(p_order uuid,p_session text,p_sub text,p_customer text,p_state text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not hh_private.production_mode() or p_state not in ('ACTIVE','PAST_DUE','CANCEL_AT_END','CANCELLED','REVIEW','EXPIRED') then raise exception 'Invalid state';end if;
 if p_state='EXPIRED' then
 update public.stripe_subscriptions set state='EXPIRED' where id=p_order and session_id=p_session and state='RESERVED' and subscription_id is null;
 else
 if p_sub is null or p_sub !~ '^sub_[A-Za-z0-9]+$' or p_customer is null or p_customer !~ '^cus_[A-Za-z0-9]+$' then raise exception 'Invalid provider';end if;
 update public.stripe_subscriptions set subscription_id=p_sub,customer_id=p_customer,state=case when state='CANCELLED' then state else p_state end
 where id=p_order and session_id=p_session and state<>'EXPIRED' and (subscription_id is null or subscription_id=p_sub) and (customer_id is null or customer_id=p_customer);
 end if;
 return found;
end $$;
create function public.stripe_recurring_sync(p_order uuid,p_sub text,p_customer text,p_state text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not hh_private.production_mode() or p_state not in ('ACTIVE','PAST_DUE','CANCEL_AT_END','CANCELLED','REVIEW') then raise exception 'Invalid state';end if;
 update public.stripe_subscriptions set state=case when state='CANCELLED' then state else p_state end where id=p_order and subscription_id=p_sub and customer_id=p_customer;
 return found;
end $$;
create function public.stripe_recurring_paid(p_event text,p_sub text,p_customer text,p_invoice text,p_intent text,p_price text,p_amount int,p_start timestamptz,p_end timestamptz,p_paid_at timestamptz) returns boolean language plpgsql security definer set search_path='' as $$
declare s public.stripe_subscriptions%rowtype; m date; old public.stripe_recurring_periods%rowtype;
begin
 if not hh_private.production_mode() or p_event !~ '^evt_[A-Za-z0-9]+$' or p_invoice !~ '^in_[A-Za-z0-9]+$' or p_intent !~ '^pi_[A-Za-z0-9]+$' or p_paid_at is null or not isfinite(p_paid_at) or p_paid_at>now()+interval '5 minutes' then raise exception 'Invalid paid facts';end if;
 select * into s from public.stripe_subscriptions where subscription_id=p_sub and customer_id=p_customer for update;
 if not found then return false;end if;
 m:=date_trunc('month',p_start at time zone 'Asia/Kuala_Lumpur')::date;
 if p_amount is distinct from s.amount_sen or p_price is distinct from s.price_id or m<s.first_month or p_start is distinct from (m::timestamp at time zone 'UTC') or p_end is distinct from ((m+interval '1 month') at time zone 'UTC') then raise exception 'Invoice mismatch';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_intent,0));
 select * into old from public.stripe_recurring_periods where reservation_id=s.id and billing_month=m;
 if found then
 if old.invoice_id<>p_invoice or old.payment_intent_id<>p_intent then raise exception 'Duplicate invoice for period';end if;
 return true;
 end if;
 insert into hh_private.stripe_events(id,kind) values(p_event,'RECURRING_PAID') on conflict do nothing;
 if not found then return true;end if;
 insert into public.stripe_recurring_periods(reservation_id,billing_month,invoice_id,payment_intent_id,amount_sen,paid_at,state)
 values(s.id,m,p_invoice,p_intent,p_amount,p_paid_at,case when exists(select 1 from hh_private.stripe_risk where payment_intent_id=p_intent) or not hh_private.active_student(s.student_id) then 'REVIEW' else 'PAID' end);
 return true;
end $$;
-- Existing trusted risk RPC already persists pre-invoice events. A trigger
-- ensures subsequent refund/dispute invalidates the corresponding paid period.
create function hh_private.recurring_risk() returns trigger language plpgsql security definer set search_path='' as $$
begin update public.stripe_recurring_periods set state='REVIEW' where payment_intent_id=new.payment_intent_id;return new;end $$;
revoke all on function hh_private.recurring_risk() from public,anon,authenticated;
create trigger recurring_risk after insert on hh_private.stripe_risk for each row execute function hh_private.recurring_risk();
create or replace function hh_private.stripe_paid_at(p_student uuid,p_class uuid,p_time timestamptz) returns boolean language sql stable security definer set search_path='' as $$
 select hh_private.production_mode() and hh_private.active_student(p_student) and exists(
 select 1 from public.breaking_barriers_placements b join public.classes c on c.id=b.class_id join public.membership_plans m on m.programme_slug=c.programme_slug and m.kind='MONTHLY'
 where b.student_id=p_student and c.id=p_class and c.programme_slug='special-breaking-barriers-2027' and (
 exists(select 1 from public.stripe_orders o where o.student_id=p_student and o.plan_id=m.id and o.state='PAID' and o.paid_at<=now() and p_time>=o.billing_month::timestamp at time zone 'Asia/Kuala_Lumpur' and p_time<(o.billing_month+interval '1 month') at time zone 'Asia/Kuala_Lumpur')
 or exists(select 1 from public.stripe_subscriptions s join public.stripe_recurring_periods p on p.reservation_id=s.id where s.student_id=p_student and s.plan_id=m.id and p.state='PAID' and p.paid_at<=now() and p_time>=p.billing_month::timestamp at time zone 'Asia/Kuala_Lumpur' and p_time<(p.billing_month+interval '1 month') at time zone 'Asia/Kuala_Lumpur')))
$$;
revoke all on function public.stripe_recurring_reserve(uuid,int,text),public.stripe_recurring_bind(uuid,text),public.stripe_recurring_complete(uuid,text,text,text,text),public.stripe_recurring_sync(uuid,text,text,text),public.stripe_recurring_paid(text,text,text,text,text,text,int,timestamptz,timestamptz,timestamptz) from public,anon,authenticated;
do $$begin if exists(select 1 from pg_roles where rolname='service_role') then
 grant execute on function public.stripe_recurring_reserve(uuid,int,text),public.stripe_recurring_bind(uuid,text),public.stripe_recurring_complete(uuid,text,text,text,text),public.stripe_recurring_sync(uuid,text,text,text),public.stripe_recurring_paid(text,text,text,text,text,text,int,timestamptz,timestamptz,timestamptz) to service_role;
 grant select on public.stripe_subscriptions,public.stripe_recurring_periods to service_role;
end if;end$$;
commit;
