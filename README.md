# PRB Batucada

Application de révision pour les musiciens de la batucada Peaux Rouges Bateria.
Android d'abord, hors connexion, tout en local, aucune dépendance externe, budget nul.

## Ce que fait cette version

- **Morceaux** : Funk, Nago et Tippy Reggae retranscrits depuis les partitions du Drive (tourne, intro, breaks, arrêts, fin) ;
  Danse du feu (Samba) avec son déroulement et ses signes ; les 7 autres morceaux listés « à numériser ».
- **Lecteur de révision** : grille synchronisée façon partition papier (une ligne par voix, mesures numérotées),
  tempo de 40 à 220 bpm (le réglage est mémorisé pour chaque morceau), métronome, décompte, niveau base ou avancé,
  couper une voix ou l'écouter seule (M/S), « Mon pupitre seul » et « Sans moi » (jouer par-dessus),
  boucle sur une plage de mesures (toucher les numéros de mesure).
- **Morceau complet** : intro, tourne, chaque break séparé par N tours de tourne (réglable), break de fin.
- **Mestre virtuel** : la tourne tourne, on touche un break, il part au tour suivant avec son signe affiché en grand,
  puis retour à la tourne. Le mode automatique choisit les breaks au hasard après 2 à 4 tours.
- **Scan** : photo d'une grille, reconnaissance locale (hampes, têtes ■ ● ✕, hampes longues/courtes de l'agogô),
  validation case par case, choix de l'instrument par ligne, écoute immédiate, enregistrement sur le téléphone.
- **Édition** : tous les morceaux se modifient dans l'appli (« Modifier les partitions »). Palette de frappes, peinture au doigt
  ou à la souris, clavier sur PC (flèches, lettre de la frappe, Suppr, Espace, Ctrl+Z), mesures à copier / dupliquer, temps à redécouper,
  versions base / avancé, phrases enchaînées, nouvelles parties et nouveaux morceaux. Enregistrement automatique, annuler / rétablir.
  Un morceau de référence modifié est gardé à part sur l'appareil : « Revenir à la référence » efface les modifications.
- **Break poum / tchac** : une seule grille à deux sons, chantée, écrite ou photographiée. Poum va à la ligne Graves (surdos, basse de
  la timba), tchac à la ligne Aigus. « Options » permet de la répartir en une ligne par instrument.
- **Partition depuis un audio** : micro ou fichier, instrument seul ou rythme chanté. L'appli repère les motifs répétés, en déduit
  le tempo et la grille, puis on corrige (sensibilité, premier temps, une ou deux frappes) en comparant à l'oreille.
