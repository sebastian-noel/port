begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(10);
insert into typing_private.rules values (1,3,120,15,101,0),(2,3,120,15,100,85);
insert into typing_private.passages values (1,'old','the quick brown fox'),(2,'new','the quick brown fox');
update typing_private.settings set rule_version=1, starts_paused=false;
create temp table old_race as select * from public.typing_start(repeat('a',64),gen_random_uuid());
update typing_private.settings set rule_version=2;
create temp table new_races as select * from public.typing_start(repeat('b',64),gen_random_uuid())
union all select * from public.typing_start(repeat('c',64),gen_random_uuid())
union all select * from public.typing_start(repeat('d',64),gen_random_uuid())
union all select * from public.typing_start(repeat('e',64),gen_random_uuid());
update typing_private.attempts set created_at=created_at-interval '7 seconds',starts_at=starts_at-interval '7 seconds',deadline_at=deadline_at-interval '7 seconds',expires_at=expires_at-interval '7 seconds';
select is((select rule_version from old_race),1,'old race retains its assigned rule');
select is((select count(*) from new_races where rule_version=2),4::bigint,'new races use version two');
select is((select status from public.typing_settle_verified(repeat('a',64),(select attempt_id from old_race),2280,19,17,20)),'lost','version one still needs 101 WPM');
select is((select status from public.typing_settle_verified(repeat('b',64),(select id from typing_private.attempts where session_digest=repeat('b',64)),2280,19,17,20)),'won','exactly 100 WPM and 85 percent wins');
select is((select status from public.typing_settle_verified(repeat('c',64),(select id from typing_private.attempts where session_digest=repeat('c',64)),2281,19,17,20)),'lost','unrounded speed below 100 loses');
select is((select status from public.typing_settle_verified(repeat('d',64),(select id from typing_private.attempts where session_digest=repeat('d',64)),1800,19,84,100)),'lost','fast but inaccurate loses');
select is((select status from public.typing_settle_verified(repeat('e',64),(select id from typing_private.attempts where session_digest=repeat('e',64)),1800,19,849,1000)),'lost','accuracy just below 85 cannot round up');
select is(public.typing_claim(repeat('b',64),(select id from typing_private.attempts where session_digest=repeat('b',64)),'QA'),'claimed','exactly 100 WPM can enter leaderboard');
select is(public.typing_claim(repeat('d',64),(select id from typing_private.attempts where session_digest=repeat('d',64)),'NO'),'not_qualified','inaccurate loss cannot claim');
select is((public.typing_live_state()->>'wins')::int,1,'lifetime wins reflect both conditions');
select * from finish();
rollback;
