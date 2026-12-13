begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(28);
select ok(not has_table_privilege('service_role', 'typing_private.input_batches', 'SELECT'), 'raw batches are private');
select ok(not has_function_privilege('anon', 'public.typing_record_batch(text,uuid,integer,jsonb)', 'EXECUTE'), 'anonymous batch writes denied');
select ok(not has_function_privilege('authenticated', 'public.typing_read_replay(text,uuid)', 'EXECUTE'), 'browser replay reads denied');
select ok(not has_function_privilege('anon', 'public.typing_settle_replay(text,uuid,integer,integer,integer,integer,integer)', 'EXECUTE'), 'browser settlement denied');
select ok(has_function_privilege('service_role', 'public.typing_record_batch(text,uuid,integer,jsonb)', 'EXECUTE'), 'server batch writes allowed');
select ok(has_function_privilege('service_role', 'public.typing_read_replay(text,uuid)', 'EXECUTE'), 'server replay reads allowed');
select ok(has_function_privilege('service_role', 'public.typing_settle_replay(text,uuid,integer,integer,integer,integer,integer)', 'EXECUTE'), 'server revision-checked settlement allowed');

insert into typing_private.rules values (1, 3, 120, 15);
insert into typing_private.passages values (1, 'fixture', 'the quick brown fox');
update typing_private.settings set rule_version = 1, starts_paused = false;
create temp table race as select * from public.typing_start(repeat('a',64),'00000000-0000-0000-0000-000000000001');
create temp table edits as select '[{"elapsedMs":100,"offset":0,"deleteCount":0,"insert":"t"}]'::jsonb as first,
  '[{"elapsedMs":200,"offset":1,"deleteCount":0,"insert":"h"}]'::jsonb as second;
select throws_ok($$select public.typing_record_batch(repeat('a',64),(select attempt_id from race),1,(select first from edits))$$,
  'P0001','batch_outside_attempt_window','countdown rejects writes');
update typing_private.attempts set created_at = created_at - interval '6 seconds', starts_at = starts_at - interval '6 seconds',
  deadline_at = deadline_at - interval '6 seconds', expires_at = expires_at - interval '6 seconds';
select throws_ok($$select public.typing_record_batch(repeat('b',64),(select attempt_id from race),1,(select first from edits))$$,
  'P0001','attempt_not_found','different session cannot write');
select is((select count(*) from public.typing_read_replay(repeat('b',64),(select attempt_id from race))),0::bigint,'different session cannot read');
select throws_ok($$select public.typing_record_batch(repeat('a',64),(select attempt_id from race),2,(select second from edits))$$,
  'P0001','batch_sequence_gap','sequence gaps rejected');
select throws_ok($$select public.typing_record_batch(repeat('a',64),(select attempt_id from race),1,'[]')$$,
  '22023','invalid_input_batch','empty batch rejected');
select throws_ok($$select public.typing_record_batch(repeat('a',64),(select attempt_id from race),1,'[{"elapsedMs":100,"offset":0,"deleteCount":401,"insert":"t"}]')$$,
  '22023','invalid_input_edit','oversized edit rejected');
create temp table receipt as select public.typing_record_batch(repeat('a',64),(select attempt_id from race),1,(select first from edits)) as time;
select ok((select time from receipt) >= (select starts_at from typing_private.attempts),'receipt set by database');
select is(public.typing_record_batch(repeat('a',64),(select attempt_id from race),1,(select first from edits)),(select time from receipt),'retry preserves original receipt');
select throws_ok($$select public.typing_record_batch(repeat('a',64),(select attempt_id from race),1,(select second from edits))$$,
  'P0001','batch_conflict','conflicting retry rejected');
select throws_ok($$select public.typing_record_batch(repeat('a',64),(select attempt_id from race),2,'[{"elapsedMs":100,"offset":0,"deleteCount":0,"insert":"a","secret":"x"}]')$$,
  '22023','invalid_input_edit','unrelated payload data rejected');
select throws_ok($$select public.typing_record_batch(repeat('a',64),(select attempt_id from race),2,'[{"elapsedMs":119999,"offset":0,"deleteCount":0,"insert":"a"}]')$$,
  '22023','invalid_input_edit','future edit rejected');
select is((select last_sequence from public.typing_read_replay(repeat('a',64),(select attempt_id from race))),1,'snapshot revision');
create temp table second_receipt as select public.typing_record_batch(repeat('a',64),(select attempt_id from race),2,(select second from edits));
select is((select jsonb_array_length(batches) from public.typing_read_replay(repeat('a',64),(select attempt_id from race))),2,'snapshot includes both batches');
select throws_ok($$select * from public.typing_settle_replay(repeat('a',64),(select attempt_id from race),1,2257,19,19,19)$$,
  'P0001','replay_revision_conflict','stale verification rejected');
select is((select status from public.typing_settle_replay(repeat('a',64),(select attempt_id from race),2,2257,19,19,19)),'won','trusted replay counts settle matching revision');
select throws_ok($$select public.typing_record_batch(repeat('a',64),(select attempt_id from race),3,(select second from edits))$$,
  'P0001','batch_outside_attempt_window','settled attempt cannot be changed');
select is(public.typing_record_batch(repeat('a',64),(select attempt_id from race),1,(select first from edits)),(select time from receipt),'settled attempt acknowledges identical retry');
select is((select wins from public.typing_stats()),1::bigint,'verified settlement increments global wins once');
select is((select status from public.typing_settle_replay(repeat('a',64),(select attempt_id from race),2,999,0,0,1)),'won','finish retry keeps settled result');
create temp table expired as select * from public.typing_start(repeat('b',64),'00000000-0000-0000-0000-000000000001');
select throws_ok($$select * from public.typing_settle_replay(repeat('b',64),(select attempt_id from expired),0,100,1,1,1)$$,
  'P0001','replay_revision_conflict','cannot settle without stored input');
update typing_private.attempts set created_at = created_at - interval '5 minutes', starts_at = starts_at - interval '5 minutes',
  deadline_at = deadline_at - interval '5 minutes', expires_at = expires_at - interval '5 minutes'
where id = (select attempt_id from expired);
select throws_ok($$select public.typing_record_batch(repeat('b',64),(select attempt_id from expired),1,(select first from edits))$$,
  'P0001','batch_outside_attempt_window','expired pending attempt cannot accept input');
select * from finish();
rollback;
