-- EVENORA complete fresh-project schema baseline.
-- Generated from the repository's ordered Drizzle migrations so a new Supabase
-- project receives the full schema, security policies, billing setup and storage.
-- Existing Supabase projects must NOT blindly replay this baseline.


-- ===== Source: drizzle/migrations/0000_evenora_schema.sql =====
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  preferred_name text, country text, region text, language text default 'en',
  timezone text default 'UTC', currency text default 'USD', date_format text default 'YYYY-MM-DD',
  living_arrangement text, priorities text[] default '{}', onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "profile_select_own" on public.profiles for select to authenticated using ((select auth.uid())=id);
create policy "profile_insert_own" on public.profiles for insert to authenticated with check ((select auth.uid())=id);
create policy "profile_update_own" on public.profiles for update to authenticated using ((select auth.uid())=id) with check ((select auth.uid())=id);

create table public.life_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  title text not null check (char_length(title) between 1 and 300),
  kind text not null check (kind in (
    'task','bill','subscription','repair','document','home','warranty','vehicle',
    'appointment','health_admin','education','work','shopping','travel','goal',
    'contact','emergency','purchase','asset','other'
  )),
  due_date date, status text not null default 'open'
    check (status in ('open','in_progress','completed','cancelled','reported','scheduled','waiting','resolved')),
  notes text, amount numeric(12,2), currency char(3), recurrence text,
  priority text default 'normal' check (priority in ('low','normal','high','urgent')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index life_items_user_created_idx on public.life_items(user_id, created_at desc);
create index life_items_user_due_idx on public.life_items(user_id, due_date);
create index life_items_user_kind_idx on public.life_items(user_id, kind);
create index life_items_search_idx on public.life_items using gin (to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(notes,'')));
grant select, insert, update, delete on public.life_items to authenticated;
grant all on public.life_items to service_role;
alter table public.life_items enable row level security;
create policy "items_select_own" on public.life_items for select to authenticated using ((select auth.uid())=user_id);
create policy "items_insert_own" on public.life_items for insert to authenticated with check ((select auth.uid())=user_id);
create policy "items_update_own" on public.life_items for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy "items_delete_own" on public.life_items for delete to authenticated using ((select auth.uid())=user_id);

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  life_item_id uuid references public.life_items(id) on delete cascade,
  remind_at timestamptz not null, channel text not null default 'in_app'
    check (channel in ('in_app','email','push','sms')),
  status text not null default 'pending' check (status in ('pending','sent','cancelled','failed')),
  created_at timestamptz not null default now()
);
create index reminders_due_idx on public.reminders(remind_at) where status='pending';
create index reminders_user_idx on public.reminders(user_id);
create index reminders_item_idx on public.reminders(life_item_id);
grant select, insert, update, delete on public.reminders to authenticated;
grant all on public.reminders to service_role;
alter table public.reminders enable row level security;
create policy "reminders_own" on public.reminders for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

create table public.households (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  name text not null,
  created_at timestamptz not null default now()
);
create index households_owner_idx on public.households(owner_id);
grant select, insert, update, delete on public.households to authenticated;
grant all on public.households to service_role;
alter table public.households enable row level security;
create policy "households_owner_all" on public.households for all to authenticated using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);

create table public.household_members (
  household_id uuid references public.households(id) on delete cascade,
  user_id uuid,
  role text not null default 'member' check (role in ('owner','admin','member','viewer')),
  joined_at timestamptz not null default now(),
  primary key(household_id,user_id)
);
create index household_members_user_idx on public.household_members(user_id);
grant select on public.household_members to authenticated;
grant all on public.household_members to service_role;
alter table public.household_members enable row level security;
create policy "household_members_self_read" on public.household_members for select to authenticated using ((select auth.uid())=user_id);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  life_item_id uuid references public.life_items(id) on delete set null,
  storage_path text not null, file_name text not null, mime_type text,
  byte_size bigint, category text, expires_on date, created_at timestamptz not null default now()
);
create index documents_user_idx on public.documents(user_id);
create index documents_item_idx on public.documents(life_item_id);
grant select, insert, update, delete on public.documents to authenticated;
grant all on public.documents to service_role;
alter table public.documents enable row level security;
create policy "documents_own" on public.documents for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

