# Déploiement XWELIO sur l’infrastructure existante

## Ressources à conserver

- Pages : `xwelio-services`, domaine `https://xwelio.bj`.
- API : `xwelio-api`, `https://xwelio-api.xwelio-services.workers.dev`.
- D1 : `xwelio-db`, binding `DB`, identifiant conservé dans `wrangler.toml`.
- R2 : `xwelio-partner-files`, binding `MEDIA_BUCKET`.
- Entrée Worker : `worker.js`. Aucun nouveau projet ni service de remplacement.

La dernière publication Pages observée est manuelle (`ad_hoc`) et ne fournit
pas de hash Git. Ne pas supposer qu’une fusion GitHub publie automatiquement
le site, ni qu’elle déploie le Worker.

## Configuration

Secrets Worker :
- `ADMIN_TOKEN` : authentification administrateur et émission des liens e-mail.
- `FEDAPAY_SECRET_KEY` : clé correspondant à l’environnement FedaPay choisi.
- `RESEND_API_KEY` : notifications.

Variables Worker :
- `FEDAPAY_ENV` : `sandbox` pour les essais, `live` pour le réel.
  L’absence de variable conserve l’API réelle historique ; aucun basculement
  automatique ni lecture du contenu de la clé n’est effectué.
- `FEDAPAY_PUBLIC_KEY` : clé publique pour le formulaire Checkout.js intégré.
  La carte reste indisponible tant que cette variable et l’autorisation du domaine
  `xwelio.bj` ne sont pas configurées dans FedaPay.
- `RESEND_FROM` : identité d’expédition autorisée par Resend. Indispensable
  pour envoyer les confirmations et les activations.
- `RESEND_REPLY_TO` : adresse de réponse de l’entreprise.
  Le fichier Wrangler configure l’expéditeur testé et la réponse pour la
  prochaine publication approuvée ; cela ne modifie pas le Worker déjà en ligne.
- `NOTIFY_EMAIL` : facultatif ; destinataire administratif.

Le Checkout.js sécurisé s’affiche dans la page XWELIO sans ouvrir d’onglet externe.
La clé publique peut être transmise au navigateur par le Worker; `FEDAPAY_SECRET_KEY`
reste exclusivement côté Worker. Ne jamais inscrire la clé secrète dans le navigateur,
le dépôt ou les fichiers publiés. Un secret défini sur Pages ne configure pas le Worker.
Le client confirme explicitement le paiement dans le formulaire sécurisé; le Worker
vérifie ensuite le statut réel auprès de FedaPay. Si la clé publique manque, aucune
transaction carte n’est créée.

## Vérifier le schéma sans toucher aux données

Après `npm ci`, depuis une session Cloudflare autorisée :

```sh
npm run db:check -- --remote
```

Ce contrôle ne lit que les noms de tables et de colonnes. Il ne migre rien.
Il compare D1 au schéma attendu par cette version.
Il faut les droits de lecture D1 ; les droits Workers ou R2 ne suffisent pas.

Pour une base **neuve locale uniquement**, appliquer `schema.sql`, puis tous
les fichiers de `migrations/` dans l’ordre lexical.

Pour la base existante :
1. Vérifier et exporter/sauvegarder D1 avant toute migration.
2. Relever les colonnes déjà présentes. Les migrations historiques ont pu être
   exécutées manuellement sans journal Wrangler.
3. Appliquer uniquement les colonnes/tables manquantes après revue du résultat.
4. La nouvelle migration `0006_customer_accounts.sql` est additive et réexécutable :
   elle crée, si nécessaire, les tables `customer_accounts` et `customer_sessions`,
   sans supprimer ni déplacer `client_accounts` ou `client_sessions`.
5. `0005_secure_payment_access.sql` n’est à appliquer que si
   `service_requests.payment_access_token_hash` manque.
6. Ne pas lancer aveuglément `wrangler d1 migrations apply` : les anciennes
   migrations `ALTER TABLE` ne sont pas toutes réexécutables.
7. `0007_published_customer_features.sql` reproduit les colonnes/table des
   fonctions déjà affichées sur le site publié. Elles ont toutes été vérifiées
   dans D1 le 7 décembre 2026 : **ne pas appliquer `0007` à cette base existante**.
8. `0008_admin_email_login.sql` crée deux tables indépendantes et leurs index
   pour le lien administrateur à usage unique et les sessions révocables. Elle
   ne modifie aucune table métier. Vérifier l’absence des deux tables et
   préserver une sauvegarde D1; appliquer uniquement ce fichier après
   approbation de production. Ne pas appliquer `0007` à sa place.

Les liens d’administration envoyés avec les nouvelles demandes expirent après
15 minutes et ne s’utilisent qu’une fois. Ils créent une session révocable de
4 heures; le bouton « Déconnexion » invalide aussi cette session côté Worker.
Ils ne sont émis que si `ADMIN_TOKEN`, `RESEND_API_KEY`, `RESEND_FROM` et les
tables `0008` sont disponibles. Les anciens e-mails conservent la connexion
administrateur habituelle.

