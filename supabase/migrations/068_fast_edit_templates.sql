-- Fast Edit — templates créés par les users.
--
-- Trois sources de templates dans le module :
--   · DuupFlow (de base)  → dans le code (src/lib/fast-edit/templates.ts) ;
--   · perso               → cette table, is_public = false ;
--   · bibliothèque publique → cette table, is_public = true (bouton « Rendre public »).
-- use_count = nombre de montages lancés avec le template (tous users confondus),
-- incrémenté par fast_edit_templates_used(). Sert au tri « plus / moins utilisés ».
--
-- Accès uniquement par le serveur (service role) : RLS activé, aucune policy.

create table if not exists public.fast_edit_templates (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references auth.users(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 60),
  overlay      jsonb not null,
  is_public    boolean not null default false,
  use_count    integer not null default 0,
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists fast_edit_templates_owner_idx on public.fast_edit_templates (owner_id, created_at desc);
create index if not exists fast_edit_templates_public_idx on public.fast_edit_templates (use_count desc) where is_public;

alter table public.fast_edit_templates enable row level security;

-- Incrément atomique des usages : { "<uuid>": <nombre de montages>, … }
create or replace function public.fast_edit_templates_used(uses jsonb)
returns void
language sql
security definer
set search_path = public
as $$
  update public.fast_edit_templates t
     set use_count = t.use_count + greatest(0, least(1000, (u.value)::int))
    from jsonb_each_text(uses) u
   where t.id::text = u.key;
$$;

revoke all on function public.fast_edit_templates_used(jsonb) from public, anon, authenticated;
