alter table typing_private.attempts
  add column elapsed_ms integer check (elapsed_ms > 0),
  add column credited_characters integer check (credited_characters >= 0 and credited_characters <= length(passage)),
  add column correct_keys integer check (correct_keys >= 0 and correct_keys <= total_keys),
  add column total_keys integer check (total_keys > 0),
  add constraint completed_score_required check (
    (reason is not distinct from 'completed') =
      (elapsed_ms is not null and credited_characters is not null and correct_keys is not null and total_keys is not null)
  );

-- The trusted server supplies replay-derived counts. Browser roles cannot
-- call this function or supply an outcome.
create function public.typing_settle_verified(
  p_session_digest text,
  p_attempt_id uuid,
  p_elapsed_ms integer,
  p_credited_characters integer,
  p_correct_keys integer,
  p_total_keys integer
)
returns table (
  status text, reason text, elapsed_ms integer, credited_characters integer, correct_keys integer, total_keys integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  attempt typing_private.attempts%rowtype;
  received_at timestamptz;
  completion_at timestamptz;
  won boolean;
begin
  select a.* into attempt from typing_private.attempts as a
  where a.id = p_attempt_id and a.session_digest = p_session_digest
  for update;
  if not found then
    raise exception 'attempt_not_found';
  end if;

  if attempt.status = 'pending' then
    received_at := pg_catalog.clock_timestamp();
    if p_elapsed_ms is null or p_elapsed_ms <= 0 or
        p_credited_characters is null or p_credited_characters not between 0 and length(attempt.passage) or
        p_total_keys is null or p_total_keys not between 1 and 8192 or
        p_correct_keys is null or p_correct_keys not between 0 and p_total_keys then
      raise exception 'invalid_verified_result' using errcode = '22023';
    end if;

    completion_at := attempt.starts_at + p_elapsed_ms * interval '1 millisecond';
    if completion_at > attempt.deadline_at or received_at > attempt.expires_at or
        completion_at > received_at or
        received_at - completion_at > attempt.expires_at - attempt.deadline_at then
      raise exception 'result_outside_attempt_window' using errcode = '22023';
    end if;

    -- Compare at full precision using the same five-character WPM unit as practice.
    won := p_credited_characters::bigint * 12000 >= 101::bigint * p_elapsed_ms;
    update typing_private.attempts as a
    set status = case when won then 'won' else 'lost' end,
        reason = 'completed', settled_at = received_at,
        elapsed_ms = p_elapsed_ms, credited_characters = p_credited_characters,
        correct_keys = p_correct_keys, total_keys = p_total_keys
    where a.id = attempt.id returning a.* into attempt;

    update typing_private.totals as t
    set pending = t.pending - 1, wins = t.wins + won::integer, losses = t.losses + (not won)::integer
    where t.singleton;
    if not found then
      raise exception 'typing_totals_unavailable';
    end if;
  end if;

  return query select attempt.status, attempt.reason, attempt.elapsed_ms,
    attempt.credited_characters, attempt.correct_keys, attempt.total_keys;
end;
$$;

create function public.typing_stats()
returns table (attempts bigint, wins bigint, losses bigint, pending bigint, win_rate numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select t.starts, t.wins, t.losses, t.pending, 100::numeric * t.wins / nullif(t.starts, 0)
  from typing_private.totals as t where t.singleton;
$$;

revoke all on function public.typing_settle_verified(text, uuid, integer, integer, integer, integer),
  public.typing_stats() from public, anon, authenticated, service_role;
grant execute on function public.typing_settle_verified(text, uuid, integer, integer, integer, integer),
  public.typing_stats() to service_role;
