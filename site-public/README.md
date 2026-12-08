# Source du site effectivement publié

Ces fichiers proviennent des ressources publiques de `https://xwelio.bj`,
inspectées le 7 décembre 2026. Ils n'étaient pas dans `main`, alors que le site
avait été publié manuellement sur Cloudflare Pages. Sans eux, déployer la racine
du dépôt remplacerait l'accueil et supprimerait des pages publiques existantes.

Le CSS, les photographies et les logos publiés sont conservés. Les appels aux
services tiers restent les appels existants ; aucune donnée client ni clé n'a
été importée. Les ajouts au récapitulatif conservent l'accès personnel au suivi.
Les courriels obfusqués par Cloudflare sont décodés au build uniquement pour
restaurer leurs liens publics ; cela ne concerne aucun secret.

`npm run build:site` assemble ces pages avec les interfaces privées corrigées de
la racine, sans publier le Worker, les schémas, les tests ou la configuration.
L'ancien formulaire de l'accueil du dépôt reste accessible par
`demande-service.html`, lié depuis l'accueil publié. Les deux générations
d'espace client restent accessibles ; la clé de session est normalisée au build,
avec migration unique de l'ancienne clé, sans résurrection après déconnexion.

La sortie Pages est **`.wrangler/site`**, pas la racine du dépôt. L’URL historique
`demande-service.html` redirige maintenant vers le formulaire XWELIO unifié.
Toutes les pages publiées reçoivent le même en-tête et pied de page lors du build.
Le contrôle
`npm run test:published` vérifie les liens et ressources locales, les scripts,
le maintien du CSS, puis les parcours publics connectés à un Worker isolé.
