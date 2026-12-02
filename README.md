# XWELIO SERVICES

Site public et API de la plateforme de services au Bénin.

## Structure
- `index.html` : site public responsive (services, réseau, réservation, candidature et récapitulatif).
- `admin.html` : espace d'administration protégé par le jeton `ADMIN_TOKEN`.
- `worker.js` : API Cloudflare Workers.
- `schema.sql` : schéma D1 initial.
- `wrangler.toml` : configuration de déploiement du Worker.

## Déploiement
1. Cloudflare Pages : connecter ce dépôt, branche `main`, répertoire racine, sans commande de build.
2. Cloudflare Workers : déployer `worker.js` sous le nom `xwelio-api`.
3. Lier la base D1 existante au binding `DB`. Ne pas exécuter le schéma initial sur une base de production déjà remplie.
4. Configurer les secrets `ADMIN_TOKEN`, `RESEND_API_KEY`, `RESEND_FROM` et la variable `NOTIFY_EMAIL`.
5. Déployer et tester l'API avant d'annoncer le paiement en ligne.

## Paiement
FedaPay n'est pas activé dans cette version. Le parcours conserve la demande et affiche clairement que le paiement n'est pas encore disponible. Aucun paiement n'est simulé ni prélevé.

## Données et disponibilité
Les fiches de l'annuaire public ne sont pas assimilées à des partenaires XWELIO disponibles. Leur disponibilité doit être confirmée avant affectation.


## Annuaire complémentaire
- `imports/annuaire-lot-02.sql` contient un lot complémentaire de fiches issues d'annuaires publics. Il est idempotent et peut être exécuté dans D1 après contrôle des doublons.
- Les fiches de cet import restent des références publiques : leur disponibilité doit être confirmée avant intervention. Elles ne deviennent pas des partenaires approuvés.
- Les catégories « Beauté & bien-être » et « Appartements meublés » sont prises en charge dans le filtrage public. Les logements issus de l'annuaire public restent distincts des logements publiés directement par XWELIO.


## Commission partenaires — 15 %
- L'inscription et la création du profil partenaire sont gratuites ; aucun abonnement n'est prévu dans ce modèle.
- Une commission de 15 % est calculée sur le montant réellement encaissé pour une prestation issue de la plateforme.
- Le partenaire déclare la prestation terminée et indique le montant encaissé. La commission reste en attente de confirmation du client connecté, ou de contrôle administratif lorsque la demande ne dépend pas d'un compte client.
- Après confirmation, la commission apparaît comme « à régler » dans l'administration. L'administrateur peut enregistrer son règlement avec une référence de paiement.
- La confirmation client et le règlement de la commission sont deux étapes distinctes. Aucun paiement client n'est prélevé automatiquement par cette fonctionnalité.

### Migration D1 obligatoire avant déploiement
Exécuter une seule fois le fichier `migrations/0004_commission_15_percent.sql` sur la base D1 de production `xwelio-db`, après les migrations de comptes déjà utilisées. Cette migration est additive et ne supprime aucune donnée. Ne pas réexécuter `schema.sql` sur la base de production.

Ordre recommandé :
1. Sauvegarder la base D1.
2. Exécuter la migration 0004 dans la console SQL D1.
3. Déployer les fichiers du dépôt depuis la branche `feature/commission-15-percent` après revue/merge.
4. Tester une demande client connectée, la déclaration de fin de prestation par le partenaire, la confirmation client, puis le marquage de commission comme réglée dans `admin.html`.
