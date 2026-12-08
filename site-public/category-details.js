(()=>{
 const params=new URLSearchParams(location.search);
 const service=params.get('service')||document.body.dataset.service||'';
 const serviceKey=service;
 const detail=params.get('detail')||'';
 const categoryMap={'depannage':'Dépannage','nettoyage':'Nettoyage','livraison':'Livraison','courses':'Courses','petits-travaux':'Petits travaux','assistance-technique':'Assistance technique','transport':'Transport','loisirs':'Loisirs & sorties','appartements-meubles':'Appartements meublés','immobilier':'Autres activités immobilières','beaute-bien-etre':'Beauté & bien-être','commerce':'Commerce','autres-services':'Autres services','hotels':'Hôtels'};
 const category=categoryMap[service]||({'restaurants':'Restauration et sorties','maquis':'Restauration et sorties','traiteur':'Restauration et sorties','bars-lounges':'Restauration et sorties','nightclubs':'Restauration et sorties','photographie-video':'Autres services','evenementiel':'Autres services','jardinage':'Autres services','salon-coiffure':'Beauté et bien-être','barber-shop':'Beauté et bien-être','institut-beaute':'Beauté et bien-être','spa-massage':'Beauté et bien-être','onglerie':'Beauté et bien-être'}[service]||service);
 const serviceAliases={'hotels':['hotel','hôtel','resort','auberge'],'restaurants':['restaurant','restaurants','resto','restauration','brunch','cafe'],'maquis':['maquis','restaurant'],'traiteur':['traiteur','catering'],'bars-lounges':['bar','bars','lounge','rooftop','pub'],'nightclubs':['nightclub','night club','discotheque','boite de nuit','club'],'restaurants':['restaurant','restaurants','resto','restauration','brunch','cafe'],'maquis':['maquis'],'traiteur':['traiteur','catering'],'bars-lounges':['bar','bars','lounge','rooftop','maquis','pub'],'nightclubs':['nightclub','night club','discotheque','boite de nuit','club'],'beaute-bien-etre':['beaute','bien etre','coiffure','spa','massage','esthetique'],'appartements-meubles':['appartement','studio meuble','residence meublee','logement meuble'],'transport':['transport','chauffeur','taxi','demenagement'],'autres-services':['jardinage','photographie','photographe','video','evenementiel']};
 const title=document.getElementById('detailTitle');
 const intro=document.getElementById('detailIntro');
 const detailLabels={'nightclubs':'Night-clubs / Boîtes de nuit','bars-lounges':'Bars / Lounges','restaurants':'Restaurants','maquis':'Maquis','traiteur':'Traiteurs','hotels':'Hôtels','activites':'Loisirs et sorties','beaute-bien-etre':'Beauté et bien-être','appartement-meuble':'Appartements meublés','nettoyage':'Nettoyage','depannage':'Dépannage','petits-travaux':'Petits travaux','assistance-technique':'Assistance technique','livraison':'Livraison','courses':'Courses','transport':'Transport','demenagement':'Déménagement','jardinage':'Jardinage','photographie-video':'Photographie / Vidéo','evenementiel':'Événementiel'};
 const root=document.getElementById('categoryProviderDirectory');
 const categorySwitcher=document.getElementById('categorySwitcher');
 if(categorySwitcher) categorySwitcher.addEventListener('change',()=>{
  if(categorySwitcher.value) location.assign('recherche.html?service='+encodeURIComponent(categorySwitcher.value)+'&detail='+encodeURIComponent(categorySwitcher.value));
 });

 title.textContent=detailLabels[detail]||category||'Prestataires';
 if(intro)intro.textContent='';
 const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const groups={
 'Restauration et sorties':['restaurant','restauration','maquis','traiteur','bar','lounge','nightclub','discotheque','cafe'],
 'Dépannage':['depannage','plomberie','plombier','electricite','electricien','climatisation','climatiseur','reparation','serrurerie','electromenager'],
 'Nettoyage':['nettoyage','menage','entretien','cleaning'],
 'Livraison':['livraison','livreur','coursier','colis','repas','achats','commande','express'],
 'Courses':['courses','achat','marche','supermarche','pharmacie'],
 'Petits travaux':['petits travaux','bricolage','peinture','menuiserie','maconnerie','soudure','reparation'],
 'Assistance technique':['assistance technique','informatique','ordinateur','wifi','television','telephone','maintenance'],
 'Transport':['transport','chauffeur','taxi','demenagement','colis'],
 'Loisirs & sorties':['loisir','restaurant','restauration','bar','lounge','rooftop','maquis','nightclub','discotheque','evenement','spectacle','tourisme','activite'],
 'Appartements meublés':['appartement','logement','studio','residence','meuble'],
 'Autres activités immobilières':['agence immobiliere','immobilier','gestion locative','vente immobiliere','location immobiliere'],
 'Beauté & bien-être':['beaute','maquillage','maquilleur','maquilleuse','esthetique','coiffure','spa','soin'],
 'Commerce':['commerce','boutique','magasin','vente','vendeur','vendeuse','detail','supermarche'],
 'Autres services':['jardinage','entretien exterieur','aide ponctuelle','autres services'], 'Hôtels':['hotel','hôtel','resort','auberge']};
 const leisure={
 'nightclubs':['nightclub','night club','discotheque','boite de nuit','makoomba','3.14'],
 'maquis':['maquis'],
 'traiteur':['traiteur','catering'],
 'bars-lounges':['bar','lounge','rooftop','terrasse'],
 'restaurants':['restaurant','resto','brasserie','brunch','cafe','hotel restaurant'], 'hotels':['hotel','hébergement','hebergement','resort','auberge'],
 'activites':['loisir','activite','plage','parc','cinema','tourisme','nautique'],
 'evenements':['evenement','spectacle','concert','festival'],
 'sorties-famille':['parc','plage','cinema','restaurant','activite','loisir']};
 const detailAliases={
 'livraison de repas ou achats':['livraison','repas','courses','achat','commande'],
 'livraison de colis':['livraison','colis','coursier','transport'],
 'reservation restaurant':['restaurant','resto','brunch','cafe'],
 'reservation nightclub':['nightclub','night club','discotheque','boite de nuit','club'],
 'studio meuble':['studio','appartement','logement','meuble'],
 'appartement une chambre salon':['appartement','chambre','logement'],
 'appartement deux chambres':['appartement','chambre','logement'],
 'residence meublee':['residence','appartement','logement','meuble'],
 'location moyenne duree':['location','appartement','logement','meuble'],
 'maquillage':['maquillage','maquilleur','maquilleuse','beaute','esthetique'],
 'commerce':['commerce','boutique','magasin','vente','vendeur','vendeuse','detail','supermarche'],
 'restaurants':['restaurant','resto','restauration','brasserie','brunch'], 'maquis':['maquis'], 'traiteur':['traiteur','catering'], 'bars-lounges':['bar','lounge','rooftop','buvette'], 'nightclubs':['nightclub','discotheque','boite de nuit','club'], 'cafes-brunchs':['cafe','brunch','coffee'], 'coiffure':['coiffure','coiffeur','salon de coiffure'], 'barber-shop':['barber','barbier'], 'onglerie':['onglerie','manucure','pedicure'], 'plomberie':['plomberie','plombier'], 'electricite':['electricite','electricien'], 'climatisation':['climatisation','climatiseur'], 'informatique':['informatique','ordinateur','maintenance informatique'], 'wifi':['wifi','internet','reseau'], 'television':['television','tv'], 'reparation-telephone':['reparation telephone','telephone','gsm'], 'livraison-repas':['livraison repas','repas','food'], 'livraison-colis':['livraison colis','colis','coursier'], 'demenagement':['demenagement','demenageur'], 'jardinage':['jardinage','jardinier']};
 const terms=(serviceAliases[detail]||serviceAliases[service]||groups[category]||[category]).map(norm);
 const strictAccommodation = service==='hotels' || service==='appartements-meubles' || service==='immobilier';
 const chosen=norm(detail);
 const leisureType=service==='loisirs' ? (Object.keys(leisure).find(k=>norm(k)===chosen)||'') : '';
 const detailTerms=(detailAliases[chosen]||((chosen==='maquillage'||chosen==='commerce')?groups[category]||[chosen]:[chosen,...chosen.split(' ').filter(w=>w.length>3)])).map(norm).filter(Boolean);
 let all=[];
 const card=p=>{
  const el=document.createElement('article');el.className='directory-card directory-provider-card';
  const businessName=p.business_name||p.title||p.full_name||'Établissement';
  const officialPhoto=(p.photo_url||p.image_url||p.logo_url||'');
  const photo=document.createElement('img');photo.className='directory-provider-photo';
  photo.src=officialPhoto||'assets/no-establishment-photo.svg';
  photo.alt=officialPhoto?('Photo publiée pour '+businessName):('Photo réelle non fournie pour '+businessName);
  const photoStatus=document.createElement('p');photoStatus.className='directory-photo-status';
  photoStatus.textContent=officialPhoto?'Photo publiée par la fiche':'Photo non fournie par l’établissement';
  photo.loading='lazy';photo.decoding='async';photo.onerror=()=>{photo.onerror=null;photo.src='assets/no-establishment-photo.svg';photoStatus.textContent='Photo réelle indisponible — à vérifier';};
  const name=document.createElement('h3');name.textContent=businessName;
  const trade=document.createElement('p');trade.className='directory-trade';trade.textContent=[p.specialty,p.category].filter(Boolean).join(' · ')||detail||category;
  const profileStatus=document.createElement('p');profileStatus.className='directory-status';
  profileStatus.textContent=p.profile_status||(p.record_type==='partner'?'Partenaire XWELIO SERVICES vérifié':'Référence publique — inscription nationale et disponibilité à confirmer');
  const description=document.createElement('p');description.className='directory-description';
  description.textContent=p.description||([p.specialty||detail||category,p.city].filter(Boolean).join(' — '));
  const addressValue=[p.address,p.business_address,p.district,p.city].filter(Boolean).join(', ');
  const address=document.createElement('p');address.className='directory-zone';
  if(addressValue){const pin=document.createElement('span');pin.setAttribute('aria-hidden','true');pin.className='xw-icon';pin.innerHTML='<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>';address.append(pin,document.createTextNode(addressValue));}
  const link=document.createElement('a');link.className='button button-orange directory-booking-button';
  const leisureBookingCategories={
   'restaurants':'Restaurants','maquis':'Maquis','traiteur':'Traiteurs',
   'bars-lounges':'Bars / Lounges','nightclubs':'Nightclubs',
   'activites':'Loisirs & sorties','evenements':'Événements','sorties-famille':'Loisirs & sorties'
  };
  const bookingService=service==='loisirs'?(leisureBookingCategories[detail]||category):category;
  const recordType=norm(p.record_type);
  const backendRecord=['partner','directory','accommodation'].includes(recordType);
  const backendProviderId=backendRecord?(p.id||''):'';
  link.href='reservation.html?service='+encodeURIComponent(bookingService)+'&detail='+encodeURIComponent(detail||p.specialty||'')+'&provider='+encodeURIComponent(backendProviderId)+'&providerName='+encodeURIComponent(businessName)+'&providerAddress='+encodeURIComponent(addressValue)+'&providerCity='+encodeURIComponent(p.city||'')+'&providerDistrict='+encodeURIComponent(p.district||'');
  link.textContent=(['hotels','appartements-meubles','loisirs'].includes(service))?'Réserver':'Faire une demande';
  const isPartner=p.record_type==='partner'||Number(p.is_xwelio_partner)===1;
  let visual=photo;
  if(!officialPhoto){el.classList.add('directory-card-compact');visual=document.createElement('span');visual.className='directory-monogram';visual.setAttribute('aria-hidden','true');visual.textContent=businessName.replace(/^(hôtel|hotel|restaurant|maquis|bar|pension|auberge|motel|salon|boutique|ets\.?|établissements?)\s+/i,'').replace(/[^\p{L}\p{N}]/gu,'').slice(0,2).toUpperCase()||'XS';}
  el.append(visual,name,trade);
  if(isPartner)el.append(profileStatus);
  el.append(description);
  if(addressValue)el.append(address);
  el.append(link);
  return el;
 };
 const familyMatchers={
  'hotels':/\bhotel\b|\bhôtel\b|hotellerie|etablissement hotelier/,
  'restaurants':/restaurant|restauration|resto|brasserie|cafe|brunch/,
  'maquis':/maquis|restaurant/,
  'traiteur':/traiteur|catering/,
  'bars-lounges':/bar|lounge|rooftop|pub|terrasse/,
  'nightclubs':/night ?club|discotheque|boite de nuit|club/,
  'photographie-video':/photograph|video|videaste|studio photo/,
  'loisirs':/loisir|sortie|restaurant|resto|maquis|bar|lounge|night ?club|discotheque|cinema|tourisme|excursion|plage|activite|evenement/,
  'beaute-bien-etre':/beaute|bien etre|maquillage|maquilleur|coiffure|esthetique|institut|spa|massage|onglerie|manucure|pedicure/,
  'appartements-meubles':/appartements? meubles?|location meublee|location d appartement|logements? meubles?|studios? meubles?|residences? meublees?/,
  'immobilier':/agence immobiliere|gestion locative|vente immobiliere|location immobiliere|promotion immobiliere/,
  'nettoyage':/nettoyage|menage|entretien|pressing|cleaning|lavage/,
  'livraison':/livraison|coursier|livreur|colis|express/,
  'courses':/courses|achat|marche|supermarche|pharmacie/,
  'transport':/transport|chauffeur|taxi|demenagement|vehicule|location de voiture/,
  'depannage':/depannage|plomberie|plombier|electricite|electricien|climatisation|reparation|serrurerie/,
  'petits-travaux':/petits travaux|bricolage|peinture|menuiserie|maconnerie|soudure/,
  'assistance-technique':/assistance technique|informatique|ordinateur|wifi|television|telephone|maintenance/,
  'commerce':/commerce|boutique|magasin|vente|supermarche|retail/,
  'autres-services':/jardinage|photographie|photographe|video|evenementiel|autres services/
 };
 const PAGE=36;let shown=PAGE,currentCity='Cotonou',currentQuery='';
 const render=()=>{
  const sourceText=p=>norm([p.category,p.specialty,p.description,p.business_name,p.title,p.full_name].filter(Boolean).join(' '));
  const categoryOf=p=>norm(p.category||'').replace(/\s+/g,' ').trim();
  const categoryMatch=p=>{
   const c=categoryOf(p), sp=norm(p.specialty||''), desc=norm(p.description||'');
   const allText=[c,sp,desc,norm(p.business_name||p.title||'')].join(' ');
   if(serviceKey==='hotels') return /^(hotel|hotels|hotellerie|etablissement hotelier)$/.test(c) || (/hotel|hotellerie/.test(sp+' '+desc) && !/appartement|studio meuble|residence meublee/.test(sp+' '+desc));
   if(serviceKey==='restaurants') return /restaurant|restauration|resto|brasserie|cafe|brunch/.test(c+' '+sp+' '+desc) && !/maquis|traiteur|bar lounge|night ?club|discotheque|boite de nuit/.test(c+' '+sp);
   if(serviceKey==='maquis') return /maquis/.test(c+' '+sp+' '+desc);
   if(serviceKey==='traiteur'||serviceKey==='traiteurs') return /traiteur|catering/.test(c+' '+sp+' '+desc);
   if(serviceKey==='bars-lounges') return /bar|lounge|rooftop|pub|terrasse/.test(c+' '+sp+' '+desc) && !/night ?club|discotheque|boite de nuit|maquis/.test(c+' '+sp);
   if(serviceKey==='nightclubs') return /night ?club|discotheque|boite de nuit|club/.test(c+' '+sp+' '+desc);
   if(serviceKey==='appartements-meubles') return /appartement(s)? meuble(s)?|logement(s)? meuble(s)?|location meublee|studio meuble|residence meublee/.test(c+' '+sp+' '+desc) && !/hotel|hotellerie/.test(c);
   if(serviceKey==='immobilier') return /immobilier|agence immobiliere|gestion locative|promotion immobiliere|location immobiliere/.test(c+' '+sp) && !/appartement(s)? meuble(s)?|studio meuble|residence meublee/.test(c+' '+sp);
   if(serviceKey==='livraison') return /livraison/.test(c) || (/livraison|coursier|livreur|colis express/.test(sp+' '+desc) && !/transport de personnes|taxi/.test(sp+' '+desc));
   if(serviceKey==='transport') return /^(transport|transport et demenagement)$/.test(c) || (/transport|chauffeur|taxi|demenagement|location de voiture/.test(c+' '+sp) && !/livraison|coursier|livreur/.test(sp+' '+desc));
   if(serviceKey==='loisirs') return /loisir|sortie|restauration|restaurant|maquis|bar|lounge|night ?club|discotheque|evenementiel|activite/.test(c) || /loisir|sortie|restaurant|maquis|bar|lounge|night ?club|discotheque|cinema|tourisme|excursion|plage|activite|evenement/.test(sp+' '+desc);
   if(serviceKey==='depannage') return /depannage|plomberie|electricite|climatisation|reparation|serrurerie/.test(c+' '+sp);
   if(serviceKey==='nettoyage') return /nettoyage|menage|entretien|pressing|lavage/.test(c+' '+sp);
   if(serviceKey==='courses') return /courses|achat|approvisionnement/.test(c+' '+sp);
   if(serviceKey==='petits-travaux') return /petits travaux|bricolage|peinture|menuiserie|maconnerie|soudure/.test(c+' '+sp);
   if(serviceKey==='assistance-technique') return /assistance technique|informatique|maintenance informatique|reparation telephone|wifi/.test(c+' '+sp);
   if(serviceKey==='beaute-bien-etre') return /beaute|bien etre|coiffure|esthetique|institut|spa|massage|onglerie|manucure|pedicure/.test(c+' '+sp);
   if(serviceKey==='commerce') return /commerce|boutique|magasin|vente|supermarche|retail/.test(c+' '+sp);
   if(serviceKey==='autres-services') return /jardinage|photograph|video|evenementiel|autres services/.test(c+' '+sp);
   return c===norm(category||serviceKey);
  };
  const base=all.filter(categoryMatch);
  // Apply the chosen specialty only when it yields results; otherwise show the full category
  // instead of an empty screen. This prevents missing specialties from hiding known providers.
  let filtered=base;
  if(detail && serviceKey==='loisirs' && leisureType){
   filtered=base.filter(p=>isDetailMatch(p));
  } else if(detail && serviceKey==='beaute-bien-etre'){
   const key=norm(detail);
   const words=(detailAliases[key]||[key]).map(norm).filter(x=>x.length>2);
   if(words.length){const sub=base.filter(p=>{const t=norm(p.specialty||'');return words.some(w=>t.includes(w));});if(sub.length)filtered=sub;}
  }

  // Deduplicate by normalized business name + city while preserving the richest record.
  const unique=new Map();
  filtered.forEach(p=>{const k=norm(p.business_name||p.title||p.full_name)+'|'+norm(p.city);if(!unique.has(k))unique.set(k,p);else{const old=unique.get(k);unique.set(k,{...p,...old,...Object.fromEntries(['photo_url','image_url','logo_url','website','address','description','specialty','district'].filter(f=>!old[f]&&p[f]).map(f=>[f,p[f]]))});}});
  const allRows=[...unique.values()];
  // Filtre par ville et affichage progressif : l'annuaire compte plusieurs milliers de fiches.
  const cityCounts=new Map();allRows.forEach(p=>{const c=(p.city||'').trim();if(c)cityCounts.set(c,(cityCounts.get(c)||0)+1);});
  const priority=['Cotonou','Abomey-Calavi','Porto-Novo','Sèmè-Kpodji','Ouidah','Parakou'];
  const cities=[...cityCounts.keys()].sort((a,b)=>{const ia=priority.indexOf(a),ib=priority.indexOf(b);if(ia!==-1||ib!==-1)return (ia===-1?99:ia)-(ib===-1?99:ib);return a.localeCompare(b,'fr');});
  if(currentCity!=='all'&&!cityCounts.has(currentCity))currentCity='all';
  const nameQuery=norm(currentQuery);
  const rows=allRows.filter(p=>(currentCity==='all'||(p.city||'').trim()===currentCity)&&(!nameQuery||norm([p.business_name,p.title,p.full_name,p.district,p.specialty].filter(Boolean).join(' ')).includes(nameQuery)));
  root.innerHTML='';
  const tools=document.createElement('div');tools.className='directory-tools';
  const cityLabel=document.createElement('label');cityLabel.className='directory-tool';cityLabel.textContent='Ville';
  const citySelect=document.createElement('select');citySelect.setAttribute('aria-label','Filtrer par ville');
  citySelect.append(new Option('Toutes les villes ('+allRows.length+')','all'));
  cities.forEach(c=>citySelect.append(new Option(c+' ('+cityCounts.get(c)+')',c)));
  citySelect.value=currentCity;citySelect.addEventListener('change',()=>{currentCity=citySelect.value;shown=PAGE;render();});
  cityLabel.append(citySelect);
  const searchLabel=document.createElement('label');searchLabel.className='directory-tool';searchLabel.textContent='Nom ou quartier';
  const searchInput=document.createElement('input');searchInput.type='search';searchInput.placeholder='Ex. Haie Vive, Fidjrossè…';searchInput.value=currentQuery;
  let typing;searchInput.addEventListener('input',()=>{clearTimeout(typing);typing=setTimeout(()=>{currentQuery=searchInput.value;shown=PAGE;render();const again=root.querySelector('.directory-tools input');if(again){again.focus();again.setSelectionRange(again.value.length,again.value.length);}},250);});
  searchLabel.append(searchInput);
  if(allRows.length>12)tools.append(cityLabel,searchLabel);
  const count=document.createElement('p');count.className='directory-results-count';count.textContent=rows.length+' établissement'+(rows.length>1?'s':'')+(currentCity!=='all'?' à '+currentCity:'');
  root.append(tools,count);
  if(rows.length)rows.slice(0,shown).forEach(p=>root.append(card(p)));
  else {
   const empty=document.createElement('div');empty.className='directory-empty-message';
   const text=document.createElement('p');text.textContent=currentQuery?'Aucun établissement ne correspond à cette recherche.':'Aucun établissement affiché pour cette prestation pour le moment.';
   const request=document.createElement('a');request.className='button button-orange';request.href='reservation.html?service='+encodeURIComponent(category||categoryMap[serviceKey]||serviceKey)+'&detail='+encodeURIComponent(detail||'');
   request.textContent='Demander cette prestation';
   empty.append(text,request);root.append(empty);
  }
  if(rows.length>shown){const more=document.createElement('button');more.type='button';more.className='button directory-more';more.textContent='Afficher plus ('+(rows.length-shown)+' restants)';more.addEventListener('click',()=>{shown+=PAGE;render();});root.append(more);}
 };

 if(!service){root.innerHTML='';return;}
 // Établissements et activités publiquement recensés à Cotonou.
 // Ils sont affichés comme fiches informatives, jamais comme partenaires XWELIO SERVICES confirmés.
 const publicListings = [
  ['Maquis Le Yao','Restaurants et maquis','Restaurant / maquis','Akpakpa','Cotonou'],
  ['Maquis Tata Vivi','Restaurants et maquis','Maquis béninois','Scoa-Gbéto','Cotonou'],
  ['Maquis Super Pili Pili','Restaurants et maquis','Restaurant / maquis','Zongo','Cotonou'],
  ['Maquis le Kédjenou','Restaurants et maquis','Maquis et spécialités ivoiriennes','Akpakpa – Missessin','Cotonou'],
  ['Ya-Hala','Restaurants et maquis','Restaurant','Cotonou','Cotonou'],
  ['La Pirogue','Restaurants et maquis','Restaurant','Cotonou','Cotonou'],
  ["L’Imprévu",'Restaurants et maquis','Restaurant','Cotonou','Cotonou'],
  ['La Cabane du Pêcheur','Restaurants et maquis','Restaurant de poissons et fruits de mer','Fidjrossè','Cotonou'],
  ['Face À La Mer','Restaurants et maquis','Restaurant','Fidjrossè','Cotonou'],
  ['La Villa Classic Lounge','Bars, buvettes et lounges','Lounge bar / restauration','Cadjèhoun','Cotonou'],
  ['Maquis du Port','Restaurants et maquis','Maquis / bar-restaurant','Cotonou','Cotonou'],
  ['Atlantico Bar-restaurant Entre copains','Restaurants et maquis','Bar-restaurant','Cotonou','Cotonou'],
  ['Restaurant Lamarmite Chef Grâce','Restaurants et maquis','Restaurant','Cotonou','Cotonou'],
  ['Bar restaurant Chez Vivien','Restaurants et maquis','Bar-restaurant','Cotonou','Cotonou'],
  ['Tacos Express','Restaurants et maquis','Restauration rapide','Cotonou','Cotonou'],
  ['La Brasserie de l’Institut Français de Cotonou','Restaurants et maquis','Brasserie / restaurant','Cotonou','Cotonou'],
  ['Le Coquetel','Bars, buvettes et lounges','Bar-restaurant de plage','Fidjrossè','Cotonou'],
  ['Maquis du Bénin','Bars, buvettes et lounges','Maquis avec musique live','Gbèdjromèdé','Cotonou'],
  ['Le Terminus','Bars, buvettes et lounges','Bar à cocktails','Plateau','Cotonou'],
  ['La Plage Café','Bars, buvettes et lounges','Bar de plage','Fidjrossè','Cotonou'],
  ['Jammin Bar','Bars, buvettes et lounges','Bar / musique live','Houénoussou','Cotonou'],
  ['Le Djabi Lounge Bar','Bars, buvettes et lounges','Lounge bar','Boulevard de la Marina','Cotonou'],
  ['Code Bar','Bars, buvettes et lounges','Bar / soirées / musique live','Rue 230 – zone aéroport','Cotonou'],
  ['Calypso Night Club','Boîtes de nuit et discothèques','Night-club / discothèque','Haie Vive – Cadjèhoun','Cotonou'],
  ['Lemon Night Club','Boîtes de nuit et discothèques','Night-club','Guinkomey','Cotonou'],
  ['TGV Lounge Bar','Bars, buvettes et lounges','Lounge bar / soirées','Cadjèhoun','Cotonou'],
  ['O2 Lounge Bar','Bars, buvettes et lounges','Lounge bar / restaurant / club','Ganhi','Cotonou'],
  ['Vodun Bar','Bars, buvettes et lounges','Bar','Cotonou','Cotonou'],
  ['Daho Beach Club','Plages, paillotes et beach clubs','Beach club / restauration','Corniche d’Akpakpa','Cotonou'],
  ['Obama Beach','Plages, paillotes et beach clubs','Plage privée / restaurant / bar','Boulevard de la Marina','Cotonou'],
  ['Cali Cali','Plages, paillotes et beach clubs','Food court de plage / bar','Togbin – Fidjrossè','Cotonou'],
  ['Fondation Zinsou','Loisirs et divertissements','Expositions / événements culturels','Boulevard de la Marina','Cotonou'],
  ['Cinéma CanalOlympia Wologuèdè','Loisirs et divertissements','Cinéma','Wologuèdè','Cotonou'],
  ['Club Hippique de Cotonou','Loisirs et divertissements','Équitation','Cotonou','Cotonou'],
  ['KOBA Centre','Loisirs et divertissements','Loisirs / jeux','Cotonou','Cotonou'],
  ['IleGames','Loisirs et divertissements','Jeux de société','Cotonou','Cotonou'],
  ['Bab’s Dock','Loisirs et divertissements','Balades en pirogue / détente','Cotonou – lagune','Cotonou'],
  ['Artisttik Africa','Loisirs et divertissements','Spectacles / ateliers / événements','Cotonou','Cotonou'],
  ['Tour guidé du 3e arrondissement','Visites guidées et excursions','Visite à pied / découverte urbaine','3e arrondissement','Cotonou'],
  ['Visite guidée du marché Dantokpa','Visites guidées et excursions','Visite de marché avec guide','Dantokpa','Cotonou'],
  ['Tour de ville de Cotonou','Visites guidées et excursions','Circuit urbain / patrimoine','Centre-ville','Cotonou'],
  ['Excursion lac Nokoué et Ganvié','Visites guidées et excursions','Excursion en pirogue / village lacustre','Départ Cotonou – Ganvié','Cotonou / Ganvié'],
  ['Nokoué Tour Bénin','Visites guidées et excursions','Agence de visites guidées','Ganvié – Abomey-Calavi','Abomey-Calavi'],
  ['Ganvié Visite-Tourisme','Visites guidées et excursions','Visites guidées / excursions','Ganvié – Abomey-Calavi','Abomey-Calavi'],
  ['Visit Ganvié Tourism','Visites guidées et excursions','Visites guidées / excursions','Ganvié – Sô-Ava','Sô-Ava'],
  ['Makoomba','Boîtes de nuit et discothèques','Night-club, bar et restaurant','Route de l’Aéroport','Cotonou'],
  ['3.14 Atelier','Boîtes de nuit et discothèques','Restaurant, pub, bar à cocktails et espace de sortie','Haie Vive, Piste Amalco','Cotonou'],
  ['Le Code Bar','Restauration et sorties','Bar et lieu de sortie','Rue 230 / zone aéroport','Cotonou'],
  ['Super U — Centre commercial Erevan','Commerce et boutique','Supermarché / commerce','Centre commercial Erevan, Cotonou','Cotonou'],
 ].map((v,i)=>({id:'public-cotonou-'+(i+1),business_name:v[0],category:v[1],specialty:v[2],district:v[3],city:v[4],description:(v[2]+' à '+v[4]+(v[3]?' — '+v[3]:'')),record_type:'public_reference',is_xwelio_partner:0,verification_status:'Référencement public'}));
 // Hôtels identifiés sur les sites officiels des établissements.
 // Ils sont présentés comme établissements (pas comme partenaires XWELIO SERVICES).
 const officialHotelListings = [
  {id:'hotel-azalai-cotonou',business_name:'Azalaï Hôtel Cotonou',category:'Hôtels',specialty:'Hôtel — 120 chambres et suites',district:'Étoile Rouge',city:'Cotonou',description:'Hôtel proposant des chambres et suites à Cotonou.',website:'https://www.azalai.com/azalai-hotel-cotonou',photo_url:'https://image-tc.galaxy.tf/wijpeg-d77i1ufujd1d4tiod105of9di/front-5.jpg?width=960',record_type:'official_public_listing'},
  {id:'hotel-sofitel-cotonou',business_name:'Sofitel Cotonou Marina Hotel & Spa',category:'Hôtels',specialty:'Hôtel 5 étoiles — hébergement et spa',district:'Boulevard de la Marina',city:'Cotonou',description:'Hôtel avec hébergement et prestations de spa sur le boulevard de la Marina à Cotonou.',website:'https://all.accor.com/hotel/B845/index.fr.shtml',record_type:'official_public_listing'},
  {id:'hotel-novotel-orisha',business_name:'Novotel Cotonou Orisha',category:'Hôtels',specialty:'Hôtel',city:'Cotonou',description:'Établissement hôtelier à Cotonou proposant des services d’hébergement.',record_type:'public_reference'},
  {id:'hotel-golden-tulip-diplomate',business_name:'Golden Tulip Le Diplomate Cotonou',category:'Hôtels',specialty:'Hôtel',city:'Cotonou',description:'Établissement hôtelier à Cotonou proposant des services d’hébergement.',record_type:'public_reference'},
  {id:'hotel-benin-royal',business_name:'Benin Royal Hotel',category:'Hôtels',specialty:'Hôtel',city:'Cotonou',description:'Établissement hôtelier à Cotonou proposant des services d’hébergement.',record_type:'public_reference'},
  {id:'hotel-maison-rouge',business_name:'Maison Rouge Cotonou',category:'Hôtels',specialty:'Hôtel',city:'Cotonou',description:'Établissement hôtelier à Cotonou proposant des services d’hébergement.',record_type:'public_reference'},
  {id:'hotel-sun-beach',business_name:'Sun Beach Hotel',category:'Hôtels',specialty:'Hôtel',city:'Cotonou',description:'Établissement hôtelier à Cotonou proposant des services d’hébergement.',record_type:'public_reference'},
  {id:'hotel-port',business_name:'Hôtel du Port',category:'Hôtels',specialty:'Hôtel',city:'Cotonou',description:'Établissement hôtelier à Cotonou proposant des services d’hébergement.',record_type:'public_reference'},
  {id:'hotel-agbeke',business_name:'Hôtel Agbeke',category:'Hôtels',specialty:'Hôtel',city:'Cotonou',description:'Établissement hôtelier à Cotonou proposant des services d’hébergement.',record_type:'public_reference'}
 ];
 const broadCategory=(category==='Commerce'||category==='Beauté & bien-être');
 const api='https://xwelio-api.xwelio-services.workers.dev/api/providers';
 const isLeisure=norm(category)==='loisirs sorties';
 const isDetailMatch=(p)=>{
  if(!isLeisure)return true;
  const t=norm([p.category,p.specialty,p.description,p.business_name].join(' '));
  const groups={
   'nightclubs':['nightclub','night club','discotheque','boite de nuit','discobar'],
   'traiteur':['traiteur','catering'],
   'bars-lounges':['bar','lounge','rooftop','buvette','terrasse','cocktail','pub'],
   'restaurants':['restaurant','resto','restauration','brasserie','brunch','cafe','cuisine'],
   'maquis':['maquis'],
   'activites':['loisir','activite','plage','parc','cinema','tourisme','nautique','jeux','equitation','culture','atelier'],
   'evenements':['evenement','spectacle','concert','festival','musique','exposition'],
   'sorties-famille':['parc','plage','cinema','restaurant','activite','loisir','jeux','visite']
  };
  const keys=groups[detail]||[];
  return !keys.length||keys.some(k=>t.includes(norm(k)));
 };
 const fetchPublic=async()=>{
  let remote=[], accommodations=[], recensement=[];
  try{const lr=await fetch('assets/annuaire-public.json',{cache:'no-store'});if(lr.ok){const j=await lr.json();recensement=Array.isArray(j)?j:[];}}
  catch(e){console.warn('Recensement local indisponible',e);}
  if(service==='appartements-meubles'){
   try{const ar=await fetch('https://xwelio-api.xwelio-services.workers.dev/api/accommodations',{cache:'no-store',signal:AbortSignal.timeout(5000)});if(ar.ok){const ad=await ar.json();accommodations=Array.isArray(ad.accommodations)?ad.accommodations.map(x=>({...x,business_name:x.title,category:'Appartements meublés',record_type:'accommodation'})):[];}}
   catch(e){console.warn('Logements publiés indisponibles',e);}
  }
  const local=[...recensement,...accommodations].filter(p=>norm(p.record_status)==='official_verified' || (p.record_type==='partner' && norm(p.status)==='approved'));
  const publicRecensement=recensement.filter(p=>norm(p.record_type)==='public reference');
  const curatedPublic=[...publicRecensement,...publicListings,...officialHotelListings].map(p=>({...p,record_type:p.record_type||'public_reference'}));
  const verifiedHotels=local.filter(p=>service==='hotels' && (norm(p.category).includes('hotel') || norm(p.specialty).includes('hotel') || norm(p.business_name).includes('hotel')));
  const categoryLocal=service==='hotels'?verifiedHotels:local;
  // N'afficher comme officiellement inscrit que les profils vérifiés. Les fiches en attente et les simples références publiques restent exclues.
  all=service==='hotels'?[...verifiedHotels,...officialHotelListings,...publicRecensement]:[...categoryLocal,...curatedPublic];
  render();
  try{
   const apiCategory=service==='appartements-meubles'?'Appartements meublés':service==='hotels'?'Hôtels':category;
   const r=await fetch(api+'?category='+encodeURIComponent(apiCategory),{cache:'no-store',signal:AbortSignal.timeout(8000)});
   if(r.ok){const d=await r.json();remote=Array.isArray(d.providers)?d.providers:[];}
  }catch(e){console.warn('Annuaire distant indisponible — affichage du recensement local conservé',e);}
  const merged=new Map();
  [...(service==='hotels'?remote.filter(p=>norm(p.category).includes('hotel')||norm(p.specialty).includes('hotel')||norm(p.business_name).includes('hotel')):remote),...categoryLocal,...(service==='hotels'?[...officialHotelListings,...publicRecensement]:curatedPublic)].forEach(p=>{
   const rawName=p.business_name||p.full_name||p.title||'';
   const key=norm(rawName).replace(/\s+/g,' ').trim()+'|'+norm(p.city||'');
   if(!rawName)return;
   if(!merged.has(key)){merged.set(key,{...p});return;}
   const previous=merged.get(key);
   const combined={...p,...previous};
   ['photo_url','image_url','logo_url','website','description','specialty','district','city','coverage_areas','address','business_address'].forEach(k=>{if(!combined[k]&&p[k])combined[k]=p[k];});
   if(!combined.id&&p.id)combined.id=p.id;
   merged.set(key,combined);
  });
  all=[...merged.values()].filter(p=>{
   // Le Worker ne renvoie que les lignes publiées et vérifiées pour les tables
   // directory_listings et xwelio_directory_profiles. Ne pas exiger publication_status
   // ici : ce champ n'est pas sélectionné dans certaines réponses SQL.
   const recordType=norm(p.record_type);
   const status=norm(p.status);
   const verification=norm(p.verification_status);
   const recordStatus=norm(p.record_status);
   const partner=(recordType==='partner' && (status==='approved'||verification==='verified')) || (p.is_xwelio_partner===1 && status==='approved');
   const verifiedDirectory=recordType==='directory'||recordType==='national directory';
   const publishedAccommodation=recordType==='accommodation' && (p.is_published===1||norm(p.publication_status)==='published');
   const publicReference=recordType==='public reference'||recordType==='official public listing';
   return partner||verifiedDirectory||publishedAccommodation||publicReference;
  });
  render();
 };
 fetchPublic();
})();
