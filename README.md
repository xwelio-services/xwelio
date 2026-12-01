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
