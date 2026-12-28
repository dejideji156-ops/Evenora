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
