-- Public marketing information is deliberately separate from programme/plan activation and checkout eligibility.
create function hh_storefront_private.special_programme_catalogue()
returns table(slug text, name text, price_sen integer, application_closes_on date, planned_start_on date)
language sql stable security definer set search_path to ''
as $$
  select p.slug, p.name, m.price_sen, p.application_closes_on, p.planned_start_on
  from public.programmes p
  join public.membership_plans m on m.programme_slug = p.slug
  where p.slug = 'special-breaking-barriers-2027' and m.kind = 'MONTHLY'
    and m.price_sen > 0
$$;
revoke all on function hh_storefront_private.special_programme_catalogue() from public;
grant execute on function hh_storefront_private.special_programme_catalogue() to anon, authenticated;
create function public.public_special_programme_catalogue()
returns table(slug text, name text, price_sen integer, application_closes_on date, planned_start_on date)
language sql stable set search_path to ''
as $$ select * from hh_storefront_private.special_programme_catalogue() $$;
revoke all on function public.public_special_programme_catalogue() from public;
grant execute on function public.public_special_programme_catalogue() to anon, authenticated;

