# État de la finalisation XWELIO

## Périmètre

Travail effectué sur le dépôt `xwelio-services/xwelio`, base `b71453e`.
Aucune nouvelle application, aucun remplacement d’infrastructure, aucun
déploiement et aucune écriture dans D1/R2 de production.
Les changements sont livrés pour revue avant fusion.

## Défauts reproduits puis corrigés

- Deux erreurs de syntaxe empêchaient les scripts client et administrateur
  de démarrer. Tous les scripts inline sont maintenant compilés par les tests.
- `sha` et `directoryZoneMatch` étaient appelées hors de leur portée/définition :
  réservation et filtrage échouaient à l’exécution malgré les smoke tests verts.
- Les migrations du dépôt ne créaient pas les tables `customer_*` utilisées
  par les comptes récents. Une migration additive complète cette référence.
- Les montants comme `-100`, `100.50` ou `abc100` étaient transformés en autres
  montants ; ils sont désormais refusés.
- L’historique et l’accès au paiement pouvaient être accordés sur la seule
  correspondance d’une adresse e-mail non vérifiée. L’accès exige maintenant
  le compte propriétaire par identifiant ou l’accès personnel de la demande.
- Le retour invité FedaPay perdait son accès personnel ; le navigateur le
  conserve désormais par demande, sans transmettre la session client à FedaPay.
- La réponse FedaPay `{token, url}` n’était pas correctement interprétée ;
  le préfixe béninois `01` était retiré ; la reprise ne réutilisait pas clairement
  une transaction existante.
- Le tarif pouvait changer après création d’une transaction et le statut payé
  n’était pas comparé au montant/devise/identifiant attendus.
- Une double création concurrente n’était pas protégée ; un verrou D1 empêche
  les nouvelles transactions quand l’issue du premier appel est incertaine.
- Les commissions utilisaient le budget proposé plutôt que le tarif confirmé ;
  les transitions de prestations et l’unicité de la commission sont testées.
- L’administration n’exposait pas le suivi des commissions existant dans l’API,
  et certains boutons prestataires ne trouvaient pas leur ligne de tableau.
- Une suspension pouvait être annulée en réutilisant une ancienne session ;
  les sessions sont révoquées et une réactivation n’active pas un compte neuf.
- Une panne e-mail pouvait faire échouer la réponse après enregistrement
  du compte ou de la candidature. L’enregistrement reste désormais explicite.
- Les formulaires publics ne conservaient pas tous l’accès au suivi/paiement
  et ne transmettaient pas tous la session du client connecté.
- La catégorie beauté et plusieurs liens/identifiants de catégories ne
  rejoignaient pas correctement la réservation.

L’apparence existante est conservée. Les anciens points d’entrée Worker restent
importables mais partagent la même implémentation ; ils ne sont plus des copies
autonomes divergentes. Le bundle autonome se génère avec `npm run build:worker`.

## Vérifications

- Smoke tests des fichiers et contrats.
- 24 tests d’exécution du Worker avec SQLite isolé, migrations réelles, R2 et
  prestataires externes simulés.
- Parcours Chromium desktop et mobile : inscription, demande, historique,
  administration, tarif, activation et prestation partenaire, commission,
  réservation invitée, récapitulatif et suivi du paiement.
- Compilation Wrangler sans déploiement.

Les mêmes tests sont aussi exécutés sur une base isolée créée avec les seuls
`CREATE TABLE` du schéma D1 réel, sans copie des données client.
Les tests ne prouvent pas le bon fonctionnement de comptes FedaPay/Resend
externes. Les résultats CI et les tests locaux
doivent être distingués : une exécution locale réussie n’implique pas que CI
a déjà terminé.

## Infrastructure observée en lecture seule

- Le Worker `xwelio-api`, la base liée et le bucket R2 correspondent aux noms
  du dépôt ; les bindings `DB` et `MEDIA_BUCKET` sont présents.
- Les noms des secrets administrateur, FedaPay et Resend sont présents
  dans le Worker ; aucune valeur n’a été lue ou publiée.
- `RESEND_FROM` n’est pas présent parmi les bindings retournés.
  Le code exige cette variable pour envoyer les messages. L'expéditeur testé est
  configuré dans Wrangler pour la prochaine publication approuvée uniquement.