create table public.integration_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  provider text not null, scopes text[] default '{}',
  status text not null default 'pending' check (status in ('pending','connected','revoked','error')),
  external_account_label text, connected_at timestamptz, created_at timestamptz not null default now()
);
create index integration_connections_user_idx on public.integration_connections(user_id);
grant select, insert, update, delete on public.integration_connections to authenticated;
grant all on public.integration_connections to service_role;
alter table public.integration_connections enable row level security;
create policy "integrations_own" on public.integration_connections for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

create table public.subscription_entitlements (
  user_id uuid primary key,
  plan text not null default 'free' check (plan in ('free','plus','family','pro')),
  status text not null default 'free' check (status in ('free','trialing','active','past_due','cancelled','expired')),
  provider text, provider_customer_id text, provider_subscription_id text,
  current_period_end timestamptz, updated_at timestamptz not null default now()
);
grant select on public.subscription_entitlements to authenticated;
grant all on public.subscription_entitlements to service_role;
alter table public.subscription_entitlements enable row level security;
create policy "entitlements_read_own" on public.subscription_entitlements for select to authenticated using ((select auth.uid())=user_id);

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  event_type text not null, entity_type text, entity_id uuid,
  details jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create index audit_events_actor_idx on public.audit_events(actor_id);
grant select on public.audit_events to authenticated;
grant all on public.audit_events to service_role;
alter table public.audit_events enable row level security;
create policy "audit_read_own" on public.audit_events for select to authenticated using ((select auth.uid())=actor_id);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id,preferred_name) values(new.id,coalesce(new.raw_user_meta_data->>'preferred_name',''))
    on conflict (id) do nothing;
  insert into public.subscription_entitlements(user_id,plan,status) values(new.id,'free','free')
    on conflict (user_id) do nothing;
  return new;
end; $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

