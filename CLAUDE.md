# Jeux pour iPhone Duo

Trois jeux web pensés pour l'iPhone Duo (écran pliable). Projet de Thomas (GitHub `buje`), maintenu par Claude.

- En ligne : https://buje.github.io/jeux-duo/ (GitHub Pages, branche `main`, racine). La racine est une page d'accueil qui liste les jeux.
- `air-hockey/` : air hockey, téléphone ouvert à plat, le pli est le filet. https://buje.github.io/jeux-duo/air-hockey/
- `ne-cligne-pas/` : jeu d'horreur piloté par les yeux (caméra avant), téléphone plié. https://buje.github.io/jeux-duo/ne-cligne-pas/ (et `test.html`, page de mesure de la détection, hors accueil).
- `tete-du-lutin/` : jeu de Noël, Simon de grimaces lues par la caméra avant, photos et montage à partager. https://buje.github.io/jeux-duo/tete-du-lutin/ (`?mesures` affiche les scores des grimaces en direct).
- `shared/` : ce que les jeux ont en commun (`sound.js` moteur audio, `ui.css` panneaux et boutons).
- `tests/` : tests des jeux.
- Conception du air hockey : `docs/superpowers/specs/2026-11-16-air-hockey-duo-design.md`
- Plan et avancement : `docs/superpowers/plans/2026-11-16-air-hockey-duo.md`

## Organisation

Un dossier par jeu à la racine, avec son `index.html`, son `src/` et son `src/version.js`. La page d'accueil liste les jeux. Pour ajouter un jeu : un dossier, une carte dans `index.html`, un lien dans `tests/accueil-smoke.py`. Le dépôt s'appelait `air-hockey-duo` jusqu'au 10/12/2026 (les anciennes adresses du site ne redirigent pas). Il contenait un flipper plié, retiré le 10/12/2026 à la demande de Thomas (encore dans l'historique git, commit 7cc83b1).

## Règles du dépôt

