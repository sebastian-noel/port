-- Run on the hosted project after verifying pg_cron availability.
create extension if not exists pg_cron;
select cron.schedule('port-typing-maintenance', '* * * * *', $$select public.typing_maintenance();$$);
