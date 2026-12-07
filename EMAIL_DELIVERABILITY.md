# E-mails XWELIO : délivrabilité, pas garantie de boîte de réception

## Ce qui a été vérifié

- Un unique test Resend depuis `contact@xwelio.bj` a été accepté par le service.
  Le propriétaire a confirmé sa réception directe en boîte de réception.
  Ce résultat concerne ce message, cette connexion et ce destinataire ; ce n'est
  pas une preuve universelle ni un essai du Worker publié.
- DNS publics : un SPF à la racine, un SPF au sous-domaine de retour `send`,
  un sélecteur DKIM Resend avec clé RSA 1024 bits et un DMARC `p=none` sont
  publiés. Ce sont des enregistrements observés, pas les résultats SPF/DKIM/DMARC
  de tous les messages. Aucune valeur de clé n'est reproduite dans le dépôt.
- DMARC ne comporte pas de destinataire de rapports agrégés `rua` dans la
  réponse publique observée. Ne pas inventer une boîte de rapports inexistante.
- La connexion Resend est limitée à l'envoi. Elle ne permet pas de consulter les
  domaines, les événements de livraison ou la réputation.
- La connexion Cloudflare ne permet pas de lire/modifier les enregistrements
  DNS. Les vérifications DNS publiques restent possibles, sans ce droit.

## Corrections de l'application

Tous les messages transactionnels existants passent désormais par le même
expéditeur technique : bienvenue, sécurité du compte, candidatures, activation,
assistance, demandes, notifications administratives et tarifs.

- HTML de marque conservé et version texte fournie systématiquement.
- Liens d'action conservés dans la version texte, avec décodage HTML correct.
- Logo inline joint aussi aux confirmations client et aux tarifs, qui
  référençaient auparavant un CID sans joindre l'image.
- Adresse de réponse stable et tags transactionnels pour identifier le flux.
- Aucun faux en-tête « anti-spam », aucune déclaration de livraison inventée,
  aucun renvoi automatique après résultat réseau incertain.
- `sent` dans les réponses historiques signifie accepté par le prestataire,
  pas livré dans la boîte de réception.

`wrangler.toml` configure l'expéditeur testé et l'adresse de réponse pour le
**prochain déploiement approuvé**. La clé Resend reste un secret Cloudflare
existant. La connexion de cette conversation peut utiliser une autre clé :
seul un essai autorisé du Worker déployé confirmera sa configuration.

La publication Cloudflare peut être lancée manuellement depuis le workflow
`Publish XWELIO to Cloudflare` après ajout du secret Cloudflare au dépôt et
cochage de sa confirmation. Aucune clé Resend n'est ajoutée à GitHub.

## Ce qui ne peut pas être imposé

Le classement dépend aussi du destinataire, de ses règles, de sa boîte pleine,
de ses signalements, de la réputation d'envoi et du fournisseur de réception.
Ni le Worker, ni Resend, ni SPF/DKIM/DMARC ne peuvent garantir 100 % de placement
en boîte de réception, ni une boîte de réception « principale ».

## Contrôles à faire lors d'une mise en production approuvée

1. Vérifier un message de chaque source légitime du domaine. Examiner ses
   résultats d'authentification et l'alignement DMARC dans les en-têtes reçus.
2. Contrôler les rejets, plaintes et suppressions dans Resend avec un accès de
   lecture autorisé ; ne jamais réessayer des destinataires invalides ou refusés.
3. Prévoir une vraie adresse de rapports DMARC avant d'ajouter `rua`.
4. Envisager une rotation DKIM 2048 bits avec Resend, sans remplacer la clé DNS
   par une valeur inventée. Google exige au moins 1024 bits et recommande 2048.
5. Ne durcir DMARC à `quarantine` ou `reject` qu'après vérification de toutes les
   sources légitimes. `p=none` n'est pas à lui seul une cause de spam.
6. Les éventuelles campagnes marketing doivent être séparées des messages de
   sécurité/service et respecter consentement et désabonnement. Aucun outil de
   marketing ni contournement des préférences du destinataire n'est ajouté ici.

## Références officielles

- https://resend.com/docs/knowledge-base/why-are-my-emails-going-to-spam
- https://resend.com/docs/dashboard/emails/deliverability-insights
- https://resend.com/docs/dashboard/domains/dmarc
- https://support.google.com/a/answer/81126?hl=fr
