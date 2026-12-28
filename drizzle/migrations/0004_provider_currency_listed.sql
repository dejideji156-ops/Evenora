alter table public.provider_currencies drop constraint provider_currencies_status_check;
alter table public.provider_currencies add constraint provider_currencies_status_check check (status in ('listed','available','rejected'));
alter table public.provider_currencies alter column status set default 'listed';