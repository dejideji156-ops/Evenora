create index payments_plan_idx on public.payments(plan);

create table public.billing_settings (
  id boolean primary key default true check (id),
  payment_mode text not null default 'off' check (payment_mode in ('off','test','live')),
  updated_at timestamptz not null default now()
);
insert into public.billing_settings(id, payment_mode) values (true, 'off');
grant select, update on public.billing_settings to authenticated;
grant all on public.billing_settings to service_role;
alter table public.billing_settings enable row level security;
create policy "billing_settings_read" on public.billing_settings for select to authenticated using (true);
create policy "billing_settings_owner_update" on public.billing_settings for update to authenticated
  using ((select public.has_role((select auth.uid()),'admin')))
  with check ((select public.has_role((select auth.uid()),'admin')));

alter table public.payments add column mode text check (mode in ('test','live'));
alter table public.subscription_entitlements add column mode text not null default 'live' check (mode in ('test','live'));
alter table public.plan_prices add column provider_plan_code_live text;

create or replace function public.effective_plan(_user_id uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((
    select case
      when mode <> 'live' then 'free'
      when status in ('active','trialing') and (current_period_end is null or current_period_end > now() - interval '3 days') then plan
      when status in ('cancelled','past_due') and current_period_end > now() then plan
      else 'free' end
    from public.subscription_entitlements where user_id = _user_id
  ), 'free')
$$;

create or replace function public.owner_metrics()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare result jsonb;
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  with live as (
    select * from public.subscription_entitlements
    where plan <> 'free' and mode = 'live' and status in ('active','trialing')
  )
  select jsonb_build_object(
    'active_subscribers', (select count(*) from live),
    'by_plan', (select coalesce(jsonb_object_agg(plan, n), '{}'::jsonb) from (select plan, count(*) n from live group by plan) p),
    'recurring', (select coalesce(jsonb_agg(jsonb_build_object('currency', currency, 'subscribers', n, 'mrr_subunits', mrr, 'arr_subunits', mrr * 12)), '[]'::jsonb)
      from (select currency, count(*) n,
              round(sum(case when billing_interval = 'yearly' then amount_subunits / 12.0 else amount_subunits end))::bigint mrr
            from live where currency is not null and amount_subunits is not null group by currency) r),
    'cancelled_total', (select count(*) from public.subscription_entitlements where mode = 'live' and status = 'cancelled'),
    'cancelled_30d', (select count(*) from public.subscription_entitlements where mode = 'live' and status = 'cancelled' and cancelled_at > now() - interval '30 days'),
    'past_due', (select count(*) from public.subscription_entitlements where mode = 'live' and status = 'past_due'),
    'expired', (select count(*) from public.subscription_entitlements where mode = 'live' and status = 'expired'),
    'failed_payments', (select count(*) from public.payments where status = 'failed' and mode = 'live'),
    'test_subscriptions', (select count(*) from public.subscription_entitlements where plan <> 'free' and mode = 'test'),
    'test_payments', (select count(*) from public.payments where status = 'paid' and mode = 'test'),
    'revenue', (select coalesce(jsonb_agg(jsonb_build_object('currency', currency, 'payments', n, 'gross_subunits', gross, 'fees_subunits', fees, 'net_subunits', gross - fees)), '[]'::jsonb)
      from (select currency, count(*) n, sum(amount_subunits)::bigint gross, sum(coalesce(fees_subunits, 0))::bigint fees
            from public.payments where status = 'paid' and mode = 'live' group by currency) v)
  ) into result;
  return result;
end; $$;