# Score d'unicité (estimation)

> **But** : dire à l'utilisateur, pour chaque copie, à quel point elle s'écarte de
> l'original **pour un détecteur de doublons**. C'est une **estimation** : personne
> ne connaît l'algorithme exact des plateformes.
>
> ⛔ Wording interdit partout (UI, API, MCP, docs) : « indétectable », « garanti », « 100 % safe ».

## 🧮 Le calcul

| Partie | Mesure | Poids |
|---|---|---|
| **Image** | 50 % pHash (structure de l'image) + 50 % CLIP (ce que « voit » une IA), moyenne sur toute la vidéo | 60 % |
| **Audio** | Empreinte façon Chromaprint (bits « Philips »), taux de bits différents | 40 % |
| **Métadonnées** | Checklist ✅/❌ : appareil, date, GPS, encodage | **ne compte pas** |

- **0 %** = identique · **100 %** = aussi différent qu'une autre vidéo du même créateur.
- **Sans son** → `audio = null`, `audio_applicable = false`, global = image seule.
- **Seuils** (`THRESHOLDS`) : ≥ 60 vert · 40–59 orange · < 40 rouge (`thresholds.ts`) (« Relancer avec plus d'intensité »).
- **Copies trop proches entre elles** (`PAIR_MIN`, 30 par défaut) : alerte sur les deux copies d'un même lot et d'une même source.

### Ce que le détecteur « pardonne » (volontairement)
Un vrai détecteur reconnaît une copie même retouchée. Le score cherche donc **le meilleur alignement** avant de mesurer, sinon il gonflerait l'unicité :
- **Miroir** : pHash comparé aussi à l'image retournée.
- **Coupe au début / vitesse** : on teste « même vitesse » et « ratio des durées », avec un décalage jusqu'à ±1,5 s ; pHash 3× plus dense que CLIP pour retrouver l'instant exact.
- **Audio** : vitesse ±10 %, décalage ±1,5 s, tonalité ±2 demi-tons.
- **Volume** : l'empreinte audio ignore le volume par construction → l'option « Volume aléatoire » ne bouge pas le score (elle reste utile contre d'autres contrôles).

## 🗂️ Fichiers

| Fichier | Rôle |
|---|---|
| `engine.ts` | Signature d'une vidéo (1 décodage ffmpeg + audio) et comparaison |
| `clip.ts` | Modèle CLIP (`Xenova/clip-vit-base-patch32`, q8) via `@huggingface/transformers`, chargé à la 1re utilisation |
| `queue.ts` | File d'attente en tâche de fond (1 calcul à la fois), liens durs pour garder source et copie lisibles |
| `store.ts` | Table `copy_uniqueness` (migration **067**, à appliquer à la main) — tolère son absence |

Branchements : `api/duplicate-video` (simple/avancé), `ai-dup/jobs.ts` (IA), `ai-editor/mcp-duplicate.ts` (MCP, texte dans `get_duplication`), `api-video-runner.ts` + `GET /api/v1/jobs/:id` (API publique, champ `uniqueness`), `POST /api/uniqueness` (dashboard), `dashboard/videos/uniqueness/Uniqueness.tsx` (pastilles, détail, résumé).

## ⚙️ Variables d'environnement

| Variable | Défaut | Effet |
|---|---|---|
| `UNIQ_DISABLED` | — | `1` coupe tout le calcul |
| `UNIQ_CONCURRENCY` | 1 | Calculs simultanés |
| `UNIQ_THREADS` | 2 | Fils du modèle CLIP |
| `UNIQ_DECODE_THREADS` | 2 | Fils de décodage ffmpeg |
| `UNIQ_DECODE_THREADS_HEAVY` | 4 | Fils de décodage au-delà du 1080p (4K) |
| `UNIQ_MAX_FRAMES` | 120 | Captures CLIP max (au-delà de 60 s, on espace) |
| `UNIQ_PH_REF` / `UNIQ_CLIP_REF` / `UNIQ_AUDIO_REF` | 0,42 / 0,35 / 0,45 | Distance qui vaut 100 % |
| `UNIQ_PAIR_MIN` | 30 | Seuil d'alerte entre deux copies |

## 📊 Calibration (11/12/2026)

5 vidéos (face cam, même face cam + texte, TikTok musique 60 s, sans son, 9:16 1080p 60 s), 1 copie par réglage via le vrai `processVideos`. Scores moyens (refs 0,42 / 0,35 / 0,45) :

| Réglage seul | Image | Audio | Global |
|---|---|---|---|
| Métadonnées, iPhone, réencodage, pixel magique, couleurs, watermark, grain, saturation, teinte | 0–6 | 0–2 | 0–4 |
| Audio bitrate, volume, égaliseur | 0 | 2–4 | 1 |
| Miroir | 28 (4 à 34 selon la vidéo) | 2 | 19 |
| Tremblement · zoom progressif · mouvement avancé doux / fort | 12 · 23 · 19 · 26 | 2 | 9 · 16 · 13 · 18 |
| Zoom ×1,10 · rotation 3° · bordure 40 px | 30–33 | 2 | 21–23 |
| Recadrage dynamique | 50 | 2 | 34 |
| Retournement vertical | 84 | 2 | 57 |
| Mouvement doux / fort (inclut un léger changement de vitesse) | 47 / 70 | 43 / 39 | 45 / 59 |
| Vitesse +5 % · coupe 0,5 s · pitch +1 demi-ton | 12 · 9 · 2 | 47 · 26 · 30 | 23 · 14 · 11 |
| **Preset Simple (avant le ton) Léger / Équilibré / Fort** | 49 / 48 / 72 | 39 / 34 / 40 | **46 / 43 / 61** |
| **Preset Simple Léger / Équilibré / Fort + ton de voix** (actuel) | 46 / 51 / 68 | 49 / 58 / 50 | **46 / 52 / 62** |
| **Preset Avancé TikTok SOFT / HARD** | 52 / 70 | 58 / 61 | **53 / 67** |
| **IA Invisible (spoofer seul)** | 5 | 2 | **4** |

Une seule copie par réglage et par vidéo → bruit d'environ ±10 points. Script : `.uniq-test/calibrate.ts` (hors dépôt).

## ⏱️ Temps de calcul (Mac M-series ; 2 fils, 4 au-delà du 1080p)

| Vidéo | Par copie |
|---|---|
| 12–15 s 1080p | ≈ 2–3 s |
| 60 s 576p | ≈ 3 s |
| 60 s 1080p | ≈ 5–6,5 s |
| 60 s 4K (copie H.264) | ≈ 8 s |
| 60 s 4K HDR HEVC 10 bits (**original**, 1 fois par lot) | ≈ 37 s |

## ⚠️ À savoir
- **1er calcul après un déploiement** : téléchargement du modèle (~90 Mo) depuis Hugging Face dans `OUT_BASE/.models` (≈ 30–50 s, une seule fois, gardé sur le volume).
- `@huggingface/transformers` est importé avec `webpackIgnore` (binaires natifs onnxruntime) → ne jamais le passer en import statique.
- Le calcul ne bloque **jamais** la livraison : il démarre après chaque copie, l'UI affiche « Calcul… » en attendant.
