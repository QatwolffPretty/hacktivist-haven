-- Batch 13: private, class-scoped events and jeopardy-style CTF. No execution runtime.
begin;
create table hh_private.event_gate(singleton boolean primary key default true check(singleton),enabled boolean not null default false);
insert into hh_private.event_gate default values;
alter table hh_private.event_gate enable row level security;
revoke all on hh_private.event_gate from public,anon,authenticated;
create function hh_private.events_open() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and not hh_private.manual_reconciliation_open() and coalesce((select enabled from hh_private.event_gate where singleton),false)
$$;
create table public.events(
 id uuid primary key default gen_random_uuid(),class_id uuid not null references public.classes(id),
 title text not null check(char_length(btrim(title)) between 1 and 150),description text not null check(char_length(btrim(description)) between 1 and 4000),
 kind text not null check(kind in ('WORKSHOP','HACKATHON','CTF')), participation text not null check(participation in ('SOLO','TEAM')),
 starts_at timestamptz not null,ends_at timestamptz not null,registration_closes_at timestamptz not null,
 capacity int not null check(capacity between 1 and 500),team_limit int not null check(team_limit between 1 and 5),
 status text not null default 'DRAFT' check(status in ('DRAFT','PUBLISHED','CANCELLED')),
 created_by uuid not null references public.profiles(id),created_at timestamptz not null default now(),
 check(isfinite(starts_at) and isfinite(ends_at) and isfinite(registration_closes_at) and registration_closes_at<=starts_at and starts_at<ends_at),
 check((participation='SOLO' and team_limit=1) or (participation='TEAM' and team_limit>=2))
);
create table public.ctf_entries(
 id uuid primary key default gen_random_uuid(),event_id uuid not null references public.events(id),
 alias text not null check(char_length(btrim(alias)) between 1 and 40),
 created_by uuid not null references public.profiles(id),created_at timestamptz not null default now(),unique(id,event_id)
);
create unique index ctf_alias_unique on public.ctf_entries(event_id,lower(alias));
create table public.event_registrations(
 event_id uuid not null references public.events(id),student_id uuid not null references public.profiles(id),entry_id uuid not null,
 registered_at timestamptz not null default now(),primary key(event_id,student_id),foreign key(entry_id,event_id) references public.ctf_entries(id,event_id)
);
create index registrations_entry_idx on public.event_registrations(entry_id);
create table public.challenges(
 id uuid primary key default gen_random_uuid(),event_id uuid not null references public.events(id),
 title text not null check(char_length(btrim(title)) between 1 and 150),description text not null check(char_length(btrim(description)) between 1 and 8000),
 category text not null check(category in ('FORENSICS','CRYPTOGRAPHY','NETWORKING','WEB_SECURITY','GENERAL')),
 points int not null check(points between 1 and 1000),hint_penalty int not null check(hint_penalty between 0 and points),has_hint boolean not null,
 created_at timestamptz not null default now(),unique(id,event_id)
);
create table hh_private.challenge_keys(
 challenge_id uuid primary key references public.challenges(id),salt uuid not null,digest bytea not null,hint text not null check(char_length(hint)<=2000)
);
create table hh_private.ctf_attempts(
 id uuid primary key,event_id uuid not null,challenge_id uuid not null,entry_id uuid not null,student_id uuid not null references public.profiles(id),
 outcome text not null check(outcome in ('CORRECT','INCORRECT','ALREADY_SOLVED')),created_at timestamptz not null default now(),
 foreign key(challenge_id,event_id) references public.challenges(id,event_id),foreign key(entry_id,event_id) references public.ctf_entries(id,event_id)
);
create index ctf_attempts_throttle on hh_private.ctf_attempts(student_id,created_at desc);
create table hh_private.ctf_hints(
 challenge_id uuid not null,entry_id uuid not null,event_id uuid not null,unlocked_by uuid not null references public.profiles(id),unlocked_at timestamptz not null default now(),
 primary key(challenge_id,entry_id),foreign key(challenge_id,event_id) references public.challenges(id,event_id),foreign key(entry_id,event_id) references public.ctf_entries(id,event_id)
);
create table hh_private.ctf_solves(
 challenge_id uuid not null,entry_id uuid not null,event_id uuid not null,solved_by uuid not null references public.profiles(id),points_awarded int not null check(points_awarded>=0),solved_at timestamptz not null default now(),
 primary key(challenge_id,entry_id),foreign key(challenge_id,event_id) references public.challenges(id,event_id),foreign key(entry_id,event_id) references public.ctf_entries(id,event_id)
);
create index ctf_solves_event_idx on hh_private.ctf_solves(event_id,entry_id);
create table public.event_audit(
 id uuid primary key default gen_random_uuid(),event_id uuid not null references public.events(id),actor_id uuid not null references public.profiles(id),event text not null,created_at timestamptz not null default now()
);
create index events_class_idx on public.events(class_id,starts_at);
create index challenges_event_idx on public.challenges(event_id);
create index event_audit_event_idx on public.event_audit(event_id,created_at);
create function hh_private.manage_event(p_event uuid) returns boolean language sql stable security definer set search_path='' as $$
 select hh_private.events_open() and exists(select 1 from public.events e where e.id=p_event and hh_private.can_manage_learning_class(e.class_id))
