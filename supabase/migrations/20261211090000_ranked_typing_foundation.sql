create schema typing_private;

create table typing_private.rules (
  version integer primary key check (version > 0),
  countdown_seconds integer not null check (countdown_seconds >= 0),
  attempt_seconds integer not null check (attempt_seconds > 0),
  grace_seconds integer not null check (grace_seconds >= 0)
);

create table typing_private.passages (
  rule_version integer not null references typing_private.rules (version),
  id text not null,
  body text not null check (body ~ '^[a-z]+( [a-z]+){0,24}$'),
  primary key (rule_version, id)
);

create table typing_private.settings (
  singleton boolean primary key default true check (singleton),
  starts_paused boolean not null default true,
  rule_version integer references typing_private.rules (version),
  check (starts_paused or rule_version is not null)
);

insert into typing_private.settings default values;

create table typing_private.attempts (
  id uuid primary key default gen_random_uuid(),
  session_digest text not null check (session_digest ~ '^[a-f0-9]{64}$'),
  request_id uuid not null,
  replaces_attempt_id uuid,
  rule_version integer not null,
  passage_id text not null,
  passage text not null,
  created_at timestamptz not null,
  starts_at timestamptz not null,
  deadline_at timestamptz not null,
  expires_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'won', 'lost')),
  settled_at timestamptz,
  reason text,
  unique (session_digest, request_id),
  foreign key (rule_version, passage_id) references typing_private.passages (rule_version, id),
  check (created_at <= starts_at and starts_at < deadline_at and deadline_at <= expires_at),
  check ((status = 'pending') = (settled_at is null)),
  check (settled_at >= created_at)
);

create unique index typing_attempts_one_pending_per_session
  on typing_private.attempts (session_digest) where status = 'pending';

create index typing_attempts_by_expiration
  on typing_private.attempts (expires_at, id) where status = 'pending';

create table typing_private.totals (
  singleton boolean primary key default true check (singleton),
  starts bigint not null default 0 check (starts >= 0),
  pending bigint not null default 0 check (pending >= 0),
  wins bigint not null default 0 check (wins >= 0),
  losses bigint not null default 0 check (losses >= 0),
  check (starts = pending + wins + losses)
);

insert into typing_private.totals default values;

alter table typing_private.rules enable row level security;
alter table typing_private.passages enable row level security;
alter table typing_private.settings enable row level security;
alter table typing_private.attempts enable row level security;
alter table typing_private.totals enable row level security;
revoke all on schema typing_private from public, anon, authenticated, service_role;
revoke all on all tables in schema typing_private from public, anon, authenticated, service_role;

create function public.typing_start(
  p_session_digest text,
  p_request_id uuid,
  p_replaces_attempt_id uuid default null
)
returns table (
  attempt_id uuid,
  rule_version integer,
  passage_id text,
  passage text,
  starts_at timestamptz,
  deadline_at timestamptz,
  expires_at timestamptz,
  status text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  attempt typing_private.attempts%rowtype;
  settings typing_private.settings%rowtype;
  rules typing_private.rules%rowtype;
  prompt typing_private.passages%rowtype;
  accepted_at timestamptz;
  previous_status text;
  replaced integer := 0;
begin
  if p_session_digest is null or p_session_digest !~ '^[a-f0-9]{64}$' or p_request_id is null then
    raise exception 'invalid_start_request' using errcode = '22023';
  end if;

  -- Serialize requests for a session, including retries with a different connection.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('typing-start:' || p_session_digest, 0));

  select a.* into attempt
  from typing_private.attempts as a
  where a.session_digest = p_session_digest and a.request_id = p_request_id;

  if found then
    if attempt.replaces_attempt_id is distinct from p_replaces_attempt_id then
      raise exception 'start_request_conflict';
    end if;
  else
    select s.* into settings from typing_private.settings as s where s.singleton for share;
    if not found or settings.starts_paused then
      raise exception 'ranked_starts_paused';
    end if;

    if p_replaces_attempt_id is not null then
      select a.status into previous_status
      from typing_private.attempts as a
      where a.id = p_replaces_attempt_id and a.session_digest = p_session_digest
      for update;
      if not found then
        raise exception 'attempt_not_found';
      end if;
    end if;

    if exists (
      select 1 from typing_private.attempts as a
      where a.session_digest = p_session_digest and a.status = 'pending'
        and a.id is distinct from p_replaces_attempt_id
    ) then
      raise exception 'attempt_already_pending';
    end if;

    select r.* into strict rules from typing_private.rules as r where r.version = settings.rule_version;
    select p.* into prompt
    from typing_private.passages as p
    where p.rule_version = rules.version
    order by (select max(a.created_at) from typing_private.attempts a
      where a.session_digest = p_session_digest and a.rule_version = p.rule_version and a.passage_id = p.id)
      nulls first, pg_catalog.random()
    limit 1;
    if not found then
      raise exception 'ranked_passages_unavailable';
    end if;

    accepted_at := pg_catalog.clock_timestamp();
    -- A new Restart replaces one specific race. Retrying this request never
    -- abandons a newer race that has since started in the same browser.
    if previous_status = 'pending' then
      update typing_private.attempts
      set status = 'lost', settled_at = accepted_at, reason = 'restarted'
      where id = p_replaces_attempt_id;
      replaced := 1;
    end if;

    insert into typing_private.attempts (
      session_digest, request_id, replaces_attempt_id, rule_version, passage_id, passage,
      created_at, starts_at, deadline_at, expires_at
    ) values (
      p_session_digest, p_request_id, p_replaces_attempt_id, rules.version, prompt.id, prompt.body,
      accepted_at,
      accepted_at + pg_catalog.make_interval(secs => rules.countdown_seconds),
      accepted_at + pg_catalog.make_interval(secs => rules.countdown_seconds + rules.attempt_seconds),
      accepted_at + pg_catalog.make_interval(secs => rules.countdown_seconds + rules.attempt_seconds + rules.grace_seconds)
    ) returning * into attempt;

    update typing_private.totals as t
    set starts = t.starts + 1, pending = t.pending + 1 - replaced, losses = t.losses + replaced
    where t.singleton;
    if not found then
      raise exception 'typing_totals_unavailable';
    end if;
  end if;

  return query select attempt.id, attempt.rule_version, attempt.passage_id, attempt.passage,
    attempt.starts_at, attempt.deadline_at, attempt.expires_at, attempt.status;
end;
$$;

create function public.typing_expire(p_limit integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  cutoff timestamptz := pg_catalog.clock_timestamp();
  expired integer;
begin
  if p_limit is null or p_limit not between 1 and 500 then
    raise exception 'invalid_expiration_limit' using errcode = '22023';
  end if;

  -- Skip rows already locked by a concurrent settlement or expiration sweep.
  with due as (
    select a.id from typing_private.attempts as a
    where a.status = 'pending' and a.expires_at <= cutoff
    order by a.expires_at, a.id
    limit p_limit
    for update skip locked
  ), settled as (
    update typing_private.attempts as a
    set status = 'lost', settled_at = cutoff, reason = 'expired'
    from due
    where a.id = due.id
    returning a.id
  )
  select count(*) into expired from settled;

  if expired > 0 then
    update typing_private.totals as t
    set pending = t.pending - expired, losses = t.losses + expired
    where t.singleton;
    if not found then
      raise exception 'typing_totals_unavailable';
    end if;
  end if;
  return expired;
end;
$$;

revoke all on function public.typing_start(text, uuid, uuid), public.typing_expire(integer)
  from public, anon, authenticated, service_role;
grant execute on function public.typing_start(text, uuid, uuid), public.typing_expire(integer)
  to service_role;