create policy "private_docs_read_own" on storage.objects for select to authenticated
using (bucket_id='evenora-private' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "private_docs_insert_own" on storage.objects for insert to authenticated
with check (bucket_id='evenora-private' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "private_docs_delete_own" on storage.objects for delete to authenticated
using (bucket_id='evenora-private' and (storage.foldername(name))[1]=(select auth.uid())::text);

-- ===== Source: drizzle/migrations/0001_billing_roles_metrics.sql =====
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

-- ===== Source: drizzle/migrations/0002_payment_modes.sql =====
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

-- ===== Source: drizzle/migrations/0003_multi_currency.sql =====
create table public.fx_rates (
  currency text primary key check (currency ~ '^[A-Z]{3}$'),
  base_currency text not null check (base_currency ~ '^[A-Z]{3}$'),
  rate numeric not null check (rate > 0),
  fetched_at timestamptz not null default now()
);
grant select on public.fx_rates to authenticated;
grant all on public.fx_rates to service_role;
alter table public.fx_rates enable row level security;
create policy "fx_rates_read" on public.fx_rates for select to authenticated using (true);

create table public.provider_currencies (
  provider text not null,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'available' check (status in ('available','rejected')),
  checked_at timestamptz not null default now(),
  primary key (provider, currency)
);
grant select on public.provider_currencies to authenticated;
grant all on public.provider_currencies to service_role;
alter table public.provider_currencies enable row level security;
create policy "provider_currencies_read" on public.provider_currencies for select to authenticated using (true);

alter table public.plan_prices add column source text not null default 'set' check (source in ('set','converted'));
alter table public.plan_prices add column fx_rate numeric;
alter table public.plan_prices add column converted_at timestamptz;

alter table public.payments add column display_currency text check (display_currency ~ '^[A-Z]{3}$');
alter table public.payments add column display_amount_subunits integer;

alter table public.billing_settings add column base_currency text not null default 'NGN' check (base_currency ~ '^[A-Z]{3}$');

-- ===== Source: drizzle/migrations/0004_provider_currency_listed.sql =====
alter table public.provider_currencies drop constraint provider_currencies_status_check;
alter table public.provider_currencies add constraint provider_currencies_status_check check (status in ('listed','available','rejected'));
alter table public.provider_currencies alter column status set default 'listed';

-- ===== Source: drizzle/migrations/0005_account_verification.sql =====
create table public.account_verifications (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_verified_at timestamptz,
  next_due_at timestamptz not null,
  updated_at timestamptz not null default now()
);
alter table public.account_verifications enable row level security;
create policy "own verification status" on public.account_verifications for select to authenticated using (user_id = auth.uid());
grant select on public.account_verifications to authenticated;
grant all on public.account_verifications to service_role;

create table public.verification_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  succeeded boolean not null,
  reason text,
  created_at timestamptz not null default now()
);
create index verification_attempts_user_time on public.verification_attempts (user_id, created_at desc);
alter table public.verification_attempts enable row level security;
create policy "own verification attempts" on public.verification_attempts for select to authenticated using (user_id = auth.uid());
grant select on public.verification_attempts to authenticated;
grant all on public.verification_attempts to service_role;

-- The signed-in person's status, with the server's clock. Starts the first 7-day period on first use.
create or replace function public.my_verification_status()
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); row public.account_verifications;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  insert into public.account_verifications (user_id, last_verified_at, next_due_at)
  values (uid, null, now() + interval '7 days')
  on conflict (user_id) do nothing;
  select * into row from public.account_verifications where user_id = uid;
  return jsonb_build_object(
    'last_verified_at', row.last_verified_at,
    'next_due_at', row.next_due_at,
    'server_now', now(),
    'last_failed_at', (select max(created_at) from public.verification_attempts where user_id = uid and not succeeded),
    'recent_failures', (select count(*) from public.verification_attempts where user_id = uid and not succeeded and created_at > now() - interval '15 minutes')
  );
end $$;
revoke execute on function public.my_verification_status() from public, anon;
grant execute on function public.my_verification_status() to authenticated;

