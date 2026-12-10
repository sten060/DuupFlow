-- Onboarding : volume de contenus que le user compte publier par semaine
-- (curseur, après la question des plateformes). Valeurs : "15-30", "30-60",
-- "60-120", "120-250", "250-500", "500-1000", "1000-2000", "2000+".
-- Écrit dans un update SÉPARÉ (api/onboarding/complete) : tant que cette
-- migration n'est pas appliquée, l'inscription continue de fonctionner.
alter table public.profiles
  add column if not exists onboarding_weekly_volume text;
