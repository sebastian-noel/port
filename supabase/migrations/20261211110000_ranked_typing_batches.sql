create table typing_private.input_batches (
  attempt_id uuid not null references typing_private.attempts (id) on delete cascade,
  sequence integer not null check (sequence between 1 and 32),
  edits jsonb not null check (jsonb_typeof(edits) = 'array' and jsonb_array_length(edits) between 1 and 64),
  received_at timestamptz not null,
  primary key (attempt_id, sequence)
);

alter table typing_private.input_batches enable row level security;
revoke all on typing_private.input_batches from public, anon, authenticated, service_role;

create function public.typing_record_batch(
  p_session_digest text, p_attempt_id uuid, p_sequence integer, p_edits jsonb
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  attempt typing_private.attempts%rowtype;
  batch typing_private.input_batches%rowtype;
  edit jsonb;
  receipt timestamptz;
  previous_sequence integer;
begin
  select a.* into attempt from typing_private.attempts a
  where a.id = p_attempt_id and a.session_digest = p_session_digest for update;
  if not found then raise exception 'attempt_not_found'; end if;

  if p_sequence is null or p_sequence not between 1 and 32 or
      p_edits is null or pg_catalog.jsonb_typeof(p_edits) <> 'array' or
      pg_catalog.pg_column_size(p_edits) > 16384 then
    raise exception 'invalid_input_batch' using errcode = '22023';
  end if;
  if pg_catalog.jsonb_array_length(p_edits) not between 1 and 64 then
    raise exception 'invalid_input_batch' using errcode = '22023';
  end if;

  select b.* into batch from typing_private.input_batches b
  where b.attempt_id = attempt.id and b.sequence = p_sequence;
  if found then
    if batch.edits is distinct from p_edits then raise exception 'batch_conflict'; end if;
    return batch.received_at;
  end if;

  receipt := pg_catalog.clock_timestamp();
  if attempt.status <> 'pending' or receipt < attempt.starts_at or receipt > attempt.expires_at then
    raise exception 'batch_outside_attempt_window';
  end if;
  select coalesce(max(b.sequence), 0) into previous_sequence from typing_private.input_batches b
  where b.attempt_id = attempt.id;
  if p_sequence <> previous_sequence + 1 then raise exception 'batch_sequence_gap'; end if;

  for edit in select value from pg_catalog.jsonb_array_elements(p_edits) loop
    if pg_catalog.jsonb_typeof(edit) <> 'object' then
      raise exception 'invalid_input_edit' using errcode = '22023';
    end if;
    if not (edit ?& array['elapsedMs', 'offset', 'deleteCount', 'insert']) or
        (edit - array['elapsedMs', 'offset', 'deleteCount', 'insert']) <> '{}'::jsonb or
        pg_catalog.jsonb_typeof(edit->'elapsedMs') <> 'number' or
        pg_catalog.jsonb_typeof(edit->'offset') <> 'number' or
        pg_catalog.jsonb_typeof(edit->'deleteCount') <> 'number' or
        pg_catalog.jsonb_typeof(edit->'insert') <> 'string' or
        edit->>'elapsedMs' !~ '^[0-9]{1,10}$' or
        edit->>'offset' !~ '^[0-9]{1,3}$' or
        edit->>'deleteCount' !~ '^[0-9]{1,3}$' or
        edit->>'insert' !~ '^[a-z ]{0,4}$' then
      raise exception 'invalid_input_edit' using errcode = '22023';
    end if;
    if (edit->>'offset')::integer > 400 or (edit->>'deleteCount')::integer > 400 or
        (edit->>'elapsedMs')::bigint > extract(epoch from attempt.deadline_at - attempt.starts_at) * 1000 or
        (edit->>'elapsedMs')::bigint > extract(epoch from receipt - attempt.starts_at) * 1000 then
      raise exception 'invalid_input_edit' using errcode = '22023';
    end if;
  end loop;

  insert into typing_private.input_batches values (attempt.id, p_sequence, p_edits, receipt);
  return receipt;
end;
$$;

-- A single statement returns a consistent replay snapshot with a revision.
create function public.typing_read_replay(p_session_digest text, p_attempt_id uuid)
returns table (passage text, starts_at timestamptz, deadline_at timestamptz,
  expires_at timestamptz, status text, last_sequence integer, batches jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select a.passage, a.starts_at, a.deadline_at, a.expires_at, a.status,
    coalesce(max(b.sequence), 0),
    coalesce(jsonb_agg(jsonb_build_object('sequence', b.sequence, 'receivedAtMs',
      floor(extract(epoch from b.received_at) * 1000), 'edits', b.edits) order by b.sequence)
      filter (where b.sequence is not null), '[]'::jsonb)
  from typing_private.attempts a
  left join typing_private.input_batches b on b.attempt_id = a.id
  where a.id = p_attempt_id and a.session_digest = p_session_digest
  group by a.id;
$$;

-- Reject a stale replay if a new batch arrived while the server derived its score.
create function public.typing_settle_replay(
  p_session_digest text, p_attempt_id uuid, p_last_sequence integer,
  p_elapsed_ms integer, p_credited_characters integer, p_correct_keys integer, p_total_keys integer
)
returns table (status text, reason text, elapsed_ms integer, credited_characters integer, correct_keys integer, total_keys integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  attempt typing_private.attempts%rowtype;
  revision integer;
begin
  select a.* into attempt from typing_private.attempts a
  where a.id = p_attempt_id and a.session_digest = p_session_digest for update;
  if not found then raise exception 'attempt_not_found'; end if;
  if attempt.status = 'pending' then
    select coalesce(max(b.sequence), 0) into revision
    from typing_private.input_batches b where b.attempt_id = attempt.id;
    if revision = 0 or p_last_sequence is distinct from revision then
      raise exception 'replay_revision_conflict';
    end if;
  end if;
  return query select * from public.typing_settle_verified(p_session_digest, p_attempt_id,
    p_elapsed_ms, p_credited_characters, p_correct_keys, p_total_keys);
end;
$$;

revoke execute on function public.typing_settle_verified(text, uuid, integer, integer, integer, integer) from service_role;
revoke all on function public.typing_record_batch(text, uuid, integer, jsonb),
  public.typing_read_replay(text, uuid),
  public.typing_settle_replay(text, uuid, integer, integer, integer, integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.typing_record_batch(text, uuid, integer, jsonb),
  public.typing_read_replay(text, uuid),
  public.typing_settle_replay(text, uuid, integer, integer, integer, integer, integer)
  to service_role;
