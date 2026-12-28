create type public.app_role as enum ('admin','user');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create policy "roles_read_own" on public.user_roles for select to authenticated using ((select auth.uid())=user_id);

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create table public.owner_invites (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);
grant all on public.owner_invites to service_role;
alter table public.owner_invites enable row level security;

create table public.plans (
  plan text primary key check (plan in ('free','plus','family','pro')),
  name text not null,
  tagline text not null default '',
  record_limit integer check (record_limit is null or record_limit > 0),
  sort_order integer not null default 0
);
insert into public.plans(plan,name,tagline,record_limit,sort_order) values
  ('free','Free','The essentials for getting organised.',50,0),
  ('plus','Plus','Unlimited records for one person.',null,1),
  ('family','Family','Unlimited records for a shared household.',null,2),
  ('pro','Pro','Everything in EVENORA, for the busiest lives.',null,3);
grant select on public.plans to authenticated;
grant all on public.plans to service_role;
alter table public.plans enable row level security;
create policy "plans_read" on public.plans for select to authenticated using (true);

create table public.plan_prices (
  id uuid primary key default gen_random_uuid(),
  plan text not null references public.plans(plan) check (plan <> 'free'),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  billing_interval text not null check (billing_interval in ('monthly','yearly')),
  amount_subunits integer not null check (amount_subunits > 0),
  provider text not null default 'paystack',
  provider_plan_code text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (plan, currency, billing_interval)
);
insert into public.plan_prices(plan,currency,billing_interval,amount_subunits) values
  ('plus','NGN','monthly',250000),('plus','NGN','yearly',2500000),
  ('family','NGN','monthly',450000),('family','NGN','yearly',4500000),
  ('pro','NGN','monthly',750000),('pro','NGN','yearly',7500000);
grant select on public.plan_prices to authenticated;
grant all on public.plan_prices to service_role;
alter table public.plan_prices enable row level security;
create policy "plan_prices_read" on public.plan_prices for select to authenticated using (active);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  reference text not null unique,
  provider text not null default 'paystack',
  provider_transaction_id text,
  plan text not null references public.plans(plan),
  billing_interval text not null check (billing_interval in ('monthly','yearly')),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  amount_subunits integer not null check (amount_subunits > 0),
  fees_subunits integer,
  status text not null default 'pending' check (status in ('pending','paid','failed','abandoned')),
  kind text not null default 'checkout' check (kind in ('checkout','renewal')),
  channel text,
  checkout_url text,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index payments_user_created_idx on public.payments(user_id, created_at desc);
create index payments_status_currency_idx on public.payments(status, currency);
grant select on public.payments to authenticated;
grant all on public.payments to service_role;
alter table public.payments enable row level security;
create policy "payments_read_own_or_owner" on public.payments for select to authenticated
  using ((select auth.uid())=user_id or (select public.has_role((select auth.uid()),'admin')));

alter table public.subscription_entitlements
  add column billing_interval text check (billing_interval in ('monthly','yearly')),
  add column currency text,
  add column amount_subunits integer,
  add column cancelled_at timestamptz;

create or replace function public.effective_plan(_user_id uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((
    select case
      when status in ('active','trialing') and (current_period_end is null or current_period_end > now() - interval '3 days') then plan
      when status in ('cancelled','past_due') and current_period_end > now() then plan
      else 'free' end
    from public.subscription_entitlements where user_id = _user_id
  ), 'free')
$$;
revoke execute on function public.effective_plan(uuid) from public, anon, authenticated;
grant execute on function public.effective_plan(uuid) to service_role;

create or replace function public.enforce_plan_record_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare _limit integer; _count integer;
begin
  select record_limit into _limit from public.plans where plan = public.effective_plan(new.user_id);
  if _limit is null then return new; end if;
  select count(*) into _count from public.life_items where user_id = new.user_id;
  if _count >= _limit then
    raise exception 'PLAN_LIMIT: your plan allows % records', _limit using errcode = 'P0001';
  end if;
  return new;
end; $$;
revoke execute on function public.enforce_plan_record_limit() from public, anon, authenticated;
create trigger life_items_plan_limit before insert on public.life_items
for each row execute function public.enforce_plan_record_limit();

create or replace function public.grant_invited_owner()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email_confirmed_at is not null
     and exists (select 1 from public.owner_invites where email = lower(new.email)) then
    insert into public.user_roles(user_id, role) values (new.id, 'admin') on conflict do nothing;
  end if;
  return new;
end; $$;
revoke execute on function public.grant_invited_owner() from public, anon, authenticated;
create trigger on_auth_user_confirmed_owner after insert or update of email_confirmed_at on auth.users
for each row execute function public.grant_invited_owner();

create or replace function public.owner_metrics()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare result jsonb;
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  with live as (
    select * from public.subscription_entitlements
    where plan <> 'free' and status in ('active','trialing')
  )
  select jsonb_build_object(
    'active_subscribers', (select count(*) from live),
    'by_plan', (select coalesce(jsonb_object_agg(plan, n), '{}'::jsonb) from (select plan, count(*) n from live group by plan) p),
    'recurring', (select coalesce(jsonb_agg(jsonb_build_object('currency', currency, 'subscribers', n, 'mrr_subunits', mrr, 'arr_subunits', mrr * 12)), '[]'::jsonb)
      from (select currency, count(*) n,
              round(sum(case when billing_interval = 'yearly' then amount_subunits / 12.0 else amount_subunits end))::bigint mrr
            from live where currency is not null and amount_subunits is not null group by currency) r),
    'cancelled_total', (select count(*) from public.subscription_entitlements where status = 'cancelled'),
    'cancelled_30d', (select count(*) from public.subscription_entitlements where status = 'cancelled' and cancelled_at > now() - interval '30 days'),
    'past_due', (select count(*) from public.subscription_entitlements where status = 'past_due'),
    'expired', (select count(*) from public.subscription_entitlements where status = 'expired'),
    'failed_payments', (select count(*) from public.payments where status = 'failed'),
    'revenue', (select coalesce(jsonb_agg(jsonb_build_object('currency', currency, 'payments', n, 'gross_subunits', gross, 'fees_subunits', fees, 'net_subunits', gross - fees)), '[]'::jsonb)
      from (select currency, count(*) n, sum(amount_subunits)::bigint gross, sum(coalesce(fees_subunits, 0))::bigint fees
            from public.payments where status = 'paid' group by currency) v)
  ) into result;
  return result;
end; $$;
revoke execute on function public.owner_metrics() from public, anon;
grant execute on function public.owner_metrics() to authenticated, service_role;