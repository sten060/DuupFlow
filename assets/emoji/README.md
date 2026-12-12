# Emojis Apple (moteur de rendu)

`apple-64/` = images PNG 64 px des emojis Apple, copiées du paquet npm
`emoji-datasource-apple@16.0.0` (licence MIT, voir `apple-64-LICENSE`).

Le moteur (`src/lib/ai-editor/render.ts`, `emojiImage`) les lit EN PREMIER :
aucun téléchargement, donc jamais d'emoji d'un autre style (Microsoft / Twitter)
à cause d'un réseau lent. Le CDN ne sert plus que de secours.

Mise à jour : `npm pack emoji-datasource-apple@<version>`, extraire
`package/img/apple/64` ici, et monter `APPLE_BASE` à la même version.
