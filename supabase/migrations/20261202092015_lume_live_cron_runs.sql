-- Read-only view of pg_cron for Lume's /live page: the schedule and recent runs of the pipeline jobs.
-- security definer so the service role can read the cron schema; executable by service_role only.
create or replace function public.lume_live_cron_runs(p_since timestamptz default now() - interval '7 days')
returns table (jobname text, schedule text, active boolean, start_time timestamptz, end_time timestamptz, status text)
language sql
stable
security definer
set search_path = public, cron, pg_temp
as $$
  select j.jobname::text, j.schedule::text, j.active, d.start_time, d.end_time, d.status::text
  from cron.job j
  left join cron.job_run_details d on d.jobid = j.jobid and d.start_time >= p_since
  where j.jobname is not null
  order by d.start_time desc nulls last
  limit 4000
$$;

revoke all on function public.lume_live_cron_runs(timestamptz) from public, anon, authenticated;
grant execute on function public.lume_live_cron_runs(timestamptz) to service_role;
