-- Carnet des tâches longues du serveur (duplications, rendus, exports…).
--
-- Pourquoi : ces tâches ne vivaient que dans la mémoire du serveur. À chaque
-- mise à jour (redéploiement Railway), le serveur s'éteignait et oubliait tout :
-- le client restait sur « en cours » et le quota RÉSERVÉ au départ n'était
-- jamais rendu. Avec ce carnet, une tâche interrompue est retrouvée (par le
-- serveur qui s'éteint, ou à défaut par le suivant), son quota non livré est
-- rendu UNE seule fois, et le client est prévenu dans la cloche.
--
-- Lecture / écriture : service role uniquement (aucune policy pour les users).

CREATE TABLE IF NOT EXISTS public.server_jobs (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID        REFERENCES auth.users(id) ON DELETE CASCADE,
  kind          TEXT        NOT NULL,              -- video_dup, image_dup, ai_editor_render…
  label         TEXT,                              -- nom lisible (fichier, variante…)
  status        TEXT        NOT NULL DEFAULT 'running', -- running | done | failed | stopped | interrupted
  quota_type    TEXT,                              -- videos | images | ai_signatures (null = rien de réservé)
  reserved      INTEGER     NOT NULL DEFAULT 0,    -- unités réservées au départ
  delivered     INTEGER     NOT NULL DEFAULT 0,    -- unités réellement livrées
  trial_credit  BOOLEAN     NOT NULL DEFAULT FALSE,-- réservation payée par un crédit d'essai
  refunded      INTEGER     NOT NULL DEFAULT 0,    -- unités rendues à l'interruption
  boot_id       TEXT,                              -- instance du serveur qui exécute la tâche
  notified      BOOLEAN     NOT NULL DEFAULT FALSE,-- le client a vu l'avis d'interruption
  heartbeat_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),-- « je tourne encore » (toutes les minutes)
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at   TIMESTAMPTZ
);

-- Balayage des tâches orphelines : uniquement celles encore « running ».
CREATE INDEX IF NOT EXISTS server_jobs_running_idx
  ON public.server_jobs (heartbeat_at) WHERE status = 'running';
-- Avis d'interruption à montrer au client.
CREATE INDEX IF NOT EXISTS server_jobs_unnotified_idx
  ON public.server_jobs (user_id) WHERE status = 'interrupted' AND notified = FALSE;

ALTER TABLE public.server_jobs ENABLE ROW LEVEL SECURITY;
