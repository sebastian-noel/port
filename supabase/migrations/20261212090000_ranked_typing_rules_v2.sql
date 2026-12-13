-- Preserve completed and in-flight version-one results. New starts use version two.
alter table typing_private.rules
  add column minimum_wpm integer not null default 101 check (minimum_wpm > 0),
  add column minimum_accuracy integer not null default 0 check (minimum_accuracy between 0 and 100);

alter table typing_private.leaderboard_entries drop constraint leaderboard_entries_wpm_check;
alter table typing_private.leaderboard_entries add constraint leaderboard_entries_wpm_check check (wpm >= 100);

create or replace function public.typing_settle_verified(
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
  rules typing_private.rules%rowtype;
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

    -- Score against the immutable rules assigned when this attempt started.
    select r.* into strict rules from typing_private.rules r where r.version = attempt.rule_version;
    won := p_credited_characters::bigint * 12000 >= rules.minimum_wpm::bigint * p_elapsed_ms
      and p_correct_keys::bigint * 100 >= rules.minimum_accuracy::bigint * p_total_keys;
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

create or replace function typing_private.qualifies(p_attempt typing_private.attempts)
returns boolean language sql stable set search_path = '' as $$
  select p_attempt.status='won' and p_attempt.reason='completed'
    and exists (select 1 from typing_private.rules r where r.version=p_attempt.rule_version
      and p_attempt.credited_characters::bigint*12000 >= r.minimum_wpm::bigint*p_attempt.elapsed_ms
      and p_attempt.correct_keys::bigint*100 >= r.minimum_accuracy::bigint*p_attempt.total_keys)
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

-- Existing hosted installations already have the first rule and passage bank.
-- Fresh databases are seeded explicitly; CI fixtures remain unseeded.
insert into typing_private.rules(version,countdown_seconds,attempt_seconds,grace_seconds,minimum_wpm,minimum_accuracy)
select 2,countdown_seconds,attempt_seconds,grace_seconds,100,85
from typing_private.rules where version=1 on conflict(version) do nothing;
insert into typing_private.passages(rule_version,id,body)
select 2,id,body from typing_private.passages where rule_version=1 on conflict(rule_version,id) do nothing;
update typing_private.settings set rule_version=2 where singleton and rule_version=1;
