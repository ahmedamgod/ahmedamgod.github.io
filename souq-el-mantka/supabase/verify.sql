-- SOUQ EL MANTKA – quick check after running setup_all.sql
-- Expected: tables = 32 | categories = 13 | cron_jobs shows souq-order-timers (5 seconds) and souq-housekeeping
select
  (select count(*) from pg_tables where schemaname = 'public') as tables,
  (select count(*) from public.categories) as categories,
  (select string_agg(jobname || ' = ' || schedule, '  |  ' order by jobname) from cron.job) as cron_jobs;
