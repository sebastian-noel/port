-- First-key starts use a new immutable timing rule; scoring is unchanged.
insert into typing_private.rules(version,countdown_seconds,attempt_seconds,grace_seconds,minimum_wpm,minimum_accuracy)
select 3,0,attempt_seconds,grace_seconds,minimum_wpm,minimum_accuracy
from typing_private.rules where version=2 on conflict(version) do nothing;
insert into typing_private.passages(rule_version,id,body)
select 3,id,body from typing_private.passages where rule_version=2 on conflict(rule_version,id) do nothing;
update typing_private.settings set rule_version=3 where singleton and rule_version=2;

-- Prepare a server-selected passage without creating an attempt.
create function public.typing_prepare(p_session_digest text)
returns table (rule_version integer, passage_id text, passage text)
language plpgsql security definer set search_path = '' as $$
begin
  if p_session_digest is null or p_session_digest !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid_start_request';
  end if;
  return query select p.rule_version,p.id,p.body
    from typing_private.passages p join typing_private.settings s on s.rule_version=p.rule_version
    where s.singleton and not s.starts_paused
    order by (select max(a.created_at) from typing_private.attempts a
      where a.session_digest=p_session_digest and a.rule_version=p.rule_version and a.passage_id=p.id)
      nulls first, pg_catalog.random()
    limit 1;
end;
$$;

create function typing_private.start_assigned(
  p_session_digest text,
  p_request_id uuid,
  p_replaces_attempt_id uuid, p_passage_id text, p_rule_version integer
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
    if attempt.replaces_attempt_id is distinct from p_replaces_attempt_id or attempt.passage_id is distinct from p_passage_id or attempt.rule_version is distinct from p_rule_version then
      raise exception 'start_request_conflict';
    end if;
  else
    select s.* into settings from typing_private.settings as s where s.singleton for share;
    if not found or settings.starts_paused or settings.rule_version <> p_rule_version then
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
    where p.rule_version = rules.version and p.id = p_passage_id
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

create function public.typing_ranked_start_prepared(p_session_digest text, p_request_id uuid, p_network_digest text, p_passage_id text, p_rule_version integer)
returns table (attempt_id uuid, rule_version integer, passage_id text, passage text,
  starts_at timestamptz, deadline_at timestamptz, expires_at timestamptz, status text)
language plpgsql security definer set search_path = '' as $$
declare previous uuid; existing typing_private.attempts%rowtype; now_at timestamptz;
begin
  if p_session_digest is null or p_session_digest !~ '^[a-f0-9]{64}$' or
     p_network_digest is null or p_network_digest !~ '^[a-f0-9]{64}$' or p_request_id is null then
    raise exception 'invalid_start_request' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('typing-start:' || p_session_digest, 0));
  select a.* into existing from typing_private.attempts a
  where a.session_digest = p_session_digest and a.request_id = p_request_id;
  if found then
    return query select * from typing_private.start_assigned(p_session_digest,p_request_id,existing.replaces_attempt_id,p_passage_id,p_rule_version);
    return;
  end if;
  now_at := clock_timestamp();
  select a.id into previous from typing_private.attempts a
  where a.session_digest = p_session_digest and a.status = 'pending';
  if (select count(*) from typing_private.attempts a
      where a.session_digest = p_session_digest and a.created_at > now_at - interval '1 minute') >= 6 or
     (select count(*) from typing_private.attempts a
      where a.session_digest = p_session_digest and a.created_at > now_at - interval '1 hour') >= 60 then
    raise exception 'rate_limited';
  end if;
  perform typing_private.consume_limit('network-minute:' || p_network_digest, date_trunc('minute', now_at), 100);
  perform typing_private.consume_limit('network-hour:' || p_network_digest, date_trunc('hour', now_at), 1000);
  perform typing_private.consume_limit('global-hour', date_trunc('hour', now_at), 2000);
  return query select * from typing_private.start_assigned(p_session_digest,p_request_id,previous,p_passage_id,p_rule_version);
end;
$$;
revoke all on function public.typing_prepare(text), public.typing_ranked_start_prepared(text,uuid,text,text,integer), typing_private.start_assigned(text,uuid,uuid,text,integer)
  from public, anon, authenticated, service_role;
grant execute on function public.typing_prepare(text), public.typing_ranked_start_prepared(text,uuid,text,text,integer) to service_role;
