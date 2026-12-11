begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(27);

select ok((select starts_paused from typing_private.settings), 'ranked starts default to paused');
select is((select count(*) from typing_private.rules), 0::bigint, 'no live rule version is seeded');
select ok(not has_schema_privilege('anon', 'typing_private', 'USAGE'), 'anonymous clients cannot reach private records');
select ok(not has_schema_privilege('authenticated', 'typing_private', 'USAGE'), 'signed-in clients cannot reach private records');
select ok(not has_table_privilege('service_role', 'typing_private.attempts', 'UPDATE'), 'the server must use the transaction functions');
select ok(not has_function_privilege('anon', 'public.typing_start(text,uuid,uuid)', 'EXECUTE'), 'anonymous clients cannot start attempts directly');
select ok(not has_function_privilege('authenticated', 'public.typing_start(text,uuid,uuid)', 'EXECUTE'), 'signed-in clients cannot start attempts directly');
select ok(not has_function_privilege('anon', 'public.typing_expire(integer)', 'EXECUTE'), 'anonymous clients cannot trigger expiration');
select ok(not has_function_privilege('authenticated', 'public.typing_expire(integer)', 'EXECUTE'), 'signed-in clients cannot trigger expiration');
select ok(not has_function_privilege('service_role', 'public.typing_start(text,uuid,uuid)', 'EXECUTE'), 'the server must use the limited ranked start wrapper');
select ok(has_function_privilege('service_role', 'public.typing_expire(integer)', 'EXECUTE'), 'the server can expire attempts');

select throws_ok(
  $$ select * from public.typing_start(repeat('a', 64), '00000000-0000-0000-0000-000000000001') $$,
  'P0001', 'ranked_starts_paused', 'the pause blocks new attempts'
);
select throws_ok(
  $$ select * from public.typing_start('invalid', '00000000-0000-0000-0000-000000000001') $$,
  '22023', 'invalid_start_request', 'the session digest must have the expected format'
);
select throws_ok(
  $$ select public.typing_expire(0) $$,
  '22023', 'invalid_expiration_limit', 'the expiration batch is bounded'
);

insert into typing_private.rules values (1, 3, 120, 15);
update typing_private.settings set rule_version = 1, starts_paused = false;
select throws_ok(
  $$ select * from public.typing_start(repeat('a', 64), '00000000-0000-0000-0000-000000000001') $$,
  'P0001', 'ranked_passages_unavailable', 'opening starts with no assigned passages fails closed'
);

insert into typing_private.passages values (1, 'fixture', 'the quick brown fox');
create temp table started as
select * from public.typing_start(repeat('a', 64), '00000000-0000-0000-0000-000000000001');

select is((select passage from started), 'the quick brown fox', 'the database assigns a versioned passage');
select is((select deadline_at - starts_at from started), interval '120 seconds', 'the attempt duration comes from the rule');
select is((select expires_at - deadline_at from started), interval '15 seconds', 'the expiry includes the delivery grace');
select is((select starts_at - created_at from typing_private.attempts), interval '3 seconds', 'the countdown is scheduled by the server');
select throws_ok(
  $$ select * from public.typing_start(repeat('a', 64), '00000000-0000-0000-0000-000000000002') $$,
  'P0001', 'attempt_already_pending', 'a session cannot hold two pending attempts'
);

update typing_private.settings set starts_paused = true;
select is(
  (select attempt_id from public.typing_start(repeat('a', 64), '00000000-0000-0000-0000-000000000001')),
  (select attempt_id from started),
  'a lost start response can be retried while paused'
);
select throws_ok(
  $$ select * from public.typing_start(repeat('b', 64), '00000000-0000-0000-0000-000000000001') $$,
  'P0001', 'ranked_starts_paused', 'a different session cannot recover the attempt by request id'
);
select results_eq(
  'select starts, pending, wins, losses from typing_private.totals',
  'values (1::bigint, 1::bigint, 0::bigint, 0::bigint)',
  'rejected requests and retries leave the lifetime counts unchanged'
);
select is(public.typing_expire(10), 0, 'the worker leaves unexpired attempts pending');

update typing_private.attempts
set created_at = created_at - interval '10 minutes',
    starts_at = starts_at - interval '10 minutes',
    deadline_at = deadline_at - interval '10 minutes',
    expires_at = expires_at - interval '10 minutes';
select is(public.typing_expire(10), 1, 'a due attempt settles once');
select results_eq(
  'select starts, pending, wins, losses from typing_private.totals',
  'values (1::bigint, 0::bigint, 0::bigint, 1::bigint)',
  'expiration transfers the pending attempt into lifetime losses'
);
select is(public.typing_expire(10), 0, 'a repeated sweep is a no-op');

select * from finish();
rollback;
