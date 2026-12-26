-- Batch 14: private in-app inbox and read-only aggregate reporting.
begin;
create table hh_private.reporting_gate(singleton boolean primary key default true check(singleton),enabled boolean not null default false);
insert into hh_private.reporting_gate default values;
alter table hh_private.reporting_gate enable row level security;
revoke all on hh_private.reporting_gate from public,anon,authenticated;
create function hh_private.inbox_open() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select enabled from hh_private.reporting_gate where singleton),false) and exists(
 select 1 from public.profiles p join auth.users u on u.id=p.id where p.id=auth.uid() and p.account_status='ACTIVE' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false))
$$;
create table public.notifications(
 id uuid primary key default gen_random_uuid(), recipient_id uuid not null references public.profiles(id) on delete cascade,
 kind text not null check(kind in ('ACCOUNT','PAYMENT','CLASS','ASSESSMENT','CERTIFICATE','EVENT','LAB','REMINDER')),
 message text not null check(char_length(message) between 1 and 200),
 dedupe_key text not null, created_at timestamptz not null default now(), read_at timestamptz,
 unique(recipient_id,dedupe_key)
);
create index notification_inbox_idx on public.notifications(recipient_id,created_at desc,id);
create table public.notification_preferences(recipient_id uuid primary key references public.profiles(id) on delete cascade, reminders boolean not null default true);
alter table public.notifications enable row level security;
alter table public.notification_preferences enable row level security;
revoke all on public.notifications,public.notification_preferences from public,anon,authenticated;
grant select on public.notifications,public.notification_preferences to authenticated;
revoke all on function hh_private.inbox_open() from public,anon,authenticated;
grant execute on function hh_private.inbox_open() to authenticated;
create policy notification_own on public.notifications for select to authenticated using(recipient_id=(select auth.uid()) and (select hh_private.inbox_open()));
create policy preference_own on public.notification_preferences for select to authenticated using(recipient_id=(select auth.uid()) and (select hh_private.inbox_open()));
create function hh_private.enqueue_notice(p_recipient uuid,p_kind text,p_message text,p_key text) returns void
language sql security definer set search_path='' as $$
 insert into public.notifications(recipient_id,kind,message,dedupe_key)
 select p_recipient,p_kind,p_message,p_key where (select enabled from hh_private.reporting_gate where singleton)
 and exists(select 1 from public.profiles p where p.id=p_recipient and p.account_status='ACTIVE')
 and (p_kind<>'REMINDER' or coalesce((select reminders from public.notification_preferences where recipient_id=p_recipient),true))
 on conflict(recipient_id,dedupe_key) do nothing