$$;
create function hh_private.event_eligible(p_event uuid) returns boolean language sql stable security definer set search_path='' as $$
 select hh_private.events_open() and hh_private.is_approved_student() and exists(select 1 from public.events e where e.id=p_event and e.status='PUBLISHED' and hh_private.can_study_class(e.class_id))
$$;
create function hh_private.event_entry(p_event uuid) returns uuid language sql stable security definer set search_path='' as $$
 select r.entry_id from public.event_registrations r where r.event_id=p_event and r.student_id=auth.uid() and hh_private.event_eligible(p_event)
$$;
alter table hh_private.challenge_keys enable row level security;
revoke all on hh_private.challenge_keys from public,anon,authenticated;
alter table hh_private.ctf_attempts enable row level security;
revoke all on hh_private.ctf_attempts from public,anon,authenticated;
alter table hh_private.ctf_hints enable row level security;
revoke all on hh_private.ctf_hints from public,anon,authenticated;
alter table hh_private.ctf_solves enable row level security;
revoke all on hh_private.ctf_solves from public,anon,authenticated;
alter table public.events enable row level security;
revoke all on public.events from public,anon,authenticated;
grant select on public.events to authenticated;
alter table public.ctf_entries enable row level security;
revoke all on public.ctf_entries from public,anon,authenticated;
grant select on public.ctf_entries to authenticated;
alter table public.event_registrations enable row level security;
revoke all on public.event_registrations from public,anon,authenticated;
grant select on public.event_registrations to authenticated;
alter table public.challenges enable row level security;
revoke all on public.challenges from public,anon,authenticated;
grant select on public.challenges to authenticated;
alter table public.event_audit enable row level security;
revoke all on public.event_audit from public,anon,authenticated;
grant select on public.event_audit to authenticated;
revoke all on function hh_private.events_open() from public,anon,authenticated;
grant execute on function hh_private.events_open() to authenticated;
revoke all on function hh_private.manage_event(uuid) from public,anon,authenticated;
grant execute on function hh_private.manage_event(uuid) to authenticated;
revoke all on function hh_private.event_eligible(uuid) from public,anon,authenticated;
grant execute on function hh_private.event_eligible(uuid) to authenticated;
revoke all on function hh_private.event_entry(uuid) from public,anon,authenticated;
grant execute on function hh_private.event_entry(uuid) to authenticated;
create policy event_read on public.events for select to authenticated using(hh_private.manage_event(id) or hh_private.event_eligible(id));
create policy entry_read on public.ctf_entries for select to authenticated using(hh_private.manage_event(event_id) or id=hh_private.event_entry(event_id));
create policy registration_read on public.event_registrations for select to authenticated using(hh_private.manage_event(event_id) or (student_id=auth.uid() and entry_id=hh_private.event_entry(event_id)));
create policy challenge_read on public.challenges for select to authenticated using(hh_private.manage_event(event_id) or (hh_private.event_entry(event_id) is not null and exists(select 1 from public.events e where e.id=event_id and e.starts_at<=now())));
create policy event_audit_read on public.event_audit for select to authenticated using(hh_private.manage_event(event_id));
create function hh_private.save_event(p_id uuid,p_class uuid,p_title text,p_description text,p_kind text,p_participation text,p_start timestamptz,p_end timestamptz,p_close timestamptz,p_capacity int,p_team_limit int) returns uuid language plpgsql security definer set search_path='' as $$
declare e public.events%rowtype;
begin
 if not hh_private.events_open() or not hh_private.can_manage_learning_class(p_class) then raise exception 'Denied' using errcode='42501';end if;
 if p_start<=now() or p_close<=now() then raise exception 'Future dates required';end if;
 if p_id is null then
  insert into public.events(class_id,title,description,kind,participation,starts_at,ends_at,registration_closes_at,capacity,team_limit,created_by)
  values(p_class,btrim(p_title),btrim(p_description),p_kind,p_participation,p_start,p_end,p_close,p_capacity,p_team_limit,auth.uid()) returning * into e;
 else
  select * into e from public.events where id=p_id for update;
  if not found or e.class_id<>p_class or e.status<>'DRAFT' then raise exception 'Draft only';end if;
  if e.kind<>p_kind and exists(select 1 from public.challenges where event_id=e.id) then raise exception 'Challenge set exists';end if;
  update public.events set title=btrim(p_title),description=btrim(p_description),kind=p_kind,participation=p_participation,starts_at=p_start,ends_at=p_end,registration_closes_at=p_close,capacity=p_capacity,team_limit=p_team_limit where id=e.id;
 end if;
 insert into public.event_audit(event_id,actor_id,event) values(e.id,auth.uid(),case when p_id is null then 'CREATED' else 'DRAFT_UPDATED' end);return e.id;
