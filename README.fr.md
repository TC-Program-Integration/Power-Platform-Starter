# Power Platform Starter (React)

> English: **[README.md](README.md)**

Socle de départ pour les projets qui ajoutent des **ressources web** bilingues (boutons de commande, boîtes de dialogue)
à une application pilotée par modèle Power Apps ainsi que des **flux Power Automate** autour d'elle, en TypeScript et Python,
avec des tests qui s'exécutent sans connexion Dataverse. Les boîtes de dialogue sont construites avec **React**, prennent en
charge l'anglais (`1033`) et le français (`1036`), et sont empaquetées par `esbuild` en ressources web ordinaires.

Utilisez **Use this template** sur GitHub (ou clonez ce dépôt) pour démarrer un projet complet déjà configuré. Si vous souhaitez uniquement utiliser les bibliothèques autonomes sans le socle complet, installez directement [`@tc-program-integration/power-kit`](https://www.npmjs.com/package/@tc-program-integration/power-kit) (npm) ou [`power-flowkit`](https://pypi.org/project/power-flowkit/) (PyPI).

## À partir d'un portable Windows neuf

Vous n'avez besoin que de **Windows 10 ou 11** avec **PowerShell** (intégré) et d'une connexion Internet. Aucun outil
préalable ni droit d'administrateur n'est nécessaire : `setup.cmd` installe chaque outil dans votre propre dossier
utilisateur avec [Scoop](https://scoop.sh) — PowerShell 7, Git, Node 24, pnpm, uv, Python et (en option) le CLI
Power Platform (`pac`).

1. **Copiez le projet sur le poste** — décompressez l'archive de version ou faites un `git clone` si Git est déjà présent.
   Gardez-le en dehors de OneDrive et de tout chemin contenant `(` ou `)`.
2. **Ouvrez PowerShell dans le dossier du projet** (Maj + clic droit sur le dossier -> *Ouvrir dans le Terminal* /
   *Ouvrir la fenêtre PowerShell ici*) et exécutez :

   ```powershell
   .\setup.cmd
   ```

   C'est toute l'installation. Le script installe Scoop (en réglant la politique d'exécution utilisateur sur
   `RemoteSigned`), puis chaque outil, les paquets du projet, et lance les tests hors ligne. Il peut être relancé sans risque.

**Si votre organisation bloque cette étape Scoop** (politique d'exécution gérée ou mandataire), installez Scoop à la main
une seule fois, puis relancez `.\setup.cmd` :

```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
Invoke-RestMethod -Uri https://get.scoop.sh | Invoke-Expression
```

La documentation complète de `@tc-program-integration/power-kit`, de `power-flowkit` et des outils XrmToolBox se trouve dans **[Outils libres](https://tc-program-integration.github.io/docs/fr/tools/)**. Vous pouvez aussi exécuter `.\setup.cmd -Doctor` pour vérifier votre environnement local.

## Commandes courantes

```powershell
setup.cmd                                    # première fois sur un poste : installe les outils et le projet
pnpm install
uv sync                                      # outils Python (flux Power Automate)
pnpm new:feature visite-terrain "Site visit" # génère un bouton et un dialogue React bilingue avec tests
pnpm dev                                     # aperçu + documentation + tests en parallèle dans un terminal
pnpm dv:preview quick-task                   # essayer sur données simulées à http://localhost:5600 (?lang=fr)
pnpm check                                   # vérifications CI : formatage, lint, types, tests, flux, doc
pnpm check:all                               # toutes les vérifications + tests navigateur Playwright
```

## Ce que contient le dépôt

| Partie | Dossier |
|---|---|
| Socle partagé : Xrm, Web API, métadonnées `1033`/`1036`, dialogues, transactions (sans React), importé comme `@core` | npm `@tc-program-integration/power-kit` ([power-kit](https://github.com/TC-Program-Integration/power-kit)) |
| Kit de formulaires et composants React bilingues (anglais / français), importé comme `@ui` | npm `@tc-program-integration/power-kit` ([power-kit](https://github.com/TC-Program-Integration/power-kit)) |
| Fonctionnalités métier : un dossier chacune, généré par `pnpm new:feature` | `src/features/` |
| Schéma en code (`@schema-dsl`) avec libellés anglais et français | `schema/` |
| Compilation, aperçu local, générateur, requêtes Dataverse en lecture seule via `pac` | `tools/` |
| Tests unitaires, composants, navigateur et Dataverse, données simulées bilingues | `test/` |
| Flux Power Automate en Python, vérifiés et empaquetés en solutions | `flows/` |
| flowkit, la bibliothèque des flux (paquet PyPI `power-flowkit`, importé comme `flowkit`) | PyPI `power-flowkit` ([power-flowkit](https://github.com/TC-Program-Integration/power-flowkit)) |

## Documentation

Consultez la documentation publique sur **[tc-program-integration.github.io/docs/fr/tools/](https://tc-program-integration.github.io/docs/fr/tools/)** :

1. [`@tc-program-integration/power-kit`](https://tc-program-integration.github.io/docs/fr/tools/libraries/power-kit/) : API Core (`@core`), kit UI React bilingue (`@ui` + [vitrine interactive](https://tc-program-integration.github.io/docs/fr/tools/libraries/power-kit/showcase/)) et DSL de schéma (`@schema-dsl`)
2. [`power-flowkit`](https://tc-program-integration.github.io/docs/fr/tools/libraries/power-flowkit/) : DSL Python, [livre de recettes](https://tc-program-integration.github.io/docs/fr/tools/libraries/power-flowkit/cookbook/), vérificateur statique (`check()`) et empaqueteur de solution `.zip`
3. [CLI XrmToolBox (`xtb`)](https://tc-program-integration.github.io/docs/fr/tools/xrmtoolbox-cli/overview/) et greffons : [Schema as Code](https://tc-program-integration.github.io/docs/fr/tools/plugins/schema-as-code/), [Web Resources Manager](https://tc-program-integration.github.io/docs/fr/tools/plugins/web-resources-manager/), [Command Buttons](https://tc-program-integration.github.io/docs/fr/tools/plugins/command-buttons/), [Flows as Code](https://tc-program-integration.github.io/docs/fr/tools/plugins/flows-as-code/) et [Solution Delta](https://tc-program-integration.github.io/docs/fr/tools/plugins/solution-delta/)

## Licence

MIT. Voir [LICENSE](LICENSE).
