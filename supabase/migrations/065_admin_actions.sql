-- Historique de l'espace admin : chaque action (quota rendu, tokens offerts,
-- plan offert…) et chaque entrée confirmée par email. Qui, quoi, sur qui, pourquoi.
-- Lu/écrit uniquement côté serveur (clé service) → RLS activée, aucune policy.
create table if not exists public.admin_actions (
  id             uuid primary key default gen_random_uuid(),
  admin_user_id  uuid,
  admin_email    text,
  target_user_id uuid,
  action         text not null,
  details        jsonb not null default '{}'::jsonb,
  reason         text,
  created_at     timestamptz not null default now()
);
create index if not exists admin_actions_target_idx on public.admin_actions(target_user_id, created_at desc);
create index if not exists admin_actions_created_idx on public.admin_actions(created_at desc);
alter table public.admin_actions enable row level security;
