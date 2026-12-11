# Jeux pour iPhone Duo

Trois jeux web pensés pour l'écran pliable de l'iPhone Duo.

**Jouer :** https://buje.github.io/jeux-duo/

## La tête du lutin

Le lutin montre une suite de grimaces, tu la refais dans l'ordre et elle grandit à chaque manche. Trois essais. Une photo à chaque grimace réussie, avec un bonnet de Noël, puis un montage à partager.

## Ne cligne pas

Elle n'avance que quand tu ne la vois pas. La caméra avant repère tes clignements, l'image reste sur le téléphone. Peut faire sursauter.

Sur Duo, plie le téléphone comme un ordinateur portable. Marche aussi sur un téléphone classique tenu en main, une tablette ou un ordinateur avec webcam.

## Air Hockey Duo

Ouvre le téléphone, pose-le à plat sur la table : le pli de l'écran est le filet.

- Duel à deux, un joueur de chaque côté, premier à 7.
- Solo contre une IA, trois niveaux.
- À distance contre un ami sur un autre téléphone : un code à 4 lettres ou un lien, sans compte.
- Fonctionne aussi sur un autre téléphone, une tablette ou un ordinateur.

Pour le plein écran sur iPhone : Partager, puis « Sur l'écran d'accueil ».

## Développement

Aucune dépendance et aucune étape de build. Servir le dossier avec n'importe quel serveur statique.

```
npm test        # physique, règles, géométrie
npm run smoke   # air hockey dans Chrome sans écran
python3 tests/accueil-smoke.py   # page d'accueil
python3 tests/veilleuse-smoke.py # ne cligne pas, partie complète
python3 tests/lutin-smoke.py     # la tête du lutin, partie complète
```
