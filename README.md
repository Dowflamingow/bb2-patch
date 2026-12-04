# Boundless Black 2 en français · patcheur en ligne

Site du patch de traduction française de **Boundless Black 2** (hack de Magickappy), traduction par **Dowflamingow**.

Le joueur dépose sa ROM anglaise du hack : le site reconnaît sa version (par son empreinte CRC32), propose les patchs
disponibles pour cette version (le plus récent est recommandé), applique le patch dans le navigateur et télécharge la ROM
française vérifiée. La ROM n'est jamais envoyée sur internet. Aucune ROM n'est fournie.

## Ajouter un nouveau patch

1. Mets le fichier `.bps` dans le dossier [`patchs/`](patchs) (sur GitHub : *Add file → Upload files*).
2. Nomme-le comme les autres : `Boundless Black 2 v1.0.9 - Traduction FR (RC3).bps`
   - `v1.0.9` = version du hack anglais ;
   - `(RC3)` = version de la traduction (`beta 2`, `RC1`, `v1.0`…).
3. Envoie (*Commit changes*). Le site se met à jour tout seul en une minute ou deux (onglet *Actions*).

Rien d'autre à faire : les empreintes sont lues dans le patch lui-même, et la dernière version de chaque version du hack
est mise en avant (ordre : bêta < RC < version finale). Pour retirer un patch, supprime son fichier.

## Contenu

- `site/` : les pages (`index.html` = patcheur, `guide.html` = guide complet), `bps.js` (moteur BPS), `worker.js`.
- `patchs/` : les patchs officiels.
- `outils/generer_site.py` : construit le site et la liste des patchs (`patchs.json`), lancé par GitHub à chaque envoi.
- `outils/test_bps.mjs` : test du moteur sur une vraie ROM (`node outils/test_bps.mjs <ROM> <patch> <CRC FR>`).

Pokémon appartient à Nintendo, Game Freak et The Pokémon Company. Boundless Black 2 appartient à ses auteurs.
