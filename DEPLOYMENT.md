# Déploiement XWELIO

## 1. Cloudflare Pages
- Projet : `xwelio-services`
- Source : dépôt GitHub `xwelio-services/xwelio`
- Branche : `main` (après fusion de la PR de correction)
- Répertoire racine : `/`
- Commande de build : aucune
- Répertoire de sortie : `/`

Le site appelle l'API `https://xwelio-api.xwelio-services.workers.dev`.

## 2. Cloudflare Worker
- Nom : `xwelio-api`
- Fichier d'entrée : `worker.js`
- Binding D1 : `DB` vers `xwelio-db`
- Binding R2 : `MEDIA_BUCKET` vers `xwelio-partner-files`

Ne pas remplacer l'identifiant D1 existant et ne pas créer une deuxième base.

Secrets / variables du Worker :
- `ADMIN_TOKEN`
- `FEDAPAY_PUBLIC_KEY`
- `FEDAPAY_SECRET_KEY`
- `RESEND_API_KEY`
- `RESEND_FROM`
- `NOTIFY_EMAIL` (facultatif)

Ne jamais mettre de secrets dans GitHub ni dans les fichiers du site.

## 3. Migration D1 obligatoire avant déploiement du nouveau Worker

La migration `migrations/0005_secure_payment_access.sql` ajoute le hash du jeton d'accès personnel aux demandes. Elle est nécessaire pour sécuriser les routes FedaPay.

Depuis un terminal connecté à Cloudflare, exécuter une seule fois :

```bash
npx wrangler d1 execute xwelio-db --remote --file=migrations/0005_secure_payment_access.sql
```

Ne pas réexécuter cette migration si la colonne `payment_access_token_hash` existe déjà. En cas de doute, vérifier d'abord :

```bash
npx wrangler d1 execute xwelio-db --remote --command="PRAGMA table_info(service_requests);"
```

`schema.sql` sert uniquement à initialiser une base neuve. Ne pas l'exécuter sur la base de production existante.

## 4. Ordre de déploiement
1. Fusionner la PR de correction après validation des tests.
2. Appliquer la migration D1 ci-dessus.
3. Déployer le Worker depuis la racine du dépôt : `npx wrangler deploy`.
4. Laisser Cloudflare Pages publier la branche `main` après fusion.
5. Vérifier l'API, les pages, l'espace client, les catégories, les demandes et le parcours de paiement.

## 5. Paiement et notifications
FedaPay est implémenté dans le Worker. Les routes de création et de vérification exigent un jeton personnel lié à la demande ou une session client propriétaire. Le client reçoit un lien personnel par e-mail lorsque son adresse est disponible. Le paiement reste bloqué jusqu'à la confirmation du tarif par l'administration.

Tester d'abord avec une demande et un paiement de faible montant en environnement de test FedaPay. Ne pas annoncer le paiement en production comme validé avant un paiement réel de bout en bout.
