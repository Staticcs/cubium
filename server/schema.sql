-- Run once in the Supabase SQL editor. Only the server's service key can read or write this table.
create table if not exists public.game_kv (key text primary key, value jsonb not null, updated_at timestamptz not null default now());
alter table public.game_kv enable row level security;
revoke all on public.game_kv from anon, authenticated;
-- One call saves everything together, so a payment and its plot can never be half-saved.
create or replace function public.game_save(ups jsonb, dels text[]) returns void language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.game_kv (key, value) select x->>'key', x->'value' from jsonb_array_elements(ups) x
  on conflict (key) do update set value = excluded.value, updated_at = now();
  delete from public.game_kv where key = any(dels);
end $$;
revoke all on function public.game_save(jsonb, text[]) from public, anon, authenticated;
grant execute on function public.game_save(jsonb, text[]) to service_role;
