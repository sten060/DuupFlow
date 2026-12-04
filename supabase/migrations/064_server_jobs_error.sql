-- Carnet des tâches : la RAISON d'un échec, pour l'espace admin (fiche client,
-- page « Problèmes »). Sans cette colonne le code marche quand même : l'écriture
-- de l'erreur est séparée et ignorée si la colonne manque.
alter table public.server_jobs add column if not exists error text;
