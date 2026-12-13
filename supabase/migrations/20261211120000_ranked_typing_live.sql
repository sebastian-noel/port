create index typing_attempts_session_created on typing_private.attempts(session_digest, created_at desc);
create table typing_private.rate_windows (
  bucket text not null,
  window_start timestamptz not null,
  count integer not null check (count > 0),
  primary key(bucket, window_start)
);
create table typing_private.leaderboard_entries (
  attempt_id uuid primary key references typing_private.attempts(id),
  month date not null,
  rule_version integer not null references typing_private.rules(version),
  initials text not null check (initials ~ '^[A-Z]{2}$'),
  wpm numeric not null check (wpm >= 101),
  accuracy numeric not null check (accuracy between 0 and 100),
  completed_at timestamptz not null
);
create index typing_leaderboard_rank on typing_private.leaderboard_entries
  (month, rule_version, wpm desc, accuracy desc, completed_at, attempt_id);
create table typing_private.moderation (
  attempt_id uuid primary key references typing_private.attempts(id),
  actor text not null,
  reason text not null,
  previous_status text not null,
  moderated_at timestamptz not null default clock_timestamp()
);
alter table typing_private.rate_windows enable row level security;
alter table typing_private.leaderboard_entries enable row level security;
alter table typing_private.moderation enable row level security;
revoke all on typing_private.rate_windows, typing_private.leaderboard_entries, typing_private.moderation
  from public, anon, authenticated, service_role;

create function typing_private.consume_limit(p_bucket text, p_window timestamptz, p_limit integer)
returns void language plpgsql set search_path = '' as $$
declare used integer;
begin
  insert into typing_private.rate_windows as r values(p_bucket, p_window, 1)
  on conflict(bucket, window_start) do update set count = r.count + 1
  returning count into used;
  if used > p_limit then raise exception 'rate_limited'; end if;
end;
$$;

-- A reload can start a new race; the previous pending race in that session is lost.
create function public.typing_ranked_start(p_session_digest text, p_request_id uuid, p_network_digest text)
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
    return query select * from public.typing_start(p_session_digest,p_request_id,existing.replaces_attempt_id);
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
  return query select * from public.typing_start(p_session_digest,p_request_id,previous);
end;
$$;

create function public.typing_abandon(p_session_digest text, p_attempt_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare attempt typing_private.attempts%rowtype;
begin
  select a.* into attempt from typing_private.attempts a
  where a.id=p_attempt_id and a.session_digest=p_session_digest for update;
  if not found then raise exception 'attempt_not_found'; end if;
  if attempt.status='pending' then
    update typing_private.attempts set status='lost',reason='abandoned',settled_at=clock_timestamp() where id=attempt.id;
    update typing_private.totals set pending=pending-1,losses=losses+1 where singleton;
    return 'lost';
  end if;
  return attempt.status;
end;
$$;

create function typing_private.month_of(p_time timestamptz)
returns date language sql immutable set search_path = '' as $$
  select date_trunc('month', p_time at time zone 'America/New_York')::date;
$$;

create function typing_private.qualifies(p_attempt typing_private.attempts)
returns boolean language sql stable set search_path = '' as $$
  select p_attempt.status='won' and p_attempt.reason='completed'
    and p_attempt.settled_at >= statement_timestamp() - interval '10 minutes'
    and typing_private.month_of(p_attempt.starts_at + p_attempt.elapsed_ms * interval '1 millisecond') =
      typing_private.month_of(statement_timestamp())
    and p_attempt.rule_version = (select rule_version from typing_private.settings where singleton)
    and not exists (select 1 from typing_private.leaderboard_entries e where e.attempt_id=p_attempt.id)
    and (select count(*) from typing_private.leaderboard_entries e
      where e.month=typing_private.month_of(p_attempt.starts_at + p_attempt.elapsed_ms * interval '1 millisecond')
        and e.rule_version=p_attempt.rule_version
        and (-e.wpm, -e.accuracy, e.completed_at,e.attempt_id) <
          (-p_attempt.credited_characters::numeric*12000/p_attempt.elapsed_ms,
           -p_attempt.correct_keys::numeric*100/p_attempt.total_keys,
           p_attempt.starts_at + p_attempt.elapsed_ms * interval '1 millisecond',p_attempt.id)) < 10;
$$;

create function public.typing_result(p_session_digest text,p_attempt_id uuid)
returns table(status text, reason text, elapsed_ms integer, credited_characters integer,
  correct_keys integer,total_keys integer, qualifies boolean)
language sql stable security definer set search_path='' as $$
  select a.status,a.reason,a.elapsed_ms,a.credited_characters,a.correct_keys,a.total_keys,
    coalesce(typing_private.qualifies(a),false)
  from typing_private.attempts a where a.session_digest=p_session_digest and a.id=p_attempt_id;
$$;

create function public.typing_claim(p_session_digest text,p_attempt_id uuid,p_initials text)
returns text language plpgsql security definer set search_path='' as $$
declare attempt typing_private.attempts%rowtype; existing text; month_id date; completion timestamptz;
begin
  if p_initials is null or p_initials !~ '^[A-Z]{2}$' then raise exception 'invalid_initials' using errcode='22023'; end if;
  select a.* into attempt from typing_private.attempts a where a.id=p_attempt_id and a.session_digest=p_session_digest for update;
  if not found then raise exception 'attempt_not_found'; end if;
  select e.initials into existing from typing_private.leaderboard_entries e where e.attempt_id=attempt.id;
  if found then
    if existing<>p_initials then raise exception 'claim_conflict'; end if;
    return 'claimed';
  end if;
  if attempt.status<>'won' or attempt.reason<>'completed' then return 'not_qualified'; end if;
  completion := attempt.starts_at + attempt.elapsed_ms * interval '1 millisecond';
  month_id := typing_private.month_of(completion);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('typing-board:' || month_id::text || ':' || attempt.rule_version,0));
  if not coalesce(typing_private.qualifies(attempt),false) then return 'not_qualified'; end if;
  insert into typing_private.leaderboard_entries values(attempt.id,month_id,attempt.rule_version,p_initials,
    attempt.credited_characters::numeric*12000/attempt.elapsed_ms,
    attempt.correct_keys::numeric*100/attempt.total_keys,completion);
  return 'claimed';