- L’inventaire R2 est accessible ; les documents clients réels n’ont pas été lus.
- Le domaine public R2 géré est désactivé et aucun domaine personnalisé n'est
  configuré sur le bucket de documents partenaires.
- Après correction des permissions par le propriétaire, l'accès D1 fonctionne.
  Le schéma réel est compatible, y compris avec `0007` : aucune migration de
  production n'est nécessaire pour cette livraison. Aucun `ALTER` n'a été lancé.
  Les lectures ont renvoyé `changed_db=false` et `rows_written=0`.
- Les contrôles agrégés constatent 12 demandes, 7 comptes clients, 41 fiches
  d'annuaire, 1 prestataire et aucun compte partenaire ni commission.
  Aucun lien client ou commission orphelin n'a été trouvé par les deux requêtes
  ciblées ; cela ne constitue pas un contrôle exhaustif de toutes les données.
- L’API publique répond, y compris à une recherche filtrée, alors que le même
  parcours échouait dans `main` avant correction : le déploiement réel ne peut
  pas être assimilé au code Git sans vérification supplémentaire.
- La dernière publication Pages est manuelle, sans hash Git utilisable pour
  la rapprocher d’un commit du dépôt.

## Divergence de production récupérée sans remplacer le site

L'accueil réellement publié n'est pas celui de `main`. Des pages de services,
recherche, partenaires, contact, récapitulatif, confirmation, espace client et
gestion de demandes étaient absentes du dépôt, avec leurs styles et images.
Leurs sources publiques ont été conservées dans `site-public/`. Le build Pages
réunit cette identité publique avec les interfaces privées corrigées.
Le formulaire de l'ancien accueil du dépôt reste disponible séparément.

Le Worker réellement déployé a été téléchargé en lecture seule et comparé aux
corrections. Aucune route de ce Worker n'est supprimée par la livraison.
Le site publié appelait en plus des routes que ce Worker ne gérait pas :
profil, réinitialisation du mot de passe, modification, annulation et assistance
sur une demande client. Elles sont maintenant implémentées, avec contrôle du
propriétaire, conservation des dates/heures et refus de modifier une demande
payée ou déjà engagée chez FedaPay. Les réinitialisations sont temporaires,
stockées hachées, limitées en fréquence et à usage unique ; elles révoquent les
sessions. Le support ne prétend jamais avoir envoyé un message si l'e-mail échoue.

La copie du schéma dans les tests ne contient que les définitions des tables,
aucun compte, mot de passe, jeton ou contenu de demande réel.

## Travail existant préservé

Les propositions ouvertes `ameliorations-parcours-client` et
`feature/commission-15-percent` ont été examinées, pas fusionnées, fermées ni
écrasées. Elles comportent des changements métier et schémas divergents
(devis et confirmation de commission) qui ne font pas partie de `main`.
La politique actuelle de `main` est conservée : commission de 15 % à la clôture,
sur le tarif confirmé. Aucune nouvelle règle financière n’est imposée.

La branche non fusionnée `fix/worker-zone-and-payment-callback` a également été
examinée. Le filtrage de zone et le calcul sur le tarif confirmé sont couverts
par cette livraison ; son ajout du Bearer au callback FedaPay n’est pas repris,
car il pourrait transmettre la session client à un service tiers.

## Conditions restantes avant validation de production

1. Lecture D1 débloquée et schéma vérifié ; ne pas rejouer les migrations
   déjà présentes. Toute future écriture nécessite un accord explicite.
2. Expéditeur Resend testé et reçu en boîte de réception par le propriétaire,
   mais configuration et essai du Worker publié restent à valider.
3. Environnement et clé FedaPay sandbox configurés par le canal sécurisé,
   puis parcours externe complet sans débit réel.
4. Validation du déploiement coordonné Worker/Pages après sauvegarde D1.

Cette livraison est une version corrigée et testée du code existant,
pas une certification de la production ni une autorisation de débiter,
de publier ou de modifier les données réelles.

## Délivrabilité des e-mails

Le flux transactionnel partage une politique d'envoi : HTML existant, texte
lisible et liens complets, adresse de réponse stable, logo CID correctement
joint et tags de suivi. Le DNS public SPF/DKIM/DMARC a été inspecté, sans
modification. Aucun classement obligatoire en boîte de réception n'est promis :
voir `EMAIL_DELIVERABILITY.md` pour les preuves, limites et contrôles restants.
