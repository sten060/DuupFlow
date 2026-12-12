-- Score d'unicité (estimation) : une ligne par copie vidéo produite.
-- Écrit en tâche de fond par src/lib/uniqueness/queue.ts, lu par le dashboard,
-- l'API (GET /v1/jobs/:id → files[].uniqueness) et le MCP (get_duplication).
--
-- scope     : dossier de sortie (clé de /api/out/<scope>/<fichier>) pour le
--             dashboard / le MCP, ou "api:<jobId>" pour l'API publique.
-- status    : pending (calcul en cours) | done | failed
-- metadata  : checklist { device, date, gps, encoding } → true/false (gps null = absent des deux)
-- alerts    : [{ type: "pair", with: "<fichier>", score: 23 }, …]
-- details   : distances brutes (pHash, CLIP, audio), pour recalibrer plus tard.
--
-- Tant que cette migration n'est pas appliquée, la duplication fonctionne
-- normalement : le calcul échoue en silence et aucun score n'est affiché.
create table if not exists public.copy_uniqueness (
  scope            text        not null,
  file_name        text        not null,
  user_id          uuid        references auth.users(id) on delete cascade,
  batch_id         text,
  mode             text,
  status           text        not null default 'pending',
  score_global     smallint,
  score_image      smallint,
  score_audio      smallint,
  audio_applicable boolean,
  metadata         jsonb,
  alerts           jsonb       not null default '[]'::jsonb,
  details          jsonb,
  compute_ms       integer,
  error            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  primary key (scope, file_name)
);

create index if not exists copy_uniqueness_batch_idx on public.copy_uniqueness (batch_id);
create index if not exists copy_uniqueness_user_idx on public.copy_uniqueness (user_id, created_at desc);

-- Accès service-role uniquement (le serveur filtre par dossier autorisé).
alter table public.copy_uniqueness enable row level security;
