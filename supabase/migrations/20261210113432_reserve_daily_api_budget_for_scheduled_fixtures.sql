create or replace function public.claim_api_football_request(p_daily_limit integer default 25)
returns table(allowed boolean, used integer, daily_limit integer)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_used integer;
  v_limit integer := greatest(1, least(coalesce(p_daily_limit, 25), 25));
  v_interactive_limit integer := greatest(0, v_limit - 14);
begin
  if v_interactive_limit = 0 then
    select request_count into v_used
    from public.api_request_usage
    where usage_date = (now() at time zone 'utc')::date;
    return query select false, coalesce(v_used, 0), v_limit;
    return;
  end if;

  insert into public.api_request_usage(usage_date, request_count)
  values ((now() at time zone 'utc')::date, 1)
  on conflict (usage_date) do update
    set request_count = public.api_request_usage.request_count + 1,
        updated_at = now()
    where public.api_request_usage.request_count < v_interactive_limit
  returning request_count into v_used;

  if v_used is null then
    select request_count into v_used
    from public.api_request_usage
    where usage_date = (now() at time zone 'utc')::date;
    return query select false, coalesce(v_used, 0), v_limit;
  else
    return query select true, v_used, v_limit;
  end if;
end;
$function$;

create or replace function public.claim_api_football_background_request(p_daily_limit integer default 25)
returns table(allowed boolean, used integer, daily_limit integer)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_used integer;
  v_limit integer := greatest(1, least(coalesce(p_daily_limit, 25), 25));
begin
  insert into public.api_request_usage(usage_date, request_count)
  values ((now() at time zone 'utc')::date, 1)
  on conflict (usage_date) do update
    set request_count = public.api_request_usage.request_count + 1,
        updated_at = now()
    where public.api_request_usage.request_count < v_limit
  returning request_count into v_used;

  if v_used is null then
    select request_count into v_used
    from public.api_request_usage
    where usage_date = (now() at time zone 'utc')::date;
    return query select false, coalesce(v_used, 0), v_limit;
  else
    return query select true, v_used, v_limit;
  end if;
end;
$function$;

revoke all on function public.claim_api_football_request(integer) from public, anon, authenticated;
grant execute on function public.claim_api_football_request(integer) to service_role;
revoke all on function public.claim_api_football_background_request(integer) from public, anon, authenticated;
grant execute on function public.claim_api_football_background_request(integer) to service_role;
