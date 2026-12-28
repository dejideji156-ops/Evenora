UPDATE public.plans SET record_limit = 5 WHERE plan = 'free';

CREATE OR REPLACE FUNCTION public.enforce_plan_record_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare _limit integer; _count integer; _month_start timestamptz;
begin
  select record_limit into _limit from public.plans where plan = public.effective_plan(new.user_id);
  if _limit is null then return new; end if;
  _month_start := (date_trunc('month', now() at time zone 'UTC') at time zone 'UTC');
  select count(*) into _count
  from public.life_items
  where user_id = new.user_id
    and created_at >= _month_start
    and created_at < _month_start + interval '1 month';
  if _count >= _limit then
    raise exception 'PLAN_LIMIT: your plan allows % records per calendar month', _limit using errcode = 'P0001';
  end if;
  return new;
end;
$function$;