## Conserver le site public réellement publié

La publication manuelle en ligne diffère de l'ancien accueil du dépôt.
`site-public/` en conserve les pages publiques, le CSS, les logos et les images ;
les interfaces privées corrigées et le paiement sont assemblés avec ces sources.

```sh
npm run build:site
npm run test:production-schema
npm run test:published
```

Publier uniquement le contenu de **`.wrangler/site`** dans le projet Pages
`xwelio-services`. Ne publier ni la racine du dépôt ni `site-public/` seul.
Le build est local, reproductible et ne télécharge rien depuis la production.
Il ne change pas la stack ni les ressources Cloudflare.

## Ordre de livraison contrôlé

1. Valider la PR et les tests CI.
2. Sauvegarder puis mettre D1 en conformité, avec approbation de production.
3. Vérifier les bindings et variables du Worker sans afficher leurs secrets.
4. `npm run build:worker` pour compiler sans déployer.
5. Après accord explicite : `npm run deploy:worker`.
6. Exécuter `npm run build:site`, puis publier `.wrangler/site` dans
   **le projet Pages existant**. Si le dépôt Git est relié à Pages, n’utiliser
   son automatisation qu’après avoir confirmé cette liaison.
7. Vérifier le domaine réel, les sessions et les parcours sur cette version.

Pour la publication approuvée depuis GitHub, le workflow manuel
`.github/workflows/deploy-cloudflare.yml` n'accepte que `main` et exige deux
cases de confirmation non cochées par défaut : publication et migration D1.
Il teste les parcours, applique les migrations additives prévues (dont les
colonnes de reçu `0015`, le suivi de commande `0016` et l’étape de traitement
prestataire `0017`) avant de publier le Worker, puis publie Pages. Les migrations
`0015`, `0016` et `0017` vérifient leurs colonnes avant application pour éviter
de rejouer un `ALTER TABLE` déjà effectué.
Le secret du dépôt `CLOUDFLARE_API_TOKEN` doit avoir les droits
Workers Scripts Write, Pages Write et D1 Write sur le compte XWELIO. Ne partagez
jamais le jeton dans le chat. Lancez ensuite Actions → Publish XWELIO to
Cloudflare → Run workflow, branche `main`, et cochez explicitement les deux
confirmations.

Après règlement confirmé, l’onglet « Paiements reçus » ne présente que les
commandes réellement payées. Le suivi administratif avance dans l’ordre :
transmise au prestataire, prise en charge, en cours de traitement, puis finalisée
et enregistrée. Chaque étape envoie une notification e-mail transactionnelle
XWELIO au client. Le même état est visible dans l’espace client, avec son bouton « Suivre ma
commande » et une actualisation manuelle.

Ne pas diffuser le frontend avant la migration et l’API correspondantes.
Conserver la version Worker et le déploiement Pages précédents pour revenir
au code antérieur si nécessaire ; ne pas supprimer les colonnes additives.

## Validation externe encore indispensable

- Envoyer une activation et une confirmation réelles, vers une adresse de test
  autorisée, après configuration de `RESEND_FROM`.
- Vérifier les opérations R2 sur des fichiers de test isolés, puis les supprimer.
- Effectuer une transaction **sandbox** FedaPay : création, redirection, retour,
  contrôle du montant/devise/identifiant et enregistrement du statut.
- Les tests automatisés ne débitent rien. Un paiement réel exige un accord
  distinct. Ne pas annoncer la production financière comme validée avant cela.

Le test Resend de la conversation a été reçu en boîte de réception, mais le
Worker doit encore être testé après publication approuvée. Voir
[EMAIL_DELIVERABILITY.md](EMAIL_DELIVERABILITY.md) : l'application améliore ses
messages, elle ne peut pas forcer le classement chez tous les destinataires.

## Paiement interrompu ou incertain

L’état `creating` protège contre les doubles créations concurrentes.
Si l’appel FedaPay échoue après un résultat incertain (coupure réseau, erreur 5xx),
la demande reste verrouillée : vérifier d’abord les transactions côté FedaPay.
Ne pas réinitialiser ce statut à l’aveugle et ne pas créer un deuxième paiement.
Une transaction `pending` peut reprendre son lien existant.
Les cas refusés, annulés ou remboursés demandent une vérification administrative ;
ne jamais modifier un tarif lié à une transaction déjà créée.

Le rapprochement est déclenché par la page de paiement, via l’API serveur
FedaPay. Il n’existe pas de webhook de règlement autonome dans cette version :
un retour abandonné doit être rapproché en ouvrant le suivi de la demande ou en
utilisant « Vérifier le paiement » dans l’espace administrateur. Seul un statut
FedaPay approuvé, avec identifiant, montant et devise conformes, marque la demande
comme payée et déclenche la notification administrateur.