end $$;
create function hh_private.event_transition(p_event uuid,p_state text) returns boolean language plpgsql security definer set search_path='' as $$
declare e public.events%rowtype;
begin
 select * into e from public.events where id=p_event for update;
 if not found or not hh_private.manage_event(e.id) then raise exception 'Denied' using errcode='42501';end if;
 if p_state not in ('PUBLISHED','CANCELLED') or p_state is null then raise exception 'Invalid state';end if;
 if e.status=p_state then return true;end if;
 if e.status='CANCELLED' or (p_state='PUBLISHED' and (e.status<>'DRAFT' or e.registration_closes_at<=now() or (e.kind='CTF' and not exists(select 1 from public.challenges where event_id=e.id)))) then raise exception 'Invalid transition';end if;
 update public.events set status=p_state where id=e.id;
 insert into public.event_audit(event_id,actor_id,event) values(e.id,auth.uid(),p_state);return true;
end $$;
create function hh_private.create_challenge(p_event uuid,p_title text,p_description text,p_category text,p_points int,p_penalty int,p_hint text,p_flag text) returns uuid language plpgsql security definer set search_path='' as $$
declare e public.events%rowtype;c uuid;s uuid:=gen_random_uuid();
begin
 select * into e from public.events where id=p_event for update;
 if not found or not hh_private.manage_event(e.id) or e.status<>'DRAFT' or e.kind not in ('CTF','HACKATHON') then raise exception 'Denied' using errcode='42501';end if;
 if p_flag is null or char_length(btrim(p_flag)) not between 8 and 256 or p_hint is null or char_length(p_hint)>2000 or (btrim(p_hint)='' and p_penalty<>0) then raise exception 'Invalid key or hint';end if;
 insert into public.challenges(event_id,title,description,category,points,hint_penalty,has_hint) values(e.id,btrim(p_title),btrim(p_description),p_category,p_points,p_penalty,btrim(p_hint)<>'') returning id into c;
 insert into hh_private.challenge_keys values(c,s,sha256(convert_to(s::text||':'||btrim(p_flag),'UTF8')),btrim(p_hint));
 insert into public.event_audit(event_id,actor_id,event) values(e.id,auth.uid(),'CHALLENGE_CREATED');return c;
end $$;
create function hh_private.register_event(p_event uuid,p_alias text,p_join uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare e public.events%rowtype;entry uuid;
begin
 select * into e from public.events where id=p_event for update;
 if not found or not hh_private.event_eligible(e.id) then raise exception 'Denied' using errcode='42501';end if;
 select entry_id into entry from public.event_registrations where event_id=e.id and student_id=auth.uid();
 if found then return entry;end if;
 if e.registration_closes_at<=now() or (select count(*) from public.event_registrations where event_id=e.id)>=e.capacity then raise exception 'Registration closed or full';end if;
 if p_join is not null then
  if e.participation<>'TEAM' or not exists(select 1 from public.ctf_entries where id=p_join and event_id=e.id) or (select count(*) from public.event_registrations where entry_id=p_join)>=e.team_limit then raise exception 'Team unavailable';end if;
  entry=p_join;
 else
  if p_alias is null or char_length(btrim(p_alias)) not between 1 and 40 then raise exception 'Alias required';end if;
  insert into public.ctf_entries(event_id,alias,created_by) values(e.id,btrim(p_alias),auth.uid()) returning id into entry;
 end if;
 insert into public.event_registrations(event_id,student_id,entry_id) values(e.id,auth.uid(),entry);
 insert into public.event_audit(event_id,actor_id,event) values(e.id,auth.uid(),'REGISTERED');return entry;
end $$;
create function hh_private.unlock_ctf_hint(p_challenge uuid) returns text language plpgsql security definer set search_path='' as $$
declare c public.challenges%rowtype;e public.events%rowtype;entry uuid;h text;
begin
 select * into c from public.challenges where id=p_challenge;
 if not found then raise exception 'Unavailable';end if;
 select * into e from public.events where id=c.event_id for update;
 entry=hh_private.event_entry(e.id);
 if entry is null or e.starts_at>now() or e.ends_at<=now() or not c.has_hint then raise exception 'Denied' using errcode='42501';end if;
 if exists(select 1 from hh_private.ctf_solves where challenge_id=c.id and entry_id=entry) and not exists(select 1 from hh_private.ctf_hints where challenge_id=c.id and entry_id=entry) then raise exception 'Already solved';end if;
 insert into hh_private.ctf_hints(challenge_id,entry_id,event_id,unlocked_by) values(c.id,entry,e.id,auth.uid()) on conflict do nothing;
 select hint into h from hh_private.challenge_keys where challenge_id=c.id;return h;
end $$;
create function hh_private.submit_ctf_flag(p_request uuid,p_challenge uuid,p_flag text) returns text language plpgsql security definer set search_path='' as $$
declare c public.challenges%rowtype;e public.events%rowtype;entry uuid;a hh_private.ctf_attempts%rowtype; result text;score int;
begin
 select * into c from public.challenges where id=p_challenge;
 if not found then raise exception 'Unavailable';end if;
 select * into e from public.events where id=c.event_id for update;
 entry=hh_private.event_entry(e.id);
 if entry is null or e.starts_at>now() or e.ends_at<=now() or p_request is null or p_flag is null or char_length(btrim(p_flag)) not between 1 and 256 then raise exception 'Denied' using errcode='42501';end if;
 select * into a from hh_private.ctf_attempts where id=p_request;
 if found then
  if a.student_id=auth.uid() and a.challenge_id=c.id and a.entry_id=entry then return a.outcome;end if;
  raise exception 'Invalid retry';
 end if;
 -- Cross-event per-user lock serializes the rate limit across concurrent requests.
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,1313));
 if (select count(*) from hh_private.ctf_attempts where student_id=auth.uid() and created_at>now()-interval '1 minute')>=10 or (select count(*) from hh_private.ctf_attempts where challenge_id=c.id and entry_id=entry)>=100 then raise exception 'Attempt limit';end if;
 if exists(select 1 from hh_private.ctf_solves where challenge_id=c.id and entry_id=entry) then result='ALREADY_SOLVED';
 elsif exists(select 1 from hh_private.challenge_keys k where k.challenge_id=c.id and k.digest=sha256(convert_to(k.salt::text||':'||btrim(p_flag),'UTF8'))) then
  score=c.points-case when exists(select 1 from hh_private.ctf_hints where challenge_id=c.id and entry_id=entry) then c.hint_penalty else 0 end;
  insert into hh_private.ctf_solves(challenge_id,entry_id,event_id,solved_by,points_awarded) values(c.id,entry,e.id,auth.uid(),score);result='CORRECT';
 else result='INCORRECT';end if;
 insert into hh_private.ctf_attempts(id,event_id,challenge_id,entry_id,student_id,outcome) values(p_request,e.id,c.id,entry,auth.uid(),result);return result;
