# Déploiement XWELIO

## 1. Cloudflare Pages
- Projet : `xwelio-services`
- Source : dépôt GitHub `xwelio-services/xwelio`
- Branche : `main`
- Répertoire racine : `/`
- Commande de build : aucune
- Répertoire de sortie : `/`

Les pages du site sont servies depuis la racine du dépôt. L'API appelée par le site est `https://xwelio-api.xwelio-services.workers.dev`.

## 2. Cloudflare Worker
- Nom du Worker : `xwelio-api`
- Fichier d'entrée : `worker.js`
- Binding D1 : `DB`
- Base attendue : `xwelio-db`

Dans `wrangler.toml`, remplacer uniquement `REMPLACER_PAR_ID_D1` par l'identifiant de la base D1 existante. Ne pas créer une seconde base par erreur.

Variables / secrets du Worker :
- `ADMIN_TOKEN` : jeton d'accès au tableau de bord `/admin.html`
- `RESEND_API_KEY` : clé API Resend
- `RESEND_FROM` : adresse expéditrice autorisée par Resend
- `NOTIFY_EMAIL` : boîte de réception des alertes (par défaut xwelio.services@gmail.com)

Ne jamais mettre ces valeurs dans les fichiers du dépôt.

## 3. Base D1
`schema.sql` sert uniquement à initialiser une base neuve. La base de production existante contient déjà des données : ne pas exécuter de script qui supprime ou recrée les tables.

L'import initial de l'annuaire doit être exécuté séparément et une seule fois, après vérification des doublons. Les fiches d'annuaire ne sont pas des partenaires XWELIO et leur disponibilité reste à confirmer.

## 4. Contrôles après déploiement
1. Ouvrir `https://xwelio-api.xwelio-services.workers.dev/` et vérifier la réponse API.
2. Ouvrir le site Pages et vérifier le chargement du réseau.
3. Envoyer une candidature test et vérifier qu'elle apparaît dans `/admin.html`.
4. Envoyer une demande test et vérifier son enregistrement dans l'administration.
5. Tester l'e-mail Resend séparément.

## Paiement
FedaPay n'est pas encore activé dans le Worker. Le site ne prétend donc pas accepter un paiement en ligne : le parcours enregistre la demande et affiche le statut d'activation, sans prélèvement.