$$;
revoke all on function hh_private.enqueue_notice(uuid,text,text,text) from public,anon,authenticated;
create function hh_private.notice_trigger() returns trigger language plpgsql security definer set search_path='' as $$
declare recipient uuid; msg text; key text; kind text;
begin
 case tg_table_name
 when 'learner_admissions' then recipient:=new.student_id;kind:='ACCOUNT';msg:='Your learning admission has been approved.';key:='admission:'||new.student_id;
 when 'invoices' then
 if tg_op='UPDATE' then if old.status=new.status then return new; end if; end if;
 recipient:=new.student_id;kind:='PAYMENT';msg:=case new.status when 'PAID' then 'Your QA payment has been verified.' when 'PENDING_VERIFICATION' then 'Your receipt is pending review.' when 'REJECTED' then 'Your receipt was rejected. Check billing for next steps.' else 'Your invoice status has changed.' end;key:='invoice:'||new.id||':'||new.status;
 when 'manual_payment_records' then
 if tg_op='UPDATE' then if old.voided_at is not distinct from new.voided_at then return new;end if;end if;
 recipient:=new.student_id;kind:='PAYMENT';msg:=case when new.voided_at is null then 'A verified manual payment has been recorded.' else 'A manual payment record has been corrected.' end;key:='manual-payment:'||new.id||':'||case when new.voided_at is null then 'recorded' else 'voided' end;
 when 'payment_receipts' then
 if old.status=new.status then return new;end if;
 select student_id into recipient from public.invoices where id=new.invoice_id;
 kind:='PAYMENT';msg:=case new.status when 'SUBMITTED' then 'A receipt was submitted for verification.' when 'APPROVED' then 'Your receipt was approved.' when 'REJECTED' then 'Your receipt was rejected. Check billing.' else 'Your receipt status changed.' end;key:='receipt:'||new.id||':'||new.status;
 when 'enrolments' then recipient:=new.student_id;kind:='CLASS';msg:='You have been enrolled in a class.';key:='enrolment:'||new.id;
 when 'assessment_results' then select student_id into recipient from public.assessment_submissions where id=new.submission_id;kind:='ASSESSMENT';msg:='An assessment result is available.';key:='assessment:'||new.submission_id;
 when 'lab_results' then select student_id into recipient from public.lab_attempts where id=new.attempt_id;kind:='LAB';msg:='Your practical lab review is available.';key:='lab:'||new.attempt_id;
 when 'certificates' then
 if tg_op='UPDATE' then if old.revoked_at is not distinct from new.revoked_at then return new; end if; end if;
 recipient:=new.student_id;kind:='CERTIFICATE';msg:=case when new.revoked_at is null then 'A certificate is available.' else 'Your certificate status has changed.' end;key:='certificate:'||new.id||':'||case when new.revoked_at is null then 'issued' else 'revoked' end;
 when 'event_registrations' then recipient:=new.student_id;kind:='EVENT';msg:='Your event registration is confirmed.';key:='event:'||new.event_id;
 when 'sessions' then
 if old.starts_at=new.starts_at and old.ends_at=new.ends_at and old.cancelled_at is not distinct from new.cancelled_at and old.title=new.title then return new;end if;
 for recipient in select student_id from public.enrolments where class_id=new.class_id loop
 perform hh_private.enqueue_notice(recipient,'CLASS','A class session schedule has changed. Check your calendar.','session:'||new.id||':'||new.revision);
 end loop;return new;
 when 'events' then
 if old.status=new.status then return new;end if;
 for recipient in select student_id from public.event_registrations where event_id=new.id loop
 perform hh_private.enqueue_notice(recipient,'EVENT','An event status has changed. Check the event schedule.','event-status:'||new.id||':'||new.status);
 end loop;return new;
 else return new;
 end case;
 if recipient is not null then perform hh_private.enqueue_notice(recipient,kind,msg,key);end if;
 return new;
