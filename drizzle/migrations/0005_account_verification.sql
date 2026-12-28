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