end $$;
create function hh_private.ctf_scoreboard(p_event uuid) returns table(alias text,score bigint,solves bigint,last_solve timestamptz) language plpgsql stable security definer set search_path='' as $$
begin
 if not hh_private.manage_event(p_event) and hh_private.event_entry(p_event) is null then raise exception 'Denied' using errcode='42501';end if;
 return query select t.alias,coalesce(sum(s.points_awarded),0),count(s.challenge_id),max(s.solved_at) from public.ctf_entries t left join hh_private.ctf_solves s on s.entry_id=t.id and s.event_id=t.event_id where t.event_id=p_event group by t.id,t.alias order by coalesce(sum(s.points_awarded),0) desc,max(s.solved_at) asc nulls last,lower(t.alias),t.id;
end $$;
create function hh_private.my_ctf_progress(p_event uuid) returns table(challenge_id uuid,solved boolean,points_awarded int,hint_unlocked boolean,hint_text text,attempts bigint) language plpgsql stable security definer set search_path='' as $$
declare entry uuid:=hh_private.event_entry(p_event);
begin
 if entry is null then raise exception 'Denied' using errcode='42501';end if;
 return query select c.id,s.challenge_id is not null,coalesce(s.points_awarded,0),h.challenge_id is not null,case when h.challenge_id is not null then k.hint else '' end,(select count(*) from hh_private.ctf_attempts a where a.challenge_id=c.id and a.entry_id=entry)
 from public.challenges c join public.events e on e.id=c.event_id join hh_private.challenge_keys k on k.challenge_id=c.id left join hh_private.ctf_solves s on s.challenge_id=c.id and s.entry_id=entry left join hh_private.ctf_hints h on h.challenge_id=c.id and h.entry_id=entry
 where c.event_id=p_event and e.starts_at<=now();