end $$;
revoke all on function hh_private.notice_trigger() from public,anon,authenticated;
create trigger notice_admission after insert on public.learner_admissions for each row execute function hh_private.notice_trigger();
create trigger notice_invoice after insert on public.invoices for each row execute function hh_private.notice_trigger();
create trigger notice_manual_payment after insert or update of voided_at on public.manual_payment_records for each row execute function hh_private.notice_trigger();
create trigger notice_receipt after update of status on public.payment_receipts for each row execute function hh_private.notice_trigger();
create trigger notice_enrolment after insert on public.enrolments for each row execute function hh_private.notice_trigger();
create trigger notice_assessment after insert on public.assessment_results for each row execute function hh_private.notice_trigger();
create trigger notice_lab after insert on public.lab_results for each row execute function hh_private.notice_trigger();
create trigger notice_certificate after insert or update of revoked_at on public.certificates for each row execute function hh_private.notice_trigger();
create trigger notice_event_registration after insert on public.event_registrations for each row execute function hh_private.notice_trigger();
create trigger notice_schedule after update on public.sessions for each row execute function hh_private.notice_trigger();
create trigger notice_event_status after update of status on public.events for each row execute function hh_private.notice_trigger();
create function hh_private.mark_notice(p_id uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not hh_private.inbox_open() then raise exception 'Access denied';end if;
 update public.notifications set read_at=coalesce(read_at,now()) where id=p_id and recipient_id=auth.uid();
 return found;
end $$;
create function hh_private.set_notice_preferences(p_reminders boolean) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not hh_private.inbox_open() or p_reminders is null then raise exception 'Access denied';end if;
 insert into public.notification_preferences(recipient_id,reminders) values(auth.uid(),p_reminders)
 on conflict(recipient_id) do update set reminders=excluded.reminders;return true;
end $$;
-- A trusted admin can run an idempotent, bounded sweep; no external email delivery.
create function hh_private.sweep_notices() returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if not hh_private.inbox_open() or not hh_private.is_active_administrator() then raise exception 'Access denied';end if;
 with candidates as (
 select e.student_id recipient,'session-reminder:'||s.id||':'||s.revision key,'A class session is coming up within 24 hours.' msg
 from public.sessions s join public.enrolments e on e.class_id=s.class_id where s.cancelled_at is null and s.starts_at>now() and s.starts_at<=now()+interval '24 hours'
 union all
 select r.student_id,'event-reminder:'||e.id,'An event you registered for is coming up within 24 hours.'
 from public.events e join public.event_registrations r on r.event_id=e.id where e.status='PUBLISHED' and e.starts_at>now() and e.starts_at<=now()+interval '24 hours'
 union all
 select m.student_id,'membership-reminder:'||m.id,'A recorded membership period ends within seven days.'
 from public.manual_payment_records m where m.voided_at is null and (m.billing_month+interval '1 month')::date>(now() at time zone 'Asia/Kuala_Lumpur')::date and (m.billing_month+interval '1 month')::date<=(now() at time zone 'Asia/Kuala_Lumpur')::date+7
 ), eligible as (
 select distinct c.recipient,c.key,c.msg from candidates c join public.profiles p on p.id=c.recipient and p.account_status='ACTIVE'
 left join public.notification_preferences pref on pref.recipient_id=c.recipient
 where coalesce(pref.reminders,true) and not exists(select 1 from public.notifications n where n.recipient_id=c.recipient and n.dedupe_key=c.key)
 order by c.recipient,c.key limit 500
 )
 insert into public.notifications(recipient_id,kind,message,dedupe_key) select recipient,'REMINDER',msg,key from eligible on conflict(recipient_id,dedupe_key) do nothing;
 get diagnostics n=row_count;return n;
end $$;
create function public.inbox_open() returns boolean language sql stable security invoker set search_path='' as $$select hh_private.inbox_open()$$;
create function public.mark_notice(p_id uuid) returns boolean language sql security invoker set search_path='' as $$select hh_private.mark_notice(p_id)$$;
create function public.set_notice_preferences(p_reminders boolean) returns boolean language sql security invoker set search_path='' as $$select hh_private.set_notice_preferences(p_reminders)$$;
create function public.sweep_notices() returns integer language sql security invoker set search_path='' as $$select hh_private.sweep_notices()$$;
revoke all on function hh_private.mark_notice(uuid),hh_private.set_notice_preferences(boolean),hh_private.sweep_notices(),public.inbox_open(),public.mark_notice(uuid),public.set_notice_preferences(boolean),public.sweep_notices() from public,anon,authenticated;
grant execute on function hh_private.mark_notice(uuid),hh_private.set_notice_preferences(boolean),hh_private.sweep_notices(),public.inbox_open(),public.mark_notice(uuid),public.set_notice_preferences(boolean),public.sweep_notices() to authenticated;

-- Restricted aggregates. No email, receipt, evidence, flag, or student IDs are returned.
create function hh_private.report_rows(p_start date,p_end date,p_programme text,p_class uuid,p_instructor uuid,p_group text)
returns table(section text,label text,period text,value numeric,denominator numeric)
language plpgsql stable security definer set search_path='' as $$
begin
 if not hh_private.inbox_open() or not hh_private.is_active_administrator() then raise exception 'Access denied';end if;
 if p_start is null or p_end is null or not isfinite(p_start) or not isfinite(p_end) or p_end<=p_start or p_end-p_start>366 or p_start<date '2000-01-01' or p_end>date '2100-01-01' or p_group is null or p_group not in ('day','week','month') or char_length(coalesce(p_programme,''))>100 then raise exception 'Invalid filters';end if;
 return query
 with bounds as (
 select 'current'::text per,p_start a,p_end b union all select 'previous',p_start-(p_end-p_start),p_start
 ), periods as (
 select per,a,b,a::timestamp at time zone 'Asia/Kuala_Lumpur' lo,b::timestamp at time zone 'Asia/Kuala_Lumpur' hi from bounds
 ), cls as (
 select c.id,c.title,c.instructor_id,c.programme_slug from public.classes c where (p_programme is null or c.programme_slug=p_programme) and (p_class is null or c.id=p_class) and (p_instructor is null or c.instructor_id=p_instructor)
 ), marks as (
 select a.status,s.id,s.title,s.starts_at,c.title class_title,c.instructor_id from public.attendance a join public.sessions s on s.id=a.session_id join cls c on c.id=s.class_id where s.cancelled_at is null and s.ends_at<=now()
 ), money as (
 select m.received_on dt,m.programme_name product,m.amount_sen::numeric amount from public.manual_payment_records m join public.membership_plans mp on mp.id=m.plan_id where m.voided_at is null and (p_programme is null or mp.programme_slug=p_programme) and p_class is null and p_instructor is null
 ), qa_money as (
 select (i.paid_at at time zone 'Asia/Kuala_Lumpur')::date dt,i.amount_sen::numeric amount from public.invoices i join public.membership_plans mp on mp.id=i.plan_id where i.status='PAID' and (p_programme is null or mp.programme_slug=p_programme) and p_class is null and p_instructor is null
 ), assessments as (
 select s.submitted_at,s.student_id,r.score,r.passed,c.instructor_id from public.assessment_submissions s join cls c on c.id=s.class_id left join public.assessment_results r on r.submission_id=s.id
 )
 select 'overview'::text,'New enrolled learners'::text,b.per,count(distinct e.student_id)::numeric,null::numeric from periods b left join (public.enrolments e join cls c on c.id=e.class_id) on e.created_at>=b.lo and e.created_at<b.hi group by b.per
 union all select 'overview','Upcoming sessions',b.per,count(s.id)::numeric,null from periods b left join (public.sessions s join cls c on c.id=s.class_id) on s.starts_at>=b.lo and s.starts_at<b.hi and s.starts_at>=now() and s.cancelled_at is null group by b.per
 union all select 'overview','Attendance rate (recorded marks)',b.per,count(*) filter(where m.status in ('PRESENT','LATE'))::numeric,count(m.status)::numeric from periods b left join marks m on m.starts_at>=b.lo and m.starts_at<b.hi group by b.per
 union all select 'overview','Assessment submissions',b.per,count(a.submitted_at)::numeric,null from periods b left join assessments a on a.submitted_at>=b.lo and a.submitted_at<b.hi group by b.per
 union all select 'overview','Assessment review required',b.per,count(*) filter(where a.submitted_at is not null and a.score is null)::numeric,null from periods b left join assessments a on a.submitted_at>=b.lo and a.submitted_at<b.hi group by b.per
 union all select 'overview','Assessment passes',b.per,count(*) filter(where a.passed)::numeric,null from periods b left join assessments a on a.submitted_at>=b.lo and a.submitted_at<b.hi group by b.per
 union all select 'overview','Assessment failures',b.per,count(*) filter(where a.passed=false)::numeric,null from periods b left join assessments a on a.submitted_at>=b.lo and a.submitted_at<b.hi group by b.per
 union all select 'overview','Average assessment score',b.per,sum(a.score)::numeric,count(a.score)::numeric from periods b left join assessments a on a.submitted_at>=b.lo and a.submitted_at<b.hi group by b.per
 union all select 'overview','Lab participants',b.per,count(distinct l.student_id)::numeric,null from periods b left join (public.lab_attempts l join cls c on c.id=l.class_id) on l.created_at>=b.lo and l.created_at<b.hi group by b.per
 union all select 'overview','Completed lab attempts',b.per,count(r.attempt_id)::numeric,null from periods b left join (public.lab_results r join public.lab_attempts l on l.id=r.attempt_id join cls c on c.id=l.class_id) on r.reviewed_at>=b.lo and r.reviewed_at<b.hi and r.outcome='COMPLETED' group by b.per
 union all select 'overview','CTF participants',b.per,count(distinct r.student_id)::numeric,null from periods b left join (public.event_registrations r join public.events e on e.id=r.event_id join cls c on c.id=e.class_id) on r.registered_at>=b.lo and r.registered_at<b.hi and e.kind='CTF' and e.status='PUBLISHED' group by b.per
 union all select 'overview','Certificates issued (not revoked)',b.per,count(k.id)::numeric,null from periods b left join (public.certificates k join cls c on c.id=k.class_id) on k.issued_at>=b.lo and k.issued_at<b.hi and k.revoked_at is null group by b.per
 union all select 'revenue','Verified manual receipts (sen)',b.per,case when p_class is not null or p_instructor is not null then null else coalesce(sum(m.amount),0) end,null from periods b left join money m on m.dt>=b.a and m.dt<b.b group by b.per
 union all select 'revenue','QA receipts only (sen)',b.per,case when p_class is not null or p_instructor is not null then null else coalesce(sum(m.amount),0) end,null from periods b left join qa_money m on m.dt>=b.a and m.dt<b.b group by b.per
 union all select 'revenue_by_date',date_trunc(p_group,m.dt::timestamp)::date::text,b.per,sum(m.amount),null from periods b join money m on m.dt>=b.a and m.dt<b.b group by b.per,date_trunc(p_group,m.dt::timestamp)
 union all select 'revenue_by_product',m.product,b.per,sum(m.amount),null from periods b join money m on m.dt>=b.a and m.dt<b.b group by b.per,m.product
 union all select 'attendance',m.class_title||' / '||m.title||' / '||(m.starts_at at time zone 'Asia/Kuala_Lumpur')::date,b.per,count(*) filter(where m.status in ('PRESENT','LATE'))::numeric,count(*)::numeric from periods b join marks m on m.starts_at>=b.lo and m.starts_at<b.hi group by b.per,m.id,m.title,m.class_title,m.starts_at
 union all select 'progress',case when p.progress_percent=100 then '100%' when p.progress_percent>=75 then '75–99%' when p.progress_percent>=50 then '50–74%' when p.progress_percent>=25 then '25–49%' else '0–24%' end,'current',count(*)::numeric,null from public.latest_learning_progress p join cls c on c.id=p.class_id where p.recorded_at >= p_start::timestamp at time zone 'Asia/Kuala_Lumpur' and p.recorded_at < p_end::timestamp at time zone 'Asia/Kuala_Lumpur' group by 2
 union all select 'workload',coalesce(p.display_name,'Assigned tutor'),b.per,count(*)::numeric,null from periods b join assessments a on a.submitted_at>=b.lo and a.submitted_at<b.hi and a.score is null left join public.profiles p on p.id=a.instructor_id group by b.per,a.instructor_id,p.display_name
 union all select 'payment_status',i.status,b.per,count(*)::numeric,null from periods b join public.invoices i on i.created_at>=b.lo and i.created_at<b.hi join public.membership_plans mp on mp.id=i.plan_id where (p_programme is null or mp.programme_slug=p_programme) and p_class is null and p_instructor is null group by b.per,i.status
 union all select 'memberships','Active recorded members','current',case when p_class is not null or p_instructor is not null then null else count(distinct m.student_id)::numeric end,null from public.manual_payment_records m join public.membership_plans mp on mp.id=m.plan_id where m.voided_at is null and m.billing_month<= (now() at time zone 'Asia/Kuala_Lumpur')::date and (m.billing_month+interval '1 month')::date>(now() at time zone 'Asia/Kuala_Lumpur')::date and (p_programme is null or mp.programme_slug=p_programme)
 union all select 'memberships','Renewals due within seven days','current',case when p_class is not null or p_instructor is not null then null else count(distinct m.student_id)::numeric end,null from public.manual_payment_records m join public.membership_plans mp on mp.id=m.plan_id where m.voided_at is null and (m.billing_month+interval '1 month')::date>(now() at time zone 'Asia/Kuala_Lumpur')::date and (m.billing_month+interval '1 month')::date<=(now() at time zone 'Asia/Kuala_Lumpur')::date+7 and (p_programme is null or mp.programme_slug=p_programme) and not exists(select 1 from public.manual_payment_records n where n.student_id=m.student_id and n.plan_id=m.plan_id and n.voided_at is null and n.billing_month=(m.billing_month+interval '1 month')::date)
 order by 1,2,3 limit 5001;
end $$;
create function public.report_rows(p_start date,p_end date,p_programme text,p_class uuid,p_instructor uuid,p_group text)
returns jsonb
language sql stable security invoker set search_path='' as $$select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) from hh_private.report_rows(p_start,p_end,p_programme,p_class,p_instructor,p_group) r$$;
revoke all on function hh_private.report_rows(date,date,text,uuid,uuid,text),public.report_rows(date,date,text,uuid,uuid,text) from public,anon,authenticated;
grant execute on function hh_private.report_rows(date,date,text,uuid,uuid,text),public.report_rows(date,date,text,uuid,uuid,text) to authenticated;
commit;
