-- XWELIO — lot complémentaire d'annuaire (01/12/2026)
-- Sources publiques citées dans source_url. Ne pas assimiler ces fiches à des partenaires vérifiés.
-- Import idempotent : ignore les IDs existants et évite les doublons par téléphone ou nom.
INSERT OR IGNORE INTO directory_listings
(id,business_name,category,specialty,description,phone,city,district,source_url,availability_status,verification_status,is_published,is_xwelio_partner)
SELECT
  'xw-dir-shegun-015','Shègun menuiserie','Petits travaux','Menuiserie bois','Travaux de charpente et fabrication de meubles.','+2290154111689','Cotonou',NULL,'https://connect.bj/fr/business/shegun-menuiserie/','Disponibilité à confirmer','Annuaire BConnect — disponibilité à confirmer',1,0
WHERE NOT EXISTS (SELECT 1 FROM directory_listings WHERE phone='+2290154111689' OR lower(business_name)=lower('Shègun menuiserie'));

INSERT OR IGNORE INTO directory_listings
(id,business_name,category,specialty,description,phone,city,district,source_url,availability_status,verification_status,is_published,is_xwelio_partner)
SELECT
  'xw-dir-djinde-016','Djin''dé Urbain Atikpa','Petits travaux','Menuiserie bois','Travaux de charpente et fabrication de meubles.','+2290197765584','Cotonou',NULL,'https://connect.bj/fr/business/djinde-urbain-atikpa/','Disponibilité à confirmer','Annuaire BConnect — disponibilité à confirmer',1,0
WHERE NOT EXISTS (SELECT 1 FROM directory_listings WHERE phone='+2290197765584' OR lower(business_name)=lower('Djin''dé Urbain Atikpa'));

INSERT OR IGNORE INTO directory_listings
(id,business_name,category,specialty,description,phone,city,district,source_url,availability_status,verification_status,is_published,is_xwelio_partner)
SELECT
  'xw-dir-sauveur-017','SAUVEUR PLOMBERIE ET FILS','Dépannage','Plomberie et sanitaire','Plomberie, vente de matériel de plomberie et vidange de fosses.','+2290196538753','Cotonou',NULL,'https://www.connect.bj/fr/business/sauveur-plomberie-et-fils/','Disponibilité à confirmer','Annuaire BConnect — disponibilité à confirmer',1,0
WHERE NOT EXISTS (SELECT 1 FROM directory_listings WHERE phone='+2290196538753' OR lower(business_name)=lower('SAUVEUR PLOMBERIE ET FILS'));

INSERT OR IGNORE INTO directory_listings
(id,business_name,category,specialty,description,phone,city,district,source_url,availability_status,verification_status,is_published,is_xwelio_partner)
SELECT
  'xw-dir-ashaki-018','ESPACE ASHAKI','Beauté & bien-être','Esthétique, massage et coiffure','Soins du visage et du corps, manucure, pédicure, massage et coiffure.','+2290197468898','Cotonou','Fidjrossè','https://www.goafricaonline.com/bj/1182809-espace-ashaki-massage-soin-du-visage-estheticienne-et-traitement-capillaire-et-autres-soins-du-corps','Disponibilité à confirmer','Annuaire public — disponibilité à confirmer',1,0
WHERE NOT EXISTS (SELECT 1 FROM directory_listings WHERE phone='+2290197468898' OR lower(business_name)=lower('ESPACE ASHAKI'));

INSERT OR IGNORE INTO directory_listings
(id,business_name,category,specialty,description,phone,city,district,source_url,availability_status,verification_status,is_published,is_xwelio_partner)
SELECT
  'xw-dir-nachita-019','NACHITA GUEST HOUSE','Appartements meublés','Résidence et hébergement','Maison d’hôtes et hébergement à Agla Hlazounto.','+2290197980739','Cotonou','Agla Hlazounto','https://www.goafricaonline.com/bj/annuaire/residence','Disponibilité à confirmer','Annuaire public — disponibilité à confirmer',1,0
WHERE NOT EXISTS (SELECT 1 FROM directory_listings WHERE phone='+2290197980739' OR lower(business_name)=lower('NACHITA GUEST HOUSE'));