end $$;
revoke all on function hh_private.events_open() from public,anon,authenticated;
grant execute on function hh_private.events_open() to authenticated;
create function public.events_open() returns boolean language sql security invoker set search_path='' as $$ select hh_private.events_open() $$;
revoke all on function public.events_open() from public,anon,authenticated;
grant execute on function public.events_open() to authenticated;
revoke all on function hh_private.save_event(uuid,uuid,text,text,text,text,timestamptz,timestamptz,timestamptz,int,int) from public,anon,authenticated;
grant execute on function hh_private.save_event(uuid,uuid,text,text,text,text,timestamptz,timestamptz,timestamptz,int,int) to authenticated;
create function public.save_event(p_id uuid,p_class uuid,p_title text,p_description text,p_kind text,p_participation text,p_start timestamptz,p_end timestamptz,p_close timestamptz,p_capacity int,p_team_limit int) returns uuid language sql security invoker set search_path='' as $$ select hh_private.save_event(p_id,p_class,p_title,p_description,p_kind,p_participation,p_start,p_end,p_close,p_capacity,p_team_limit) $$;
revoke all on function public.save_event(uuid,uuid,text,text,text,text,timestamptz,timestamptz,timestamptz,int,int) from public,anon,authenticated;
grant execute on function public.save_event(uuid,uuid,text,text,text,text,timestamptz,timestamptz,timestamptz,int,int) to authenticated;
revoke all on function hh_private.event_transition(uuid,text) from public,anon,authenticated;
grant execute on function hh_private.event_transition(uuid,text) to authenticated;
create function public.event_transition(p_event uuid,p_state text) returns boolean language sql security invoker set search_path='' as $$ select hh_private.event_transition(p_event,p_state) $$;
revoke all on function public.event_transition(uuid,text) from public,anon,authenticated;
grant execute on function public.event_transition(uuid,text) to authenticated;
revoke all on function hh_private.create_challenge(uuid,text,text,text,int,int,text,text) from public,anon,authenticated;
grant execute on function hh_private.create_challenge(uuid,text,text,text,int,int,text,text) to authenticated;
create function public.create_challenge(p_event uuid,p_title text,p_description text,p_category text,p_points int,p_penalty int,p_hint text,p_flag text) returns uuid language sql security invoker set search_path='' as $$ select hh_private.create_challenge(p_event,p_title,p_description,p_category,p_points,p_penalty,p_hint,p_flag) $$;
revoke all on function public.create_challenge(uuid,text,text,text,int,int,text,text) from public,anon,authenticated;
grant execute on function public.create_challenge(uuid,text,text,text,int,int,text,text) to authenticated;
revoke all on function hh_private.register_event(uuid,text,uuid) from public,anon,authenticated;
grant execute on function hh_private.register_event(uuid,text,uuid) to authenticated;
create function public.register_event(p_event uuid,p_alias text,p_join uuid) returns uuid language sql security invoker set search_path='' as $$ select hh_private.register_event(p_event,p_alias,p_join) $$;
revoke all on function public.register_event(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.register_event(uuid,text,uuid) to authenticated;
revoke all on function hh_private.unlock_ctf_hint(uuid) from public,anon,authenticated;
grant execute on function hh_private.unlock_ctf_hint(uuid) to authenticated;
create function public.unlock_ctf_hint(p_challenge uuid) returns text language sql security invoker set search_path='' as $$ select hh_private.unlock_ctf_hint(p_challenge) $$;
revoke all on function public.unlock_ctf_hint(uuid) from public,anon,authenticated;
grant execute on function public.unlock_ctf_hint(uuid) to authenticated;
revoke all on function hh_private.submit_ctf_flag(uuid,uuid,text) from public,anon,authenticated;
grant execute on function hh_private.submit_ctf_flag(uuid,uuid,text) to authenticated;
create function public.submit_ctf_flag(p_request uuid,p_challenge uuid,p_flag text) returns text language sql security invoker set search_path='' as $$ select hh_private.submit_ctf_flag(p_request,p_challenge,p_flag) $$;
revoke all on function public.submit_ctf_flag(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.submit_ctf_flag(uuid,uuid,text) to authenticated;
revoke all on function hh_private.ctf_scoreboard(uuid) from public,anon,authenticated;
grant execute on function hh_private.ctf_scoreboard(uuid) to authenticated;
create function public.ctf_scoreboard(p_event uuid) returns table(alias text,score bigint,solves bigint,last_solve timestamptz) language sql security invoker set search_path='' as $$ select * from hh_private.ctf_scoreboard(p_event) $$;
revoke all on function public.ctf_scoreboard(uuid) from public,anon,authenticated;
grant execute on function public.ctf_scoreboard(uuid) to authenticated;
revoke all on function hh_private.my_ctf_progress(uuid) from public,anon,authenticated;
grant execute on function hh_private.my_ctf_progress(uuid) to authenticated;
create function public.my_ctf_progress(p_event uuid) returns table(challenge_id uuid,solved boolean,points_awarded int,hint_unlocked boolean,hint_text text,attempts bigint) language sql security invoker set search_path='' as $$ select * from hh_private.my_ctf_progress(p_event) $$;
revoke all on function public.my_ctf_progress(uuid) from public,anon,authenticated;
grant execute on function public.my_ctf_progress(uuid) to authenticated;
commit;