- Zéro build. JavaScript en modules ES, WebGL2 sans bibliothèque. Une seule dépendance, PeerJS (`air-hockey/vendor/peerjs.min.js`), chargée uniquement pour le jeu à distance. Exception pour `ne-cligne-pas` : three.js 0.187 réduit (`vendor/three.min.js`, fait une fois avec esbuild depuis la liste d'exports utilisés dans `renderer.js` et `figure.js`) et MediaPipe en ligne.
- Dans `air-hockey/src/` : `physics.js`, `game.js`, `ai.js`, `display.js`, `netgame.js` sont purs : ni DOM ni WebGL. Tout changement y est couvert par un test.
- Les `renderer.js` lisent l'état du jeu et ne le modifient jamais.
- Tous les réglages de jeu sont dans le `config.js` de chaque jeu.
- Aucune dimension d'appareil en dur. Le filet reste au centre de l'écran.
- Textes en français. Pas de tiret cadratin, pas de virgule avant « et ».

## Avant chaque mise en ligne

1. Mettre à jour la date dans le `src/version.js` de chaque jeu modifié (heure de La Réunion).
2. `npm test`, `npm run smoke` (air hockey), `python3 tests/accueil-smoke.py` (page d'accueil), `python3 tests/veilleuse-smoke.py` (ne cligne pas, partie complète) et `python3 tests/formats-smoke.py` (ne cligne pas sur téléphone, tablette, ordinateur et pliable), `python3 tests/lutin-smoke.py` (la tête du lutin) : tout doit passer. Si le jeu à distance est touché : `python3 tests/net-smoke.py` (demande `npm i peer` dans `/tmp/pj`).
3. Pousser sur `main`. Thomas teste sur son iPhone Duo, le jeu ne se valide pas en local.
4. Vérifier en ligne : `python3 tests/smoke.py https://buje.github.io/jeux-duo/air-hockey/` et `python3 tests/accueil-smoke.py https://buje.github.io/jeux-duo/`.

## À savoir

- Ne cligne pas, règles (`game.js`, pur) : la Veilleuse avance d'un pas par clignement, ou en continu si le joueur ferme les yeux ou tourne la tête. Elle ne bouge jamais quand on la regarde. Huit portes de plus en plus longues (`GAME.doors`) : repos de 4 s, 3 s, 2 s puis plus aucun à partir de la quatrième. Une erreur coûte un pas dès la première porte, le temps écoulé aussi (avec une courte extinction de la lumière). À partir de la quatrième, les touches changent de place toutes seules (`drift`). Chrono par verrou (`GAME.clock`, large sur les trois premières portes avec `ease`), réglé en simulant quatre niveaux de joueurs : un joueur moyen (1,05 s par symbole) cale vers la porte 5, un bon (0,85) vers la 6, un très fort (0,68) gagne environ 6 fois sur 10. Réglages dans `config.js`.
- Ne cligne pas, prise en main (retour de Thomas du 10/12/2026 : règles incomprises, erreurs en cascade) : écran de placement (`placement.js`, angle par le capteur si utilisable et position du visage), entraînement sans danger à la première partie, une erreur ne remet pas le code à zéro (elle coûte un pas), les touches glissent et ne répondent pas pendant le mouvement. La plage idéale de 100 à 125° est une estimation à confirmer sur l'appareil.
- Ne cligne pas, détection (`blink.js`, pur) : testée sur le Duo de Thomas le 10/12/2026 (60 analyses par seconde, 10 sur 10). Ses scores sont dans `tests/fixtures/yeux-duo.json` et rejoués par les tests. Un clignement se distingue d'un regard qui descend par la vitesse de réouverture. Le seuil est une part de la course restante de la paupière, pas une valeur fixe : regard baissé, la course est plus courte (bug de la porte 7, 10/12/2026). Les trois clignements du début règlent le niveau fermé. Le sommet doit arriver tout près du niveau fermé (`margin`), sinon un coup d'œil vers les touches ou d'une rangée à l'autre compte comme un clignement : vérifier les deux sens (vrais vus, faux absents) avant de toucher à ces réglages. `watchCamera` relance une caméra figée. L'écran de fin permet de copier les mesures de la partie.
- Ne cligne pas, rendu : deux vues d'une même scène, le haut est une fenêtre qui suit la tête, le bas est le sol vu d'en haut. Les touches sont dans le plan de l'écran, donc sans décalage au toucher. Les ombres ne sont recalculées qu'à chaque pas.
- Ne cligne pas, créature (`figure.js`) : six images faites avec Gemini à la demande de Thomas (la version 3D par code ne faisait pas assez peur), détourées dans `img/`, posées sur des surfaces bombées (`sprites.js`, généré : taille, relief, flamme). Une pose par pas dans `POSES`. Les poses proches sont à cheval sur le pli : une seule image coupée à la même ligne (`fold`), lumière peinte identique des deux côtés, partie haute dans le plan de l'écran au niveau du pli. Ne pas les rééclairer avec les lampes, sinon la coupure se revoit. Pour rajouter une pose : fond vert uni, même personnage (infirmière de nuit victorienne, voile déchiré, peau craquelée, yeux noirs).
- Ne cligne pas, scores (`scores.js`) : 10 meilleurs sur le téléphone et lien de défi `?defi=score&par=nom`, sans serveur. Les scores d'un lien sont déclaratifs.
- Ne cligne pas, fin cachée (`party.js`, pur) : derrière la huitième porte, Dodo danse à chaque clignement et s'endort quand on ferme les yeux. `?fin` y mène directement après les trois clignements.
- Ne cligne pas, tests : `python3 tests/yeux-smoke.py` et `python3 tests/veilleuse-smoke.py` (voir `tests/fausse_camera.py`). MediaPipe 0.10.14 (Apache 2.0) vient de jsDelivr et le modèle de Google, l'analyse est locale. Le code de willrigby/duholo n'a pas de licence : ne rien en copier.
- Air hockey à distance : `air-hockey/src/netgame.js` (protocole, pur) et `air-hockey/src/net.js` (transport PeerJS). Chaque téléphone se voit joueur 0 et tout est retourné à l'arrivée. Le palet est calculé par le téléphone du camp où il se trouve, qui passe la main au filet (message `h`). Seul celui qui a la main compte les buts. Le canal doit rester fiable et ordonné. La mise en relation passe par le service public gratuit de PeerJS (choix de Thomas, qui ne veut rien héberger) : aucune garantie de disponibilité.
- Les deux téléphones jouent sur la même forme de table (la moins allongée des deux), d'où des bandes noires sur l'écran le plus allongé.
- Sons : `shared/sound.js` (moteur) et le `audio.js` de chaque jeu, synthétisés avec Web Audio, déclenchés par les événements du jeu. La démo derrière le menu est muette.
- Vibrations : impossibles en web sur iPhone (Safari n'a pas `navigator.vibrate` et l'astuce de l'interrupteur a été corrigée par Apple dans iOS 26.5). `air-hockey/src/haptics.js` ne sert qu'aux navigateurs Android. Le vrai retour haptique demande une app native.
- Safari n'expose le pli que derrière des feature flags : le jeu déduit fermé ou ouvert de la taille de fenêtre (`classify` dans `air-hockey/src/display.js`).
- Le ressenti (tactile, gestes système, chauffe, fluidité) ne se juge que sur l'appareil de Thomas. Lui demander ses retours plutôt que deviner.
- Ne cligne pas : `ne-cligne-pas/src/device.js` reconnaît l'appareil (`fold`, `phone`, `tablet`, `desktop`) et contient tous les textes qui en dépendent. Le réglage d'inclinaison et l'autorisation du capteur n'existent que pour `fold`. Sur ordinateur et tablette le jeu est une colonne centrée. Téléphone couché : partie en pause et écran « Tourne le téléphone ».
- La tête du lutin : les règles sont de Thomas (suite qui grandit d'une grimace par manche, 3 essais en tout, photo à chaque grimace validée, montage final avec bonnet et décor de Noël). `faces.js` et `game.js` sont purs. Les seuils des grimaces sont dans `config.js` et n'ont pas encore été réglés sur de vrais visages. Joues gonflées et langue tirée ne sont pas reconnues par MediaPipe, d'où leur absence. Images du lutin, du bonnet et du décor : Gemini (réflexion élevée), le lutin vient d'une planche 3 x 3 découpée. Aucun id d'élément ne doit s'appeler `dbg` : MediaPipe plante.
- Détection du visage : `shared/landmarker.js` sert aux deux jeux à caméra. Il démarre sur la carte graphique puis bascule seul sur le processeur si aucun visage n'est trouvé en 2,5 s ou si la détection plante (cas de certains Android). `?cpu` dans l'adresse force le processeur. Les messages d'erreur de caméra y sont aussi, dont celui des navigateurs intégrés aux applis.
