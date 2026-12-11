begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(25);

select ok(not has_function_privilege('anon', 'public.typing_settle_verified(text,uuid,integer,integer,integer,integer)', 'EXECUTE'), 'anonymous visitors cannot submit scores directly');
select ok(not has_function_privilege('authenticated', 'public.typing_settle_verified(text,uuid,integer,integer,integer,integer)', 'EXECUTE'), 'signed-in visitors cannot submit scores directly');
select ok(not has_function_privilege('service_role', 'public.typing_settle_verified(text,uuid,integer,integer,integer,integer)', 'EXECUTE'), 'the trusted server must use the revision-checked settlement function');
select is((select win_rate from public.typing_stats()), null::numeric, 'no attempts yields no rate');

insert into typing_private.rules values (1, 3, 120, 15);
insert into typing_private.passages values (1, 'fixture', 'the quick brown fox');
update typing_private.settings set rule_version = 1, starts_paused = false;

create temp table first_race as
select * from public.typing_start(repeat('a', 64), '00000000-0000-0000-0000-000000000001');
select throws_ok(
  $$ select * from public.typing_start(repeat('b', 64), '00000000-0000-0000-0000-000000000002', (select attempt_id from first_race)) $$,
  'P0001', 'attempt_not_found', 'a different session cannot replace this race'
);
update typing_private.settings set starts_paused = true;
select throws_ok(
  $$ select * from public.typing_start(repeat('a', 64), '00000000-0000-0000-0000-000000000002', (select attempt_id from first_race)) $$,
  'P0001', 'ranked_starts_paused', 'a rejected restart does not discard the active race'
);
select is((select status from typing_private.attempts where id = (select attempt_id from first_race)), 'pending', 'the previous race can still finish');
update typing_private.settings set starts_paused = false;

create temp table restart_race as
select * from public.typing_start(repeat('a', 64), '00000000-0000-0000-0000-000000000002', (select attempt_id from first_race));
select isnt((select attempt_id from restart_race), (select attempt_id from first_race), 'Restart creates a new attempt');
select is((select reason from typing_private.attempts where id = (select attempt_id from first_race)), 'restarted', 'the abandoned race settles as a loss');
select is(
  (select attempt_id from public.typing_start(repeat('a', 64), '00000000-0000-0000-0000-000000000002', (select attempt_id from first_race))),
  (select attempt_id from restart_race), 'retrying the network request does not create another restart'
);
select throws_ok(
  $$ select * from public.typing_start(repeat('a', 64), '00000000-0000-0000-0000-000000000002') $$,
  'P0001', 'start_request_conflict', 'the same request key cannot describe a different race'
);
select results_eq(
  'select attempts, wins, losses, pending from public.typing_stats()',
  'values (2::bigint, 0::bigint, 1::bigint, 1::bigint)',
  'a mid-race restart adds one global start and one loss'
);

select throws_ok(
  $$ select * from public.typing_settle_verified(repeat('a', 64), (select attempt_id from restart_race), 2258, 19, 19, 19) $$,
  '22023', 'result_outside_attempt_window', 'the database rejects a completion before the countdown ends'
);
update typing_private.attempts
set created_at = created_at - interval '6 seconds', starts_at = starts_at - interval '6 seconds',
    deadline_at = deadline_at - interval '6 seconds', expires_at = expires_at - interval '6 seconds'
where id = (select attempt_id from restart_race);
select throws_ok(
  $$ select * from public.typing_settle_verified(repeat('b', 64), (select attempt_id from restart_race), 2258, 19, 19, 19) $$,
  'P0001', 'attempt_not_found', 'a different session cannot settle this race'
);
select throws_ok(
  $$ select * from public.typing_settle_verified(repeat('a', 64), (select attempt_id from restart_race), 2258, 20, 19, 19) $$,
  '22023', 'invalid_verified_result', 'score credit cannot exceed the assigned passage'
);
select is(
  (select status from public.typing_settle_verified(repeat('a', 64), (select attempt_id from restart_race), 2258, 19, 19, 19)),
  'lost', 'a completed score just below 101 WPM is a loss'
);
select is(
  (select elapsed_ms from public.typing_settle_verified(repeat('a', 64), (select attempt_id from restart_race), 2257, 19, 19, 19)),
  2258, 'repeating a finish returns the stored score'
);

create temp table retry_race as
select * from public.typing_start(repeat('a', 64), '00000000-0000-0000-0000-000000000003', (select attempt_id from restart_race));
select isnt((select attempt_id from retry_race), (select attempt_id from restart_race), 'Try again after a completed loss starts a new race');
select is(
  (select status from public.typing_start(repeat('a', 64), '00000000-0000-0000-0000-000000000002', (select attempt_id from first_race))),
  'lost', 'a delayed retry of an old request does not abandon the current race'
);
select is((select status from typing_private.attempts where id = (select attempt_id from retry_race)), 'pending', 'the new race remains active');

update typing_private.attempts
set created_at = created_at - interval '6 seconds', starts_at = starts_at - interval '6 seconds',
    deadline_at = deadline_at - interval '6 seconds', expires_at = expires_at - interval '6 seconds'
where id = (select attempt_id from retry_race);
select is(
  (select status from public.typing_settle_verified(repeat('a', 64), (select attempt_id from retry_race), 2257, 19, 19, 19)),
  'won', 'a score above the unrounded threshold is a win'
);

create temp table another_visitor as
select * from public.typing_start(repeat('b', 64), '00000000-0000-0000-0000-000000000001');
select results_eq(
  'select attempts, wins, losses, pending from public.typing_stats()',
  'values (4::bigint, 1::bigint, 2::bigint, 1::bigint)',
  'global totals include attempts from both sessions'
);
select is((select win_rate from public.typing_stats()), 25::numeric, 'win rate divides wins by every start, including an active race');

update typing_private.attempts
set created_at = created_at - interval '10 minutes', starts_at = starts_at - interval '10 minutes',
    deadline_at = deadline_at - interval '10 minutes', expires_at = expires_at - interval '10 minutes'
where id = (select attempt_id from another_visitor);
select is(public.typing_expire(10), 1, 'walking away settles the pending race as a loss at expiry');
select is((select win_rate from public.typing_stats()), 25::numeric, 'expiration does not change the number of starts or the win rate');

select * from finish();
rollback;
