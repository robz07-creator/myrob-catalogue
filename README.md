# Le robot d'Allure

Toutes les 4 heures (6 fois par jour), ce robot lit les catalogues que les boutiques fournissent via **Awin**,
garde les vêtements qu'Allure sait montrer, et les écrit dans `catalogue.json`. L'appli lit ce fichier.
Il tourne chez GitHub : ton ordinateur peut rester éteint.

Il ne visite pas les sites des boutiques. Il utilise les catalogues qu'elles acceptent de partager.

## Ce qu'il lui faut (une seule fois)

Dans le dépôt GitHub : **Settings → Secrets and variables → Actions → New repository secret**.

| Nom du secret | Où le trouver |
| --- | --- |
| `AWIN_PUBLISHER_ID` | Le numéro de ton compte éditeur Awin. |
| `AWIN_CLE_CATALOGUES` | La clé des catalogues (« data feed API key »), dans Awin : Toolbox → Create-a-Feed. Ce n'est pas la clé de l'API éditeur. |

Ne mets jamais cette clé dans un fichier ni dans un message : le dépôt est public.

## Vérifier qu'il marche

Onglet **Actions** → « Actualiser les vêtements » → **Run workflow**. Une coche verte veut dire que tout va bien.
Le détail indique, boutique par boutique, combien d'articles ont été gardés.

- GitHub peut retarder un passage, ou en sauter un, quand il est très chargé.
- GitHub arrête les robots d'un dépôt public resté 60 jours sans activité. Chaque catalogue publié est un
  enregistrement dans le dépôt, mais si le robot s'arrête, on le relance dans l'onglet Actions.
- Si une boutique est en panne, ses articles restent 48 heures, puis ils sont retirés.

## Régler

- `reglages.json` : boutiques à exclure, langues, nombre d'articles gardés.
- `src/classer.js` : les mots qui servent à reconnaître un vêtement, sa couleur et sa matière.
  Après un changement, augmente `REGLES` dans `src/actualiser.js`.
- `npm test` : vérifie le robot avec des catalogues d'essai.
