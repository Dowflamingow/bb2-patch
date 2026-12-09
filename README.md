# Boundless Black 2 · patcheur de traductions en ligne

Site des patchs de traduction de **Boundless Black 2** (hack de Magickappy) : https://dowflamingow.github.io/bb2-patch/

- Français : **Dowflamingow** · Deutsch : **Kyookey**

Le joueur choisit sa langue, dépose sa ROM anglaise du hack : le site reconnaît sa version (par son empreinte CRC32),
propose les patchs de sa langue pour cette version (le plus récent est recommandé), applique le patch dans le navigateur
et télécharge la ROM traduite vérifiée. La ROM n'est jamais envoyée sur internet. Aucune ROM n'est fournie.

Le site convertit aussi les sauvegardes : les Pokémon sans surnom prennent leur nom dans la langue choisie (outil de
**Kyookey**, `site/save.js`).

## Ajouter ou retirer un patch

**Le plus simple : la page admin** https://dowflamingow.github.io/bb2-patch/admin/ (mot de passe commun des chefs de
langue). On y choisit la langue, le `.bps`, la version de la traduction ; le site se met à jour en deux minutes.

Sinon, à la main : mets le `.bps` dans `patchs/<code langue>/`, nommé `Boundless Black 2 v1.0.9 - Deutsch (v0.15).bps`
(`v1.0.9` = version du hack anglais, `(v0.15)` = version de la traduction). Ordre des versions : bêta < RC < finale.
Une même version peut avoir un patch par ROM de départ : `… - Japanese from JP Black 2 (v0.14).bps` part de Noir 2 japonais
(le site choisit le patch d'après l'empreinte de la ROM déposée ; le texte après « from » s'affiche dans l'onglet Vérifier).
Les ROM « trimmées » (moins de 512 Mo) sont complétées avec des 0xFF avant d'être reconnues.

## Ajouter une langue

1. Copie `langues/fr.json` en `langues/<code>.json` (ex. `es.json`) et traduis les textes. Une clé absente reprend le
   texte français ; un texte vide (`traduit_html`, `limites_html`, `video_url`) cache la rubrique.
2. Crée le dossier `patchs/<code>/` avec au moins un patch. La langue apparaît alors sur la page d'accueil et dans l'admin.
3. Pour le convertisseur de sauvegarde : `python outils/noms_depuis_rom.py "<ROM traduite>.nds" <code>` (crée
   `noms/<code>.json`). Sans ce fichier, la rubrique n'apparaît pas pour cette langue.

## Contenu

- `site/patcheur.html`, `site/guide.html` : modèles communs à toutes les langues (le français est la base : une
  nouveauté ajoutée au modèle s'applique à toutes les langues). `site/accueil.html` : choix de la langue.
  `site/admin.html` : page admin. `bps.js` (moteur BPS), `worker.js`, `save.js` (convertisseur de sauvegarde).
- `noms/` : noms d'espèces par langue (lus dans les ROM), pour le convertisseur.
- `langues/` : les textes de chaque langue. `patchs/` : les patchs officiels, un dossier par langue.
- `admin/cle.json` : la clé GitHub de l'admin, chiffrée avec le mot de passe commun. Pour la créer ou changer le mot
  de passe : https://dowflamingow.github.io/bb2-patch/admin/?setup
- `outils/generer_site.py` : construit le site, lancé par GitHub à chaque envoi.
- `outils/test_bps.mjs` : test du moteur sur une vraie ROM (`node outils/test_bps.mjs <ROM> <patch> <CRC attendu>`).
- `outils/test_save.mjs` : test du convertisseur sur une copie de sauvegarde (`node outils/test_save.mjs <save> <code>`).

Pokémon appartient à Nintendo, Game Freak et The Pokémon Company. Boundless Black 2 appartient à ses auteurs.
