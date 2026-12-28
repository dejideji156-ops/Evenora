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