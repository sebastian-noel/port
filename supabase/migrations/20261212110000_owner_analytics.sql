-- Aggregate only; receipts are random event IDs with no visitor or event properties.
create schema if not exists port_analytics;
revoke all on schema port_analytics from public, anon, authenticated;

create table port_analytics.daily (
  day date not null,
  kind text not null check (kind in ('page_view','resume_click','github_click','linkedin_click','case_study_click','typing_start','typing_participant','typing_complete')),
  path text not null check (length(path) <= 100),
  placement text not null check (length(placement) <= 32),
  target text not null check (length(target) <= 100),
  device text not null check (device in ('mobile','desktop')),
  count bigint not null check (count > 0),
  primary key (day,kind,path,placement,target,device)
);
create table port_analytics.receipts (
  id uuid primary key,
  day date not null
);
create index analytics_receipt_day on port_analytics.receipts(day);
create table port_analytics.budget (
  day date primary key,
  count integer not null check (count between 0 and 12000)
);
alter table port_analytics.daily enable row level security;
alter table port_analytics.receipts enable row level security;
alter table port_analytics.budget enable row level security;
revoke all on all tables in schema port_analytics from public, anon, authenticated;

create function public.port_analytics_prune() returns void
language plpgsql security definer set search_path = ''
as $$
declare today date := (now() at time zone 'America/New_York')::date;
begin
  delete from port_analytics.receipts where day < today - 1;
  delete from port_analytics.budget where day < today - 1;
  delete from port_analytics.daily where day < (today - interval '13 months')::date;
end;
$$;

create function public.port_analytics_record(events jsonb) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  today date := (now() at time zone 'America/New_York')::date;
  e jsonb;
  accepted integer := 0;
  used integer;
  new_day boolean;
begin
  if jsonb_typeof(events) <> 'array' or jsonb_array_length(events) not between 1 and 12 then
    raise exception 'invalid analytics batch';
  end if;
  insert into port_analytics.budget values (today, 0) on conflict do nothing;
  new_day := found;
  if new_day then perform public.port_analytics_prune(); end if;
  select count into used from port_analytics.budget where day = today for update;
  for e in select value from jsonb_array_elements(events) loop
    exit when used >= 12000;
    insert into port_analytics.receipts values ((e->>'id')::uuid, today) on conflict do nothing;
    if not found then continue; end if;
    insert into port_analytics.daily values
      (today,e->>'kind',e->>'path',e->>'placement',e->>'target',e->>'device',1)
    on conflict (day,kind,path,placement,target,device)
    do update set count = port_analytics.daily.count + 1;
    used := used + 1;
    accepted := accepted + 1;
  end loop;
  update port_analytics.budget set count = used where day = today;
  return accepted;
end;
$$;

create function public.port_analytics_report(days integer) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare today date := (now() at time zone 'America/New_York')::date;
begin
  if days not in (7,30,90) then raise exception 'invalid analytics period'; end if;
  return coalesce((select jsonb_agg(to_jsonb(d) order by d.day) from port_analytics.daily d where d.day between today - days + 1 and today), '[]'::jsonb);
end;
$$;

revoke all on function public.port_analytics_prune() from public, anon, authenticated;
revoke all on function public.port_analytics_record(jsonb) from public, anon, authenticated;
revoke all on function public.port_analytics_report(integer) from public, anon, authenticated;
grant execute on function public.port_analytics_prune() to service_role;
grant execute on function public.port_analytics_record(jsonb) to service_role;
grant execute on function public.port_analytics_report(integer) to service_role;
