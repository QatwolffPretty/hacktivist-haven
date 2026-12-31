-- Breaking Barriers: charge on the 24th for the following calendar month.
CREATE OR REPLACE FUNCTION public.stripe_recurring_reserve(p_student uuid, p_amount integer, p_price text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.stripe_subscriptions%rowtype; plan uuid; m date:=greatest((date_trunc('month',now() at time zone 'Asia/Kuala_Lumpur')+interval '1 month')::date,date '2027-02-01');
begin
 -- A billing month is collected on the previous month's 24th at 08:00 MYT.
 if ((m-interval '1 month'+interval '23 days') at time zone 'UTC') <= now()+interval '1 hour' then
   m:=(m+interval '1 month')::date;
 end if;
 if not hh_private.stripe_open() or not coalesce((select enabled from hh_private.stripe_recurring_control where singleton),false) or not hh_private.active_student(p_student) then raise exception 'Unavailable';end if;
 perform 1 from public.learner_admissions where student_id=p_student for update;
 if not exists(select 1 from public.breaking_barriers_placements b join public.classes c on c.id=b.class_id where b.student_id=p_student and c.programme_slug='special-breaking-barriers-2027') then raise exception 'Placement required';end if;
 select id into plan from public.membership_plans where programme_slug='special-breaking-barriers-2027' and kind='MONTHLY' and price_sen=p_amount for share;
 if plan is null or p_price is distinct from 'price_1UquEC3W3WRtjrtj2Z8OOjto' then raise exception 'Catalogue mismatch';end if;
 -- An already-paid future month must not be charged again. The manual record and guest
 -- record checks are deliberately independent of cohort access.
 if exists(select 1 from public.manual_transfer_evidence e join auth.users u on u.id=p_student where e.student_email=lower(u.email) and e.billing_month>=m and e.amount_sen=p_amount and lower(e.programme) like '%breaking barriers%') then raise exception 'Existing recorded transfer';end if;
 if exists(select 1 from public.stripe_orders where student_id=p_student and plan_id=plan and billing_month>=m and state not in ('EXPIRED','FAILED')) or exists(select 1 from public.manual_payment_records where student_id=p_student and plan_id=plan and billing_month>=m and voided_at is null) then raise exception 'Existing payment';end if;
 select * into s from public.stripe_subscriptions where student_id=p_student and plan_id=plan for update;
 if not found then insert into public.stripe_subscriptions(student_id,plan_id,first_month,amount_sen,price_id) values(p_student,plan,m,p_amount,p_price) returning * into s;
 elsif s.state<>'RESERVED' or s.first_month<>m or s.amount_sen<>p_amount or s.price_id<>p_price or s.created_at<now()-interval '20 hours' then raise exception 'Existing subscription requires review';end if;
 return to_jsonb(s);
end $function$;

CREATE OR REPLACE FUNCTION public.stripe_recurring_paid(p_event text, p_sub text, p_customer text, p_invoice text, p_intent text, p_price text, p_amount integer, p_start timestamp with time zone, p_end timestamp with time zone, p_paid_at timestamp with time zone)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.stripe_subscriptions%rowtype; m date; old public.stripe_recurring_periods%rowtype;
begin
 if not hh_private.production_mode() or p_event !~ '^evt_[A-Za-z0-9]+$' or p_invoice !~ '^in_[A-Za-z0-9]+$' or p_intent !~ '^pi_[A-Za-z0-9]+$' or p_paid_at is null or not isfinite(p_paid_at) or p_paid_at>now()+interval '5 minutes' then raise exception 'Invalid paid facts';end if;
 select * into s from public.stripe_subscriptions where subscription_id=p_sub and customer_id=p_customer for update;
 if not found then return false;end if;
 m:=date_trunc('month',p_start at time zone 'Asia/Kuala_Lumpur')::date;
 -- New subscriptions bill on the 24th for the following calendar month.
 -- Preserve validation of legacy first-of-month subscriptions.
 if p_start = ((m+interval '23 days') at time zone 'UTC') and p_end = ((m+interval '1 month 23 days') at time zone 'UTC') then
   m:=(m+interval '1 month')::date;
 elsif p_start is distinct from (m::timestamp at time zone 'UTC') or p_end is distinct from ((m+interval '1 month') at time zone 'UTC') then
   raise exception 'Invoice period mismatch';
 end if;
 if p_amount is distinct from s.amount_sen or p_price is distinct from s.price_id or m<s.first_month then raise exception 'Invoice mismatch';end if;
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
end $function$;

CREATE OR REPLACE FUNCTION public.stripe_reserve(p_student uuid, p_month date, p_amount integer, p_price text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o public.stripe_orders%rowtype; plan uuid; current_month date:=date_trunc('month',now() at time zone 'Asia/Kuala_Lumpur')::date;
begin
 if not hh_private.stripe_open() or not hh_private.active_student(p_student) then raise exception 'Checkout unavailable' using errcode='42501';end if;
 if p_month is null or not isfinite(p_month) or extract(day from p_month)<>1 or p_month<greatest(current_month,date '2027-01-01') or p_month>(current_month+interval '1 month')::date then raise exception 'Invalid month';end if;
 perform 1 from public.learner_admissions where student_id=p_student for update;
 if not exists(select 1 from public.breaking_barriers_placements b join public.classes c on c.id=b.class_id where b.student_id=p_student and c.programme_slug='special-breaking-barriers-2027') then raise exception 'Placement required';end if;
 select m.id into plan from public.membership_plans m join public.programmes p on p.slug=m.programme_slug where p.slug='special-breaking-barriers-2027' and m.kind='MONTHLY' and m.price_sen=p_amount for share of m,p;
 if plan is null or p_price is distinct from 'price_1UquDM3W3WRtjrtjXVu5odRh' then raise exception 'Catalogue mismatch';end if;
 if exists(select 1 from public.manual_payment_records where student_id=p_student and plan_id=plan and billing_month=p_month and voided_at is null)
 or exists(select 1 from public.manual_transfer_evidence e join auth.users u on u.id=p_student where e.student_email=lower(u.email) and e.billing_month=p_month and e.amount_sen=p_amount and lower(e.programme) like '%breaking barriers%')
 or (p_month=date '2027-01-01' and exists(select 1 from public.stripe_guest_orders g join auth.users u on u.id=p_student where g.programme_slug='special-breaking-barriers-2027' and g.kind='MONTHLY' and g.state='PAID' and (g.claimed_by=p_student or (g.claimed_by is null and g.buyer_email=lower(u.email))))) then raise exception 'External payment recorded';end if;
 select * into o from public.stripe_orders where student_id=p_student and plan_id=plan and billing_month=p_month for update;
 if not found then
  insert into public.stripe_orders(student_id,plan_id,billing_month,amount_sen,price_id) values(p_student,plan,p_month,p_amount,p_price) returning * into o;
 elsif o.state<>'RESERVED' or o.amount_sen<>p_amount or o.price_id<>p_price or (o.session_id is null and o.created_at<now()-interval '20 hours') then raise exception 'Existing payment requires reconciliation';end if;
 return to_jsonb(o);
end $function$;