- **Signes** : répertoire des signes et quiz « quel break annonce ce signe ? », photo du geste possible pour chaque break.
- **Sons** : tout est synthétisé (Web Audio), sauf le repique (`sons/`, baguette en bois et main, tirés d'un enregistrement de la troupe). On peut enregistrer ou importer un minimum de sons par instrument
  (`RECORD` dans `instruments.js`) ; les autres frappes en sont déduites (`DERIVE` dans `audio.js`).
- **Voix** : une ligne « Voix » place des mots criés (« Luz ! ») dans la grille, un `v` par cri, mots dans `v.words`. Chaque mot peut
  être enregistré dans Réglages ; sinon l'appli le joue en synthèse.
- **Base de données** : tout le contenu de l'appareil (morceaux, réglages, sons, photos) se télécharge en un fichier JSON et se recharge
  à chaud, en ajout ou en remplacement, avec aperçu avant et annulation après. Un morceau seul se télécharge depuis sa fiche.

## Choix techniques

**PWA en JavaScript natif (modules ES, sans build).** Une PWA s'installe sur Android depuis Chrome, fonctionne
hors connexion grâce au service worker, accède à la caméra, au micro et au stockage local, et ne coûte rien à
publier. Pas de framework ni de bundler : le code se lit et se modifie directement, et il n'y a aucune dépendance
à maintenir. Si un vrai APK devient utile (Play Store, accès natif), le même dossier s'emballe tel quel avec
Capacitor.

| Fichier | Rôle |
|---|---|
| `js/model.js` | Modèle de données et compilation d'une partie en événements sonores |
| `js/songs.js` | Bibliothèque de référence, retranscrite des partitions du Drive |
| `js/instruments.js` | Instruments, groupes (aigus, graves, tous), frappes |
| `js/audio.js` | Synthèse des frappes, samples perso, séquenceur à anticipation (planification Web Audio) |
| `js/conductor.js` | Enchaînement : boucle, morceau complet, mestre virtuel |
| `js/omr.js` | Reconnaissance de grille manuscrite (aucune dépendance) |
| `js/transcribe.js` | Audio vers grille : attaques, motifs répétés, tempo, calage (sans DOM, testable dans Node) |
| `js/backup.js` | Export, vérification et rechargement de la base |
| `js/store.js`, `js/state.js` | IndexedDB (morceaux perso, sons, photos de signes, réglages) |
| `js/views/*` | Écrans : lecteur, éditeur, import audio, scan, signes, réglages |
| `sw.js`, `manifest.webmanifest` | Installation et mode hors connexion |

### Modèle de données

```
Song   { id, name, style, subdivision: 4 | 3, beatsPerBar, tempo: {default,min,max},
         origin: drive | scan | perso, order: [partId], parts: [Part] }
Part   { id, kind: intro | tourne | break | arret | conversation | fin, name,
         sign: { text, drawing? }, partial?, voices: [Voice], confidence? }
Voice  { id, inst, label, level?: base | avance, slot?, pattern | seq: [{label, pattern, times}] }
```

Une grille s'écrit un mot par temps, un caractère par frappe : `s.s. x.o. .oo. xo.o`.
Les caractères d'un temps se répartissent uniformément, donc `...` = triolet et `oooooooo` = triples croches,
ce qui gère le ternaire (Nago) et les passages rapides sans cas particulier.
Symboles : `s` ■ frappe pleine, `o` ● frappe normale, `x` ✕ étouffée/rim/slap, `b` bord, `f` fla, `g` fantôme,
`h`/`l` cloche aiguë/grave, majuscule = accent, `.` silence.

- **Tourne** : chaque voix boucle sur sa propre longueur (PPCM), donc une phrase d'agogô de 4 mesures tourne
  au-dessus d'un surdo de 2 mesures.
- **Break partiel** (`partial: true`) : les pupitres absents de la grille continuent la tourne.
- **Enchaînement de phrases** (`seq`) : Nago, tamborims (Tamb 3 ×1, Tamb 1 ×2, Tamb 2 ×3).
- **Niveaux** : les voix d'un même `slot` sont des alternatives base / avancé.
- **Prévu pour le mestre** (plus tard) : `origin`, `order` (déroulement), signes, copies perso éditables.
  Le partage pourra se faire en échangeant ces mêmes fichiers JSON.

## L'essayer sur Android

Ouvrir https://jeromesivadier.github.io/prb-batucada/ dans Chrome, puis choisir « Installer l'application » dans le menu.
Après la première ouverture, l'appli fonctionne hors connexion.

En local, téléphone branché en USB : `npx serve .` sur le PC, `adb reverse tcp:3000 tcp:3000`,
puis ouvrir `http://localhost:3000` sur le téléphone.

## Version minifiée

`npm install` puis `npm run build` fabrique `dist/` : un seul fichier JS et un seul CSS, minifiés, avec un nom de cache calculé tout seul. À chaque push sur `main`, GitHub Actions refait ce build et le pousse sur la branche `gh-pages`. Pour que le site serve cette version : Settings > Pages > branche `gh-pages`, dossier `/ (root)`. Tant que le site est servi depuis `main`, il faut encore changer `CACHE` dans `sw.js` à la main.

## Publier une mise à jour

GitHub Pages sert la racine de la branche `main`. À chaque version, changer `CACHE` dans `sw.js`
(`prb-v12`, puis `prb-v13`…) : sans cela, les téléphones gardent l'ancienne version en cache.

## v12 : boutons M et S

- M (muet) et S (solo) marchent aussi avec « Mon pupitre seul » et « Sans moi » ; légende sous la grille.

## v10 : ternaire, sons et tempos

- Nago : premier appui de chaque temps marqué, croches suivantes allégées, surdos plus courts ; le métronome bat le ternaire.
- Djembé fusionné avec la timba. Sons à enregistrer réduits au minimum, le reste est déduit.
- Tempos : Funk 80, Swing 150, Ayo 150. Décompte désactivé par défaut.
- Zoukaé : caisses de la tourne (base et avancé) et break à nommer.

## v7 : Nago et Samba

- Nago : départ à 92 bpm, phrases de tamborim répétées 1, 2 et 3 fois.
- Samba : 163 bpm (vidéo de Toulouse 2023).

## v6 : tempos et déroulés relevés sur les vidéos 2024

- Tempos de référence : Zoukaé 146, Ayo 118, Gwadalada 157.
- Le « morceau complet » suit l'ordre des breaks joué aux Festéjades 2024 pour ces trois morceaux.
- Ajouts relevés à l'oreille, à confirmer : corcovado (Zoukaé), break de fin (Ayo), passage sans surdos et fin (Gwadalada).

## Tests faits

- Les 4 morceaux saisis passent la validation (symboles, nombre de temps).
- Parcours complet dans Chrome mobile (390 px) et sur grand écran, sans erreur console : accueil, fiche, lecteur,
  mestre virtuel, scan, signes, réglages.
- Reconnaissance testée sur 9 photos réelles du Drive : la tourne de surdo Funk est lue sans erreur ; Nago
  (ternaire, 9 lignes) et Tippy Reggae sont lus en grande partie ; les photos de travers ou chargées
  (caisse Funk, break chut) demandent des corrections. C'est le rôle de l'écran de validation.
