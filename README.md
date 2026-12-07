# XWELIO SERVICES

Site et API existants de la plateforme multiservices au Bénin.
L’identité visuelle, les pages HTML/CSS, Cloudflare Pages, le Worker, D1,
R2, FedaPay et Resend sont conservés.

## Sources et points d’entrée

- `site-public/` : accueil et pages réellement publiés, styles, logos et images.
- `demande-service.html` : ancienne URL conservée comme redirection vers le formulaire
  de réservation XWELIO partagé.
- `reservation.html`, `recapitulatif.html`, `paiement.html` : réservation et paiement.
- `connexion.html`, `espace-client.html` : comptes et historique client.
- `candidature-partenaire.html`, `activation-partenaire.html`,
  `espace-partenaire.html` : candidature, pièces R2, activation et prestations.
- `admin.html` : dossiers partenaires, accès, affectations, tarifs et commissions.
- `worker.js` : source de référence de l’API et de ses routes partenaires.
- `partner-routes.js` et les deux anciens points d’entrée Worker réexportent
  maintenant la source de référence : aucune route n’est supprimée, les copies
  divergentes ne peuvent plus réintroduire des bugs.

## Vérifications reproductibles

Node.js 24 recommandé (minimum 22.13).

```sh
npm ci
npm test
npm run test:production-schema
npx playwright install --with-deps chromium --only-shell
npm run test:browser
npm run test:published
npm run build:worker
npm run build:site
```

Les tests API utilisent une base SQLite isolée avec les migrations réelles.
Les tests Chromium exécutent les pages et le Worker, sans contacter l’API XWELIO
de production. FedaPay et les e-mails sont simulés dans les tests :
un test vert ne vaut pas validation d’un paiement ou d’un e-mail réel.

La compilation autonome se trouve dans `.wrangler/build/worker.js`.
Le site Pages assemblé se trouve dans `.wrangler/site` : publier cette sortie,
pas la racine du dépôt, afin de conserver le véritable site public.
Pour le déploiement normal, utiliser `worker.js` avec Wrangler.
Ne pas coller les fichiers de réexport dans l’éditeur Cloudflare.

## Données, paiements et commissions

Les fiches d’annuaire ne deviennent pas des partenaires disponibles.
Les partenaires approuvés et logements publiés restent distincts.
Les imports présents sont conservés, sans exécution automatique en production.

Le montant proposé ne permet pas de payer : l’administration confirme le tarif
définitif. La commission existante de 15 % est calculée sur ce tarif confirmé,
à la clôture de la prestation. Enregistrer une commission réglée ne déclenche
aucun prélèvement et ne signifie pas que le client a payé sa prestation.

Chaque réservation invitée reçoit un accès personnel ; une simple adresse e-mail
non vérifiée ne permet plus de récupérer les demandes d’un autre utilisateur.
Les comptes historiques et leurs sessions restent compatibles.

## Déploiement

Consulter [DEPLOYMENT.md](DEPLOYMENT.md) et [AUDIT.md](AUDIT.md).
Ne pas initialiser une base existante avec `schema.sql`, ni rejouer sans contrôle
les migrations `ALTER TABLE` déjà appliquées manuellement.