end;
$$;

-- No raw attempt IDs, sessions, or edit logs are returned by the state endpoint.
create function public.typing_live_state()
returns jsonb language plpgsql security definer set search_path='' as $$
declare current_month date := typing_private.month_of(statement_timestamp()); snapshot jsonb;
begin
  perform public.typing_expire(100);
  select jsonb_build_object('available',not s.starts_paused and s.rule_version is not null,
    'observedAt',extract(epoch from clock_timestamp())*1000, 'attempts',t.starts,'wins',t.wins,'losses',t.losses,'pending',t.pending,
    'winRate',coalesce(100::numeric*t.wins/nullif(t.starts,0),0),
    'month',to_char(current_month,'YYYY-MM'),
    'entries',coalesce((select jsonb_agg(jsonb_build_object('initials',e.initials,'wpm',e.wpm,'accuracy',e.accuracy)
      order by e.wpm desc,e.accuracy desc,e.completed_at,e.attempt_id)
      from (select * from typing_private.leaderboard_entries b where b.month=current_month and b.rule_version=s.rule_version
        order by b.wpm desc,b.accuracy desc,b.completed_at,b.attempt_id limit 10) e),'[]'::jsonb))
  into snapshot from typing_private.settings s cross join typing_private.totals t where s.singleton and t.singleton;
  return snapshot;
end;
$$;

-- Idempotent owner moderation; keep a compact audit trail and remove the claim.
alter table typing_private.attempts drop constraint completed_score_required;
alter table typing_private.attempts add constraint completed_score_required check (
  reason is not distinct from 'fraud' or ((reason is not distinct from 'completed') =
    (elapsed_ms is not null and credited_characters is not null and correct_keys is not null and total_keys is not null))
);
create function public.typing_confirm_fraud(p_attempt_id uuid,p_actor text,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare attempt typing_private.attempts%rowtype;
begin
  if p_actor is null or length(p_actor) not between 1 and 100 or p_reason is null or length(p_reason) not between 1 and 500 then
    raise exception 'invalid_moderation' using errcode='22023';
  end if;
  select a.* into attempt from typing_private.attempts a where a.id=p_attempt_id for update;
  if not found then raise exception 'attempt_not_found'; end if;
  if attempt.reason='fraud' then return; end if;
  insert into typing_private.moderation(attempt_id,actor,reason,previous_status) values(attempt.id,p_actor,p_reason,attempt.status);
  update typing_private.attempts set status='lost',reason='fraud',settled_at=clock_timestamp() where id=attempt.id;
  delete from typing_private.leaderboard_entries where attempt_id=attempt.id;
  update typing_private.totals set wins=wins-(attempt.status='won')::integer,
    pending=pending-(attempt.status='pending')::integer,losses=losses+(attempt.status<>'lost')::integer where singleton;
end;
$$;

create function public.typing_maintenance()
returns void language plpgsql security definer set search_path='' as $$
begin
  perform public.typing_expire(500);
  delete from typing_private.input_batches b using typing_private.attempts a
  where b.attempt_id=a.id and a.settled_at < clock_timestamp() - interval '7 days';
  delete from typing_private.rate_windows where window_start < clock_timestamp() - interval '2 hours';
end;
$$;

revoke execute on function public.typing_start(text,uuid,uuid) from service_role;
revoke all on function public.typing_ranked_start(text,uuid,text), public.typing_abandon(text,uuid),
  public.typing_result(text,uuid),public.typing_claim(text,uuid,text),public.typing_live_state(),
  public.typing_confirm_fraud(uuid,text,text),public.typing_maintenance() from public,anon,authenticated,service_role;
grant execute on function public.typing_ranked_start(text,uuid,text), public.typing_abandon(text,uuid),
  public.typing_result(text,uuid),public.typing_claim(text,uuid,text),public.typing_live_state(),
  public.typing_confirm_fraud(uuid,text,text),public.typing_maintenance() to service_role;
