create or replace function hh_storefront_private.auto_publish_session()
returns trigger language plpgsql security definer set search_path to '' as $$
declare c public.classes%rowtype; published_row public.session_publications%rowtype;
begin
 if new.cancelled_at is not null or new.starts_at<=now() then return new; end if;
 select * into c from public.classes where id=new.class_id;
 if not found or c.instructor_id is null or c.capacity is null or not exists(
 select 1 from public.profiles t join auth.users u on u.id=t.id join public.user_roles r on r.user_id=t.id
 where t.id=c.instructor_id and t.account_status='ACTIVE' and r.role='INSTRUCTOR' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
 ) or not exists(select 1 from public.programmes p where p.slug=c.programme_slug and (p.active or p.slug='special-breaking-barriers-2027')) then return new; end if;
 -- Use class label only, never private lesson notes, joining links or account data.
 insert into public.session_publications(session_id,public_title,published,updated_by)
 values(new.id,left(btrim(c.title),120),true,new.created_by)
 on conflict(session_id) do nothing returning * into published_row;
 if found then
 insert into hh_storefront_private.publication_audit(session_id,actor_id,old_state,new_state)
 values(new.id,new.created_by,null,to_jsonb(published_row));
 end if;
 return new;
end $$;
revoke all on function hh_storefront_private.auto_publish_session() from public,anon,authenticated;
create trigger auto_publish_session after insert on public.sessions for each row execute function hh_storefront_private.auto_publish_session();
create or replace function hh_storefront_private.schedule(p_start timestamptz,p_end timestamptz)
returns table(id uuid,title text,programme text,starts_at timestamptz,ends_at timestamptz,seats_remaining integer)
language sql stable security definer set search_path to '' as $$
 select s.id,sp.public_title,p.name,s.starts_at,s.ends_at,
 case when c.programme_slug='adult' and c.manual_enrolment_allowed then
 greatest(0,c.capacity-(select count(*)::int from public.enrolments e where e.class_id=c.id))
 when c.programme_slug='special-breaking-barriers-2027' then
 greatest(0,c.capacity-(select count(*)::int from public.breaking_barriers_placements b where b.class_id=c.id))
 else null end
 from public.session_publications sp join public.sessions s on s.id=sp.session_id
 join public.classes c on c.id=s.class_id join public.programmes p on p.slug=c.programme_slug
 join public.profiles t on t.id=c.instructor_id join auth.users u on u.id=t.id
 where p_start is not null and p_end is not null and isfinite(p_start) and isfinite(p_end)
 and p_end>p_start and p_end-p_start<=interval '42 days'
 and p_end>now() and p_start<now()+interval '1 year'
 and sp.published and s.cancelled_at is null and s.ends_at>now()
 and s.starts_at < ((date_trunc('month',now() at time zone 'Asia/Kuala_Lumpur') + interval '2 months') at time zone 'Asia/Kuala_Lumpur')
 and s.starts_at<p_end and s.ends_at>p_start and c.capacity is not null
 and t.account_status='ACTIVE' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
 and exists(select 1 from public.user_roles r where r.user_id=t.id and r.role='INSTRUCTOR')
 and (p.active or c.programme_slug='special-breaking-barriers-2027')
 order by s.starts_at,s.id limit 251
$$;
