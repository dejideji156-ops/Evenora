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