INSERT OR IGNORE INTO directory_listings
(id,business_name,category,specialty,description,phone,city,district,source_url,availability_status,verification_status,is_published,is_xwelio_partner)
SELECT
  'xw-dir-bulle-macy-020','LA BULLE DE MACY','Appartements meublés','Appartements meublés','Appartements équipés pour les séjours.','+2290162074242','Cotonou','Agla - Casse-auto','https://www.goafricaonline.com/bj/annuaire/residence','Disponibilité à confirmer','Annuaire public — disponibilité à confirmer',1,0
WHERE NOT EXISTS (SELECT 1 FROM directory_listings WHERE phone='+2290162074242' OR lower(business_name)=lower('LA BULLE DE MACY'));

INSERT OR IGNORE INTO directory_listings
(id,business_name,category,specialty,description,phone,city,district,source_url,availability_status,verification_status,is_published,is_xwelio_partner)
SELECT
  'xw-dir-perles-021','RESIDENCE LES PERLES','Appartements meublés','Location d’appartements meublés','Résidence proposant la location d’appartements meublés.','+2290195868840','Cotonou','Étoile Rouge','https://www.goafricaonline.com/bj/annuaire/residence','Disponibilité à confirmer','Annuaire public — disponibilité à confirmer',1,0
WHERE NOT EXISTS (SELECT 1 FROM directory_listings WHERE phone='+2290195868840' OR lower(business_name)=lower('RESIDENCE LES PERLES'));

INSERT OR IGNORE INTO directory_listings
(id,business_name,category,specialty,description,phone,city,district,source_url,availability_status,verification_status,is_published,is_xwelio_partner)
SELECT
  'xw-dir-resori-022','RESIDENCE ORI','Appartements meublés','Résidence et hébergement','Résidence située à Fidjrossè.','+2290167386373','Cotonou','Fidjrossè','https://www.goafricaonline.com/bj/annuaire/residence','Disponibilité à confirmer','Annuaire public — disponibilité à confirmer',1,0
WHERE NOT EXISTS (SELECT 1 FROM directory_listings WHERE phone='+2290167386373' OR lower(business_name)=lower('RESIDENCE ORI'));

INSERT OR IGNORE INTO directory_listings
(id,business_name,category,specialty,description,phone,city,district,source_url,availability_status,verification_status,is_published,is_xwelio_partner)
SELECT
  'xw-dir-dipson-023','DIPSON HÔTEL','Appartements meublés','Appartements meublés','Hébergement et appartements meublés à Sainte Rita.','+2290197370854','Cotonou','Sainte Rita','https://www.goafricaonline.com/bj/annuaire/residence','Disponibilité à confirmer','Annuaire public — disponibilité à confirmer',1,0
WHERE NOT EXISTS (SELECT 1 FROM directory_listings WHERE phone='+2290197370854' OR lower(business_name)=lower('DIPSON HÔTEL'));

INSERT OR IGNORE INTO directory_listings
(id,business_name,category,specialty,description,phone,city,district,source_url,availability_status,verification_status,is_published,is_xwelio_partner)
SELECT
  'xw-dir-imprevu-024','L’IMPRÉVU','Appartements meublés','Hébergement','Établissement référencé à Ganhi.','+2290166974040','Cotonou','Ganhi','https://www.goafricaonline.com/bj/annuaire/residence','Disponibilité à confirmer','Annuaire public — disponibilité à confirmer',1,0;


INSERT OR IGNORE INTO directory_listings
(id,business_name,category,specialty,description,phone,city,district,source_url,availability_status,verification_status,is_published,is_xwelio_partner)
SELECT 'xw-dir-gracealu-025','Ets Grâce Alu Bénin','Petits travaux','Menuiserie aluminium et vitrerie','Menuiserie aluminium, vitrerie, portes métalliques vitrées, murs rideaux et volets roulants.','+2290197482515','Cotonou',NULL,'https://www.connect.bj/fr/business/ets-grace-alu-benin/','Disponibilité à confirmer','Profil BConnect — coordonnées publiques, disponibilité à confirmer',1,0
WHERE NOT EXISTS (SELECT 1 FROM directory_listings WHERE phone='+2290197482515' OR lower(business_name)=lower('Ets Grâce Alu Bénin'));

