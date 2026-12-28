-- Ensure the private bucket referenced by the existing document RLS policies exists.
insert into storage.buckets (id, name, public, file_size_limit)
values ('evenora-private', 'evenora-private', false, 10485760)
on conflict (id) do update
set public = false, file_size_limit = 10485760;