-- Server only: logs an attempt and, only when it succeeded, moves the dates forward using the server's clock.
create or replace function public.record_verification(_user_id uuid, _succeeded boolean, _reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.verification_attempts (user_id, succeeded, reason) values (_user_id, _succeeded, _reason);
  if _succeeded then
    insert into public.account_verifications (user_id, last_verified_at, next_due_at, updated_at)
    values (_user_id, now(), now() + interval '7 days', now())
    on conflict (user_id) do update set last_verified_at = now(), next_due_at = now() + interval '7 days', updated_at = now();
  end if;
end $$;
revoke execute on function public.record_verification(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.record_verification(uuid, boolean, text) to service_role;

-- Owner only: everyone's verification status.
create or replace function public.owner_verification_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'server_now', now(),
    'accounts', (select coalesce(jsonb_agg(a order by a.next_due_at nulls first), '[]'::jsonb) from (
      select u.email, v.last_verified_at, v.next_due_at,
        (select count(*) from public.verification_attempts t where t.user_id = u.id and not t.succeeded and t.created_at > now() - interval '30 days') as failed_30d,
        (select max(t.created_at) from public.verification_attempts t where t.user_id = u.id and not t.succeeded) as last_failed_at
      from auth.users u left join public.account_verifications v on v.user_id = u.id
      order by v.next_due_at nulls first limit 500) a),
    'failed_attempts', (select coalesce(jsonb_agg(f), '[]'::jsonb) from (
      select u.email, t.reason, t.created_at from public.verification_attempts t join auth.users u on u.id = t.user_id
      where not t.succeeded order by t.created_at desc limit 50) f)
  );
end $$;
revoke execute on function public.owner_verification_overview() from public, anon;
grant execute on function public.owner_verification_overview() to authenticated, service_role;

-- ===== Source: drizzle/migrations/0006_free_monthly_record_limit.sql =====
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

-- ===== Source: drizzle/migrations/0007_ai_feature_proposals.sql =====
CREATE TABLE public.feature_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  title text NOT NULL,
  summary text NOT NULL,
  user_value text NOT NULL,
  effort text NOT NULL CHECK (effort IN ('small', 'medium', 'large')),
  build_brief text NOT NULL,
  status text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'approved', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX feature_proposals_owner_created_idx ON public.feature_proposals (owner_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE ON public.feature_proposals TO authenticated;
GRANT ALL ON public.feature_proposals TO service_role;
ALTER TABLE public.feature_proposals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "feature_proposals_owner_select" ON public.feature_proposals
FOR SELECT TO authenticated
USING (owner_id = (select auth.uid()) AND public.has_role((select auth.uid()), 'admin'));

CREATE POLICY "feature_proposals_owner_insert" ON public.feature_proposals
FOR INSERT TO authenticated
WITH CHECK (owner_id = (select auth.uid()) AND public.has_role((select auth.uid()), 'admin'));

CREATE POLICY "feature_proposals_owner_update" ON public.feature_proposals
FOR UPDATE TO authenticated
USING (owner_id = (select auth.uid()) AND public.has_role((select auth.uid()), 'admin'))
WITH CHECK (owner_id = (select auth.uid()) AND public.has_role((select auth.uid()), 'admin'));

-- ===== Source: drizzle/migrations/0007_completion_activity.sql =====
-- Keep an append-only completion history so streaks remain accurate when an
-- item is reopened or later deleted. This is activity history, not a login streak.
create table if not exists public.life_item_completions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  life_item_id uuid references public.life_items(id) on delete set null,
  completed_at timestamptz not null default now()
);

create index if not exists life_item_completions_user_time_idx
  on public.life_item_completions(user_id, completed_at desc);

grant select on public.life_item_completions to authenticated;
grant all on public.life_item_completions to service_role;
alter table public.life_item_completions enable row level security;
drop policy if exists life_item_completions_select_own on public.life_item_completions;
create policy life_item_completions_select_own
  on public.life_item_completions for select to authenticated
  using ((select auth.uid()) = user_id);

-- Backfill one event for each record that was already completed when this
-- migration is applied. Future completions are recorded by the trigger below.
insert into public.life_item_completions(user_id, life_item_id, completed_at)
select user_id, id, updated_at
from public.life_items
where status = 'completed'
  and not exists (
    select 1 from public.life_item_completions existing
    where existing.life_item_id = public.life_items.id
  );

create or replace function public.record_life_item_completion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'completed' then
      insert into public.life_item_completions(user_id, life_item_id, completed_at)
      values (new.user_id, new.id, now());
    end if;
  elsif new.status = 'completed' and old.status is distinct from 'completed' then
    insert into public.life_item_completions(user_id, life_item_id, completed_at)
    values (new.user_id, new.id, now());
  end if;
  return new;
end;
$$;

drop trigger if exists life_items_record_completion on public.life_items;
create trigger life_items_record_completion
after insert or update of status on public.life_items
for each row execute function public.record_life_item_completion();
revoke execute on function public.record_life_item_completion() from public, anon, authenticated;


-- ===== Source: drizzle/migrations/0008_private_document_bucket.sql =====
-- Ensure the private bucket referenced by the existing document RLS policies exists.
insert into storage.buckets (id, name, public, file_size_limit)
values ('evenora-private', 'evenora-private', false, 10485760)
on conflict (id) do update
set public = false, file_size_limit = 10485760;