INSERT OR IGNORE INTO directory_listings
(id,business_name,category,specialty,description,phone,city,district,source_url,availability_status,verification_status,is_published,is_xwelio_partner)
SELECT 'xw-dir-iboukou-026','Sté IBOUKOU OLUWA','Petits travaux','Peinture bâtiment','Travaux de peinture bâtiment.','+2290197071865','Cotonou',NULL,'https://www.connect.bj/fr/business/ste-iboukou-oluwa/','Disponibilité à confirmer','Profil BConnect vérifié — disponibilité à confirmer',1,0
WHERE NOT EXISTS (SELECT 1 FROM directory_listings WHERE phone='+2290197071865' OR lower(business_name)=lower('Sté IBOUKOU OLUWA'));

INSERT OR IGNORE INTO directory_listings
(id,business_name,category,specialty,description,phone,city,district,source_url,availability_status,verification_status,is_published,is_xwelio_partner)
SELECT 'xw-dir-francyl-027','FRANCYL PEINTURE','Petits travaux','Peinture bâtiment','Travaux de peinture bâtiment.','+2290151017731','Cotonou',NULL,'https://www.connect.bj/fr/business/francyl-peinture/','Disponibilité à confirmer','Profil BConnect vérifié — disponibilité à confirmer',1,0
WHERE NOT EXISTS (SELECT 1 FROM directory_listings WHERE phone='+2290151017731' OR lower(business_name)=lower('FRANCYL PEINTURE'));

INSERT OR IGNORE INTO directory_listings
(id,business_name,category,specialty,description,phone,city,district,source_url,availability_status,verification_status,is_published,is_xwelio_partner)
SELECT 'xw-dir-ola-028','Ola Plomberie','Dépannage','Plomberie','Travaux et dépannage de plomberie.','+2290190746671','Cotonou',NULL,'https://www.connect.bj/fr/business/ola-plomberie/','Disponibilité à confirmer','Profil BConnect vérifié — disponibilité à confirmer',1,0
WHERE NOT EXISTS (SELECT 1 FROM directory_listings WHERE phone='+2290190746671' OR lower(business_name)=lower('Ola Plomberie'));

INSERT OR IGNORE INTO directory_listings
(id,business_name,category,specialty,description,phone,city,district,source_url,availability_status,verification_status,is_published,is_xwelio_partner)
SELECT 'xw-dir-impeccable-029','Impeccable Froid','Dépannage','Climatisation et froid','Prestations de climatisation et froid.','+2290191494522','Cotonou',NULL,'https://www.connect.bj/fr/business/impeccable-froid/','Disponibilité à confirmer','Profil BConnect vérifié — disponibilité à confirmer',1,0
WHERE NOT EXISTS (SELECT 1 FROM directory_listings WHERE phone='+2290191494522' OR lower(business_name)=lower('Impeccable Froid'));

INSERT OR IGNORE INTO directory_listings
(id,business_name,category,specialty,description,phone,city,district,source_url,availability_status,verification_status,is_published,is_xwelio_partner)
SELECT 'xw-dir-bhs-030','BHS Bâtiment, Habitation et Services','Petits travaux','Maçonnerie et travaux immobiliers','Exécution et suivi de travaux immobiliers et conseil en construction.','+2290195099715','Cotonou',NULL,'https://www.connect.bj/fr/business/bhs-batiment-habitation-et-services/','Disponibilité à confirmer','Profil BConnect vérifié — disponibilité à confirmer',1,0
WHERE NOT EXISTS (SELECT 1 FROM directory_listings WHERE phone='+2290195099715' OR lower(business_name)=lower('BHS Bâtiment, Habitation et Services'));

INSERT OR IGNORE INTO directory_listings
(id,business_name,category,specialty,description,phone,city,district,source_url,availability_status,verification_status,is_published,is_xwelio_partner)
SELECT 'xw-dir-valery-031','Ets Valery Electricité','Dépannage','Électricité bâtiment','Travaux et dépannage électrique bâtiment.','+2290166515996','Cotonou',NULL,'https://www.connect.bj/fr/business/ets-valery-electricit%C3%A9/','Disponibilité à confirmer','Profil BConnect — coordonnées publiques, disponibilité à confirmer',1,0
WHERE NOT EXISTS (SELECT 1 FROM directory_listings WHERE phone='+2290166515996' OR lower(business_name)=lower('Ets Valery Electricité'));
