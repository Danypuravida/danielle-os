create table public.os_brain_dumps (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 title text not null default 'Meu brain dump' check (length(title)<=200),
 body jsonb not null default '{}'::jsonb check (jsonb_typeof(body)='object' and octet_length(body::text)<=3000000),
 revision integer not null default 1 check (revision>0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index os_brain_dumps_owner_updated on public.os_brain_dumps(user_id,updated_at desc);
alter table public.os_brain_dumps enable row level security;
create policy brain_dumps_select on public.os_brain_dumps for select to authenticated using ((select auth.uid())=user_id);
create policy brain_dumps_insert on public.os_brain_dumps for insert to authenticated with check ((select auth.uid())=user_id);
create policy brain_dumps_update on public.os_brain_dumps for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
grant select,insert,update on public.os_brain_dumps to authenticated;
revoke all on public.os_brain_dumps from anon;
