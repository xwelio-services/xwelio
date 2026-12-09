const CONFIG={apiBase:"https://xwelio-api.xwelio-services.workers.dev"};
const toast=(msg)=>{const el=document.getElementById("toast");if(el){el.textContent=msg;el.classList.add("show");}};
const bookingForm=document.getElementById("bookingForm");
function markRequiredFields(){
 document.querySelectorAll("form label").forEach(label=>{
  const field=label.querySelector("input[required],select[required],textarea[required]");
  if(!field)return;
  /* Ne jamais remplacer le contenu d'un span : il peut contenir un champ mot de passe. */
  const first=label.firstChild;
  if(first&&first.nodeType===Node.TEXT_NODE&&!first.nodeValue.trim().endsWith("*")) first.nodeValue=first.nodeValue.replace(/\s+$/,'')+" *";
  label.classList.add("xwelio-required-label");
 });
}
markRequiredFields();
new MutationObserver(markRequiredFields).observe(document.body,{subtree:true,attributes:true,attributeFilter:["required","hidden"]});

const serviceField=document.getElementById("serviceSelect");
const providerSelect=document.getElementById("providerSelect");
const providerHint=document.getElementById("providerChoiceHint");
const providerLabel=document.getElementById("providerChoiceLabel");
const leisureFields=document.getElementById("leisureBookingFields");
const restaurantFields=document.getElementById("restaurantBookingFields");
const apartmentFields=document.getElementById("apartmentBookingFields");
const detailField=document.getElementById("serviceDetail");
const detailWrap=document.getElementById("serviceDetailWrap");
const bookingParams=new URLSearchParams(location.search);
const bookingPriceBase=Number(bookingParams.get("priceBase")||0);
const bookingPriceStartingAt=bookingParams.get("priceStartingAt")==="1";
const bookingPriceService=bookingParams.get("priceService")||"";
if(bookingPriceBase>0){const priceCalc={base:bookingPriceBase,commission:Math.round(bookingPriceBase*.15),total:Math.round(bookingPriceBase*1.15)};const box=document.getElementById("xwelioPriceBreakdown");if(box){box.hidden=false;const fmt=n=>new Intl.NumberFormat("fr-FR").format(n)+" FCFA";document.getElementById("xwelioPriceService").textContent=bookingPriceService+(bookingPriceStartingAt?" (tarif de départ, à confirmer selon les options)":"");document.getElementById("xwelioPriceBase").textContent=fmt(priceCalc.base);document.getElementById("xwelioPriceCommission").textContent=fmt(priceCalc.commission);document.getElementById("xwelioPriceTotal").textContent=fmt(priceCalc.total);document.getElementById("xwelioPriceNote").textContent="Tarif public relevé auprès du prestataire. Le montant final doit être confirmé avant tout encaissement. Paiement en ligne non activé dans cette version.";}}

const serviceMap={"depannage":"Dépannage","nettoyage":"Nettoyage","livraison":"Livraison","courses":"Courses","petits-travaux":"Petits travaux","assistance-technique":"Assistance technique","transport":"Transport","loisirs":"Loisirs & sorties","appartements-meubles":"Appartements meublés","beaute-bien-etre":"Beauté & bien-être","commerce":"Commerce","autres-services":"Autres services"};
const detailOptions={
 "Dépannage":["Plomberie","Électricité","Climatisation","Réparation électroménager","Serrurerie"],
 "Nettoyage":["Nettoyage de maison","Nettoyage d'appartement","Nettoyage de bureaux","Nettoyage après déménagement"],
 "Livraison":["Livraison de colis","Livraison de repas","Livraison de courses","Livraison de documents","Livraison urgente"],
 "Courses":["Courses au supermarché","Achats au marché","Achat en pharmacie","Autres achats"],
 "Petits travaux":["Montage de meubles","Peinture","Petite réparation","Installation et fixation"],
 "Assistance technique":["Assistance informatique","Installation Wi-Fi","Installation TV","Réparation téléphone"],
 "Transport":["Transport avec chauffeur","Transfert aéroport","Déménagement léger"],
 "Loisirs & sorties":["Restaurants & brunchs","Bars, lounges & rooftops","Night-clubs & discothèques","Activités & expériences","Événements & spectacles","Sorties en couple & en famille"],
 "Appartements meublés":["Studio meublé","Appartement une chambre salon","Appartement deux chambres","Résidence meublée","Location moyenne durée"],
 "Autres services":["Jardinage","Aide ponctuelle","Autre demande"]
};
const providerCache=new Map();
const selectedProviderId=bookingParams.get("provider")||"";
const selectedProviderName=bookingParams.get("providerName")||"";
const selectedProviderDisplay=document.getElementById("selectedProviderDisplay");
if(serviceField){
 const requestedService=serviceMap[bookingParams.get("service")]||bookingParams.get("serviceName")||"";
 if(requestedService){
  if(serviceField.tagName==="SELECT"){
   let option=[...serviceField.options].find(o=>o.value===requestedService||o.textContent===requestedService);
   if(!option){option=document.createElement("option");option.value=requestedService;option.textContent=requestedService;serviceField.append(option);}
   serviceField.value=option.value;
  }else serviceField.value=requestedService;
 }
}
const detailLabels={"plomberie": "Plomberie", "plombier": "Plomberie", "electricite": "Électricité", "electricien": "Électricité", "climatisation": "Climatisation", "nettoyage": "Nettoyage", "livraison": "Livraison", "courses": "Courses", "montage-meubles": "Montage de meubles", "peinture": "Peinture", "assistance-informatique": "Assistance informatique", "installation-wifi": "Installation Wi-Fi", "transport": "Transport", "restaurants": "Restaurants & brunchs", "bars-lounges": "Bars, lounges & rooftops", "nightclubs": "Night-clubs & discothèques", "activites": "Activités & expériences", "evenements": "Événements & spectacles", "sorties-famille": "Sorties en couple & en famille", "studio-meuble": "Studio meublé", "appartement-une-chambre-salon": "Appartement une chambre salon", "appartement-deux-chambres": "Appartement deux chambres", "residence-meublee": "Résidence meublée", "location-moyenne-duree": "Location moyenne durée"};
const rawDetailParam=bookingParams.get("detail")||"";
const normalizedDetailParam=rawDetailParam.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
if(detailField)detailField.value=detailLabels[normalizedDetailParam]||rawDetailParam.replace(/[-_]+/g," ").replace(/\b\w/g,c=>c.toUpperCase());
if(providerSelect && selectedProviderId) providerSelect.value=selectedProviderId;
function fillDetailOptions(category, wanted=""){
 if(!detailField)return;
 detailField.innerHTML='<option value="">Choisir une prestation</option>';
 (detailOptions[category]||[]).forEach(label=>{const o=document.createElement("option");o.value=label;o.textContent=label;if(label===wanted)o.selected=true;detailField.append(o);});
 if(wanted && !(detailOptions[category]||[]).includes(wanted)){const o=document.createElement("option");o.value=wanted;o.textContent=wanted;o.selected=true;detailField.append(o);}
}
async function loadSelectedPlace(category){
 if(!selectedProviderId || !selectedProviderDisplay){if(selectedProviderDisplay)selectedProviderDisplay.textContent=selectedProviderName||"Choix non transmis — retournez sélectionner un établissement ou une activité.";return;}
 selectedProviderDisplay.textContent=selectedProviderName||"Chargement du lieu sélectionné…";
 try{
  const params=new URLSearchParams({category,city:"",detail:bookingParams.get("detail")||""});
  const r=await fetch(CONFIG.apiBase+"/api/providers?"+params.toString());
  if(!r.ok)throw new Error("API");
  const d=await r.json(); const found=(d.providers||[]).find(x=>String(x.id)===String(selectedProviderId));
  if(found){providerSelect.value=selectedProviderId;providerSelect.dataset.name=found.business_name||found.title||selectedProviderName;providerSelect.dataset.city=found.city||"";providerSelect.dataset.district=found.district||"";providerSelect.dataset.priceNight=found.price_night_amount??"";providerSelect.dataset.price24h=found.price_24h_amount??"";providerSelect.dataset.priceCurrency=found.price_currency||"XOF";selectedProviderDisplay.textContent=[found.business_name||found.title||selectedProviderName||"Lieu sélectionné",[found.district,found.city].filter(Boolean).join(", ")].filter(Boolean).join(" — ");}
  else {selectedProviderDisplay.textContent=selectedProviderName||"Lieu sélectionné — disponibilité à confirmer";}
  updateApartmentPrice();
 }catch(e){selectedProviderDisplay.textContent=selectedProviderName||"Lieu sélectionné — disponibilité à confirmer";}
}
function updateApartmentPrice(){
 const output=document.getElementById("apartmentPriceEstimate");if(!output)return;
 const mode=document.getElementById("bookingMode")?.value||"night";
 const amount=Number(mode==="24h"?providerSelect?.dataset.price24h:providerSelect?.dataset.priceNight);
 const checkIn=document.getElementById("checkIn")?.value,checkOut=document.getElementById("checkOut")?.value;
 if(!Number.isFinite(amount)||amount<=0){output.textContent="Tarif : à confirmer auprès du propriétaire du logement.";return;}
 let units=1;if(checkIn&&checkOut){const diff=(new Date(checkOut+"T00:00:00")-new Date(checkIn+"T00:00:00"))/86400000;units=mode==="24h"?Math.max(1,Math.ceil(diff)):Math.max(1,Math.round(diff));}
 const currency=providerSelect?.dataset.priceCurrency||"XOF";
 output.textContent=`Tarif ${mode==="24h"?"24 heures":"par nuitée"} : ${new Intl.NumberFormat("fr-FR").format(amount)} ${currency} × ${units} = ${new Intl.NumberFormat("fr-FR").format(amount*units)} ${currency} (estimation, sous réserve de confirmation).`;
}
function updateBookingCategory(){
 const c=serviceField?.value||"";const rawDetail=bookingParams.get("detail")||detailField?.value||"";
 const n=String(rawDetail).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 const isRestaurant=c==="Loisirs & sorties" && /(restaurant|resto|brunch)/.test(n);
 const isNightclub=c==="Loisirs & sorties" && /(nightclub|night club|discotheque|boite de nuit|club)/.test(n);
 const isLeisure=c==="Loisirs & sorties" && !isRestaurant&&!isNightclub;
 const isApartment=c==="Appartements meublés";
 const special=isRestaurant||isNightclub||isLeisure||isApartment;
 if(restaurantFields)restaurantFields.hidden=!isRestaurant&&!isNightclub;
 if(leisureFields)leisureFields.hidden=!isLeisure;
 if(apartmentFields)apartmentFields.hidden=!isApartment;
 if(detailWrap)detailWrap.classList.add("booking-hidden-field");
 const standard=document.getElementById("standardRequestFields");if(standard)standard.hidden=special;
 const standardDetails=document.getElementById("bookingDetails");if(standardDetails)standardDetails.required=!special;
 // La commune et le quartier sont obligatoires pour toutes les demandes :
 // l’API les utilise pour l’attribution géographique, y compris les réservations spéciales.
 const city=document.getElementById("requestCity");
 const area=document.getElementById("requestArea");
 const locationFields=document.querySelector(".xwelio-request-location");
 // Lorsque le client a déjà choisi un prestataire ou un établissement, la
 // localisation est celle de cet établissement : aucune commune/quartier à saisir.
 const chosenProvider=Boolean((document.getElementById("providerId")?.value||document.getElementById("providerName")?.value||"").trim());
 if(locationFields)locationFields.hidden=chosenProvider;
 if(city){city.disabled=chosenProvider;city.required=!chosenProvider;}
 if(area){area.disabled=chosenProvider;area.required=!chosenProvider;}
 const providerWrap=document.getElementById("providerChoiceWrap");if(providerWrap)providerWrap.remove();
 if(providerSelect)providerSelect.required=false;
 const setRequired=(root,ids)=>{if(!root)return;root.querySelectorAll("input,select,textarea").forEach(el=>el.required=ids.includes(el.id));};
 setRequired(restaurantFields,["restaurantDate","restaurantTime","restaurantGuests"]);
 setRequired(leisureFields,["eventDate","eventTime","guestCount"]);
 setRequired(apartmentFields,["bookingMode","checkIn","checkOut","apartmentGuests"]);
 if(providerLabel)providerLabel.textContent=isApartment?"Appartement sélectionné":isRestaurant?"Restaurant sélectionné":isNightclub?"Boîte de nuit sélectionnée":isLeisure?"Activité sélectionnée":"Prestataire sélectionné";
 const summary=document.getElementById("selectedServiceSummary");if(summary)summary.textContent=c?(c+(rawDetail?" — "+rawDetail:"")):"Sélectionnez d’abord un service.";

}
const serviceDetailFields=document.getElementById("serviceDetailFields");
function updateServiceDetailFields(){if(!serviceDetailFields)return;const category=serviceField?.value||"";serviceDetailFields.hidden=false;serviceDetailFields.querySelectorAll("[data-for]").forEach(el=>{const show=(el.dataset.for||"").split("|").includes(category);el.classList.toggle("is-visible",show);el.querySelectorAll("input,select,textarea").forEach(control=>{control.disabled=!show;});});if(!serviceDetailFields.querySelector(".is-visible"))serviceDetailFields.hidden=true;}
if(serviceField){serviceField.addEventListener("change",()=>{providerCache.clear();updateBookingCategory();});if(serviceField.value)updateBookingCategory();else{serviceField.closest("label")?.classList.remove("booking-hidden-field");detailWrap?.classList.remove("booking-hidden-field");}}
if(detailField)detailField.addEventListener("change",()=>{providerCache.clear();if(serviceField?.value)updateBookingCategory();});

const todayLocal=()=>{const d=new Date();const y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,"0"),day=String(d.getDate()).padStart(2,"0");return `${y}-${m}-${day}`;};
["restaurantDate","eventDate","checkIn"].forEach(id=>{const el=document.getElementById(id);if(el)el.min=todayLocal();});
const checkInField=document.getElementById("checkIn"),checkOutField=document.getElementById("checkOut");if(checkInField&&checkOutField){checkInField.addEventListener("change",()=>{checkOutField.min=checkInField.value?new Date(new Date(checkInField.value+"T00:00:00").getTime()+86400000).toISOString().slice(0,10):todayLocal();updateApartmentPrice();});checkOutField.addEventListener("change",updateApartmentPrice);}
document.getElementById("bookingMode")?.addEventListener("change",updateApartmentPrice);

const partnerCategories=document.getElementById("partnerCategories");
if(partnerCategories){
 const box=document.getElementById("categoryOptions");
 const render=()=>{if(box)box.hidden=!partnerCategories.value;box?.querySelectorAll("input,textarea,select").forEach(el=>el.required=Boolean(partnerCategories.value));};
 partnerCategories.addEventListener("change",render);render();
}
const partnerForm=document.getElementById("partnerFormElement");
if(partnerForm){
 partnerForm.addEventListener("submit",async e=>{
  e.preventDefault();
  if(!partnerForm.reportValidity())return;
  const result=document.getElementById("partnerApplicationResult");
  const submit=partnerForm.querySelector('button[type="submit"]');
  const originalText=submit?submit.textContent:"Envoyer ma candidature";
  const category=String(partnerCategories?.value||"").trim();
  if(!category){partnerCategories?.focus();if(result)result.textContent="Sélectionnez une catégorie de services.";return;}
  const services=String(partnerForm.elements.services_offered?.value||"").trim();
  const operation=String(partnerForm.elements.operating_details?.value||"").trim();
  const rates=String(partnerForm.elements.rates?.value||"").trim();
  const presentation=String(partnerForm.elements.description?.value||"").trim();
  const description=[`Catégorie : ${category}`,`Prestations proposées :\n${services}`,`Fonctionnement de l'activité :\n${operation}`,`Tarifs et prix :\n${rates}`,`Présentation de l'entreprise :\n${presentation}`].join("\n\n");
  const data=new FormData(partnerForm);
  data.delete("media");
  data.delete("categories");
  data.set("category",category);
  data.set("specialty",category); // valeur technique automatique, aucun champ spécialité visible ou éditable
  data.set("description",description.slice(0,4000));
  data.set("categories_json",JSON.stringify([category]));
  data.set("category_details_json",JSON.stringify({[category]:{options:services,operating_details:operation,rates}}));
  const files=Array.from(partnerForm.querySelector("input[name=media]")?.files||[]);
  if(files.length>10){if(result)result.textContent="Vous pouvez joindre 10 fichiers au maximum.";return;}
  for(const file of files){
   if(file.size>8*1024*1024){if(result)result.textContent="Chaque fichier doit faire 8 Mo maximum.";return;}
   data.append("files",file,file.name);
  }
  if(result){result.textContent="Envoi de votre candidature en cours…";result.style.color="";}
  if(submit){submit.disabled=true;submit.textContent="ENVOI EN COURS…";}
  try{
   const response=await fetch(CONFIG.apiBase+"/api/partners/apply",{method:"POST",headers:{"Accept":"application/json"},body:data});
   const raw=await response.text();let payload={};
   try{payload=raw?JSON.parse(raw):{};}catch{throw new Error("Réponse serveur illisible (HTTP "+response.status+").");}
   if(!response.ok||payload.success===false)throw new Error(payload.error||payload.message||("Erreur serveur HTTP "+response.status));
   const confirmationUrl=new URL("/candidature-confirmee.html",window.location.origin);
   confirmationUrl.searchParams.set("email",payload.email_sent===false?"pending":"sent");
   window.location.assign(confirmationUrl.href);
  }catch(err){
   console.error("Erreur candidature XWELIO SERVICES :",err);
   if(result){result.textContent="Échec de l'envoi : "+(err?.message||"erreur de connexion")+". Contact : contact@xwelio.bj.";result.style.color="red";}
  }finally{if(submit){submit.disabled=false;submit.textContent=originalText;}}
 });
}
const renderProviderCard=(p)=>{
 const card=document.createElement("article");card.className="directory-card directory-provider-card";
 const businessName=p.business_name||p.full_name||p.title||"Établissement";
 const photo=document.createElement("img");photo.className="directory-provider-photo";
 const photoUrl=p.photo_url||p.image_url||p.logo_url||"";
 const fallbackPhoto=window.xwelioDirectoryImage?window.xwelioDirectoryImage(p):"assets/slides/cotonou-centre-ville.jpg";
 const category=String(p.category||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
 const slug=({"depannage":"depannage","nettoyage":"nettoyage","livraison":"livraison","courses":"courses","petits travaux":"petits-travaux","assistance technique":"assistance-technique","transport":"transport","loisirs & sorties":"loisirs","appartements meubles":"appartements-meubles","appartement meuble":"appartements-meubles","hotels":"hotels","hotel":"hotels","restaurants":"loisirs","restauration et sorties":"loisirs","beaute & bien etre":"beaute-bien-etre","autres services":"autres-services"})[category]||"autres-services";
 photo.src=photoUrl||fallbackPhoto;photo.alt=photoUrl?"Photo de "+businessName:"Illustration locale pour la catégorie "+(p.category||"services");photo.loading="lazy";photo.decoding="async";
 photo.onerror=()=>{if(photoUrl){photo.onerror=null;photo.src=fallbackPhoto;photo.alt="Illustration locale pour la catégorie "+(p.category||"services");return;}photo.onerror=null;photo.src="assets/no-establishment-photo.svg";photo.alt="";};
 const name=document.createElement("h3");name.textContent=businessName;
 const trade=document.createElement("p");trade.className="directory-trade";trade.textContent=(window.xwelioDirectoryUniqueLabels?window.xwelioDirectoryUniqueLabels([p.specialty||p.category]):[p.specialty||p.category].filter(Boolean)).join(" · ");
 const description=document.createElement("p");description.className="directory-description";description.textContent=window.xwelioDirectoryDescription?window.xwelioDirectoryDescription(p):String(p.description||"");
 const address=document.createElement("p");address.className="directory-zone";const addressText=(window.xwelioDirectoryUniqueText?window.xwelioDirectoryUniqueText([p.address,p.business_address,p.district,p.city]):[p.address,p.business_address,p.district,p.city].filter(Boolean)).join(", ");address.textContent=addressText;
 const reserve=document.createElement("a");reserve.className="button button-orange directory-booking-button";
 reserve.href="reservation.html?service="+encodeURIComponent(slug)+"&detail="+encodeURIComponent(p.specialty||p.category||"")+"&provider="+encodeURIComponent(p.id||p.provider_id||"")+"&providerKind="+encodeURIComponent(["partner","directory","accommodation"].includes(p.record_type)?p.record_type:"public_reference")+"&providerName="+encodeURIComponent(businessName)+"&providerAddress="+encodeURIComponent(addressText)+"&providerCity="+encodeURIComponent(p.city||"")+"&providerDistrict="+encodeURIComponent(p.district||"");
 reserve.textContent=["hotels","hotel","appartements meubles","appartement meuble","restaurants","restauration et sorties","loisirs & sorties"].includes(category)?"Réserver":"Faire une demande";
 card.append(photo,name);if(trade.textContent)card.append(trade);if(description.textContent)card.append(description);if(addressText)card.append(address);card.append(reserve);return card;
};
const directory=document.getElementById("partnerDirectory");
if(directory){
 fetch(CONFIG.apiBase+"/api/providers").then(r=>{if(!r.ok)throw new Error("not available");return r.json();}).then(data=>{
  const list=Array.isArray(data.providers)?data.providers:[];
  directory.innerHTML="";
  if(list.length)list.forEach(p=>directory.append(renderProviderCard(p)));
  else directory.innerHTML='<p class="directory-empty">Aucun prestataire trouvé pour le moment.</p>';
 }).catch(()=>{directory.innerHTML='<p class="directory-empty">Le répertoire est temporairement indisponible. Réessayez plus tard.</p>';});
}
const categoryProviderDirectory=document.getElementById("categoryProviderDirectory");
if(categoryProviderDirectory && !document.getElementById("detailTitle")){
 const categorySection=categoryProviderDirectory.closest("[data-provider-category]");
 const category=categorySection?.dataset.providerCategory||"";
 const serviceChoices=[...document.querySelectorAll(".service-choice-card")];
 const detailChoices=serviceChoices.map(link=>{
  try{return new URL(link.href,location.href).searchParams.get("detail");}catch(_){return null;}
 }).filter(Boolean);
 let activeDetail="";
 let activeLocation="";
 let allProviders=[];
 const normalizeDirectoryText=value=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const filterBar=document.createElement("div");
 filterBar.className="network-filters";
 filterBar.innerHTML='<div class="network-filter-heading"><strong>Affiner votre recherche</strong><span class="network-result-count" aria-live="polite"></span></div><label class="network-location-label">Commune ou quartier<input class="network-location-input" type="search" placeholder="Ex. Cotonou, Abomey-Calavi, Fidjrossè…" autocomplete="off"></label><div class="network-type-filters" aria-label="Filtrer par spécialité"><button type="button" class="network-filter-chip is-active" data-network-detail="">Tous les professionnels</button></div>';
 categoryProviderDirectory.parentElement.insertBefore(filterBar,categoryProviderDirectory);
 const typeFilters=filterBar.querySelector(".network-type-filters");
 detailChoices.forEach(detail=>{
  const button=document.createElement("button");button.type="button";button.className="network-filter-chip";button.dataset.networkDetail=detail;button.textContent=detail;
  typeFilters.append(button);
 });
 const locationInput=filterBar.querySelector(".network-location-input");
 const resultCount=filterBar.querySelector(".network-result-count");
 const showMessage=message=>{categoryProviderDirectory.innerHTML="";const p=document.createElement("p");p.className="directory-empty";p.textContent=message;categoryProviderDirectory.append(p);resultCount.textContent="";};
 const renderFiltered=()=>{
  const detailNeedle=normalizeDirectoryText(activeDetail);
  const locationNeedle=normalizeDirectoryText(activeLocation);
  const filtered=allProviders.filter(provider=>{
   const categoryText=normalizeDirectoryText([provider.category,provider.specialty,provider.description,provider.business_name].filter(Boolean).join(" "));
   const leisureNeedles=(leisureTerms[leisureType]||[]).map(normalizeDirectoryText);
   const leisureMatch=category!=="Loisirs & sorties" || !leisureType || leisureNeedles.some(term=>categoryText.includes(term));
   const detailText=normalizeDirectoryText([provider.specialty,provider.description,provider.business_name,provider.full_name].filter(Boolean).join(" "));
   const locationText=normalizeDirectoryText([provider.city,provider.district].filter(Boolean).join(" "));
   const categoryAliases={electricite:["electricite","electricien","electricienne"],plomberie:["plomberie","plombier","plombiere"],climatisation:["climatisation","climaticien","climaticienne"],nettoyage:["nettoyage","agent entretien","menage"],livraison:["livraison","livreur","coursier"]};
   const belongsToCategory=categoryTerms.some(term=>{
    if(!term)return false;
    const words=term.split(" ");
    if(categoryText.includes(term)||words.every(word=>categoryText.includes(word)))return true;
    return Object.entries(categoryAliases).some(([key,aliases])=>term===key && aliases.some(alias=>categoryText.includes(alias)));
   });
   const detailAliases={electricite:["electricite","electricien","electricienne"],plomberie:["plomberie","plombier","plombiere"],climatisation:["climatisation","climaticien","climaticienne"],"livraison de repas":["livraison de repas","livreur repas","livraison repas"],"livraison de colis":["livraison de colis","livreur colis","livraison colis"]};
   // Le filtre de spécialité reste souple : les fiches dont le métier est
   // décrit avec un synonyme ne doivent pas disparaître de la liste.
   const detailWords=detailNeedle.split(" ").filter(word=>word.length>2);
   const detailMatches=!detailNeedle || detailText.includes(detailNeedle) || detailWords.some(word=>detailText.includes(word)) || (detailAliases[detailNeedle]||[]).some(alias=>detailText.includes(alias));
   return belongsToCategory && leisureMatch && detailMatches && (!locationNeedle||locationText.includes(locationNeedle));
  });
  categoryProviderDirectory.innerHTML="";
  if(filtered.length){filtered.forEach(provider=>categoryProviderDirectory.append(renderProviderCard(provider)));}
  else showMessage("Aucun prestataire trouvé pour le moment.");
  resultCount.textContent=filtered.length+" professionnel(s) référencé(s)";
 };
 typeFilters.addEventListener("click",event=>{
  const button=event.target.closest("button[data-network-detail]");if(!button)return;
  activeDetail=button.dataset.networkDetail||"";
  typeFilters.querySelectorAll(".network-filter-chip").forEach(item=>item.classList.toggle("is-active",item===button));
  renderFiltered();
 });
 locationInput.addEventListener("input",()=>{activeLocation=locationInput.value;renderFiltered();});
 // Les cartes de spécialités filtrent le réseau sur cette page au lieu de contourner la liste.
 serviceChoices.forEach(link=>{
  const detail=(()=>{try{return new URL(link.href,location.href).searchParams.get("detail")||"";}catch(_){return "";}})();
  if(!detail)return;
  link.href="#categoryProviderDirectory";
  link.addEventListener("click",event=>{
   event.preventDefault();
   const button=[...typeFilters.querySelectorAll("button")].find(item=>item.dataset.networkDetail===detail);
   if(button)button.click();
   categoryProviderDirectory.scrollIntoView({behavior:"smooth",block:"start"});
  });
 });
 showMessage("Chargement…");
 // Charger les profils approuvés puis faire le regroupement côté site :
 // plusieurs métiers (plomberie, électricité, climatisation) appartiennent
 // à la catégorie Réseau « Dépannage ».
 const categoryGroups={
  "Dépannage":["Dépannage","Plomberie","Plombier","Électricité","Électricien","Climatisation","Climaticien","Réparation de fuite d’eau","Panne électrique","Entretien de climatiseur","Réparation électroménager","Serrurerie"],
  "Livraison":["Livraison","Livraison de colis","Livraison de repas","Livraison de courses","Livraison de documents","Livraison urgente","Livraison express"],
  "Nettoyage":["Nettoyage","Ménage","Nettoyage de maison","Nettoyage d’appartement","Nettoyage de bureaux"],
  "Courses":["Courses","Achats","Achat au marché","Achat en pharmacie"],
  "Petits travaux":["Petits travaux","Bricolage","Peinture","Montage de meubles","Petite réparation"],
  "Assistance technique":["Assistance technique","Informatique","Wi-Fi","Télévision","Réparation téléphone"],
  "Transport":["Transport","Chauffeur","Déménagement","Transport de colis"],
  "Loisirs & sorties":["Loisirs","Restaurants","Bars","Night-clubs","Activités","Événements"],
  "Appartements meublés":["Appartements meublés","Logement","Studio","Appartement"],
  "Autres services":["Autres services","Jardinage","Aide ponctuelle"]
 };
 const categoryTerms=(categoryGroups[category]||[category]).map(normalizeDirectoryText);
 const leisureType=new URLSearchParams(location.search).get("type")||"";
 const leisureTerms={
  "bars-lounges":["bar","lounge","rooftop","maquis","terrasse","restaurant-bar","debit de boisson"],
  "restaurants":["restaurant","resto","brunch","cafe","café","hotel-restaurant"],
  "nightclubs":["night club","nightclub","discotheque","discothèque","club","lounge"],
  "activites":["loisir","activité","activite","plage","parc","cinema","cinéma","tourisme","nautique"],
  "evenements":["événement","evenement","spectacle","concert","festival","cinema","cinéma"],
  "sorties-famille":["parc","plage","cinema","cinéma","restaurant","activité","activite","loisir"]
 };
 fetch(CONFIG.apiBase+"/api/providers").then(async response=>{
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||"Réseau temporairement indisponible");
  return data;
 }).then(data=>{
  allProviders=Array.isArray(data.providers)?data.providers:[];
  renderFiltered();
 }).catch(error=>showMessage("Le réseau est momentanément indisponible. Veuillez réessayer."));
}

// Récapitulatif professionnel : détails regroupés et libellés explicites.
const recap=document.getElementById("bookingSummary");
if(recap){let data={};try{data=JSON.parse(sessionStorage.getItem("xwelioBookingDraft")||"{}");}catch(e){}
 if(!data.name){recap.classList.add("recap-empty");recap.innerHTML="<strong>Aucune demande à récapituler</strong><p>Choisissez un service et complétez le formulaire avant de continuer.</p><a href='services.html'>Revenir aux services</a>";}
 else{
  const dateValue=data.requestedDate||data.restaurantDate||data.eventDate||data.checkIn||"";
  const timeValue=data.requestedTime||data.restaurantTime||data.eventTime||"";
  const serviceTitle=[data.service,data.serviceDetail].filter(Boolean).join(" · ");
  const chosenName=data.providerName||"";
  const assignedName=data.assignedListing||data.assignedProvider||"";
  const providerLabel=chosenName?"Prestataire choisi":(assignedName?"Professionnel proposé":"Attribution");
  const providerValue=chosenName||assignedName||"XWELIO SERVICES recherchera un professionnel adapté";
  const location=[data.area,data.city].filter(Boolean).join(", ");
  const details=[data.details,data.restaurantDescription,data.leisureDescription,data.apartmentDescription].filter(v=>v&&String(v).trim()).join("\n");
  const facts=[
   ["Référence",data.reference||"Attribuée après validation"],
   ["Service",serviceTitle||"À confirmer"],
   [providerLabel,providerValue],
   ["Lieu",location||data.providerAddress||"À préciser"],
   ["Date souhaitée",dateValue],
   ["Heure souhaitée",timeValue],
   ["Nombre de personnes",data.restaurantGuests||data.guestCount||data.apartmentGuests||""],
   ["Montant proposé",data.amount_xof?new Intl.NumberFormat("fr-FR").format(data.amount_xof)+" FCFA":""],
   ["Mode de réservation",data.bookingMode==="direct"?"Réservation directe":data.bookingMode==="xwelio"?"Avec XWELIO SERVICES":""],
   ["Arrivée / départ",[data.checkIn,data.checkOut].filter(Boolean).join(" → ")],
   ["Précisions",details]
  ];
  const contact=[["Nom complet",data.name],["Téléphone",data.phone],["E-mail",data.email]];
  const section=(title,items)=>{
   const wrap=document.createElement("section");wrap.className="recap-summary-section";
   const heading=document.createElement("h2");heading.textContent=title;wrap.append(heading);
   const grid=document.createElement("div");grid.className="recap-summary-grid";
   items.filter(([,value])=>value!==undefined&&value!==null&&String(value).trim()!=="").forEach(([label,value])=>{
    const item=document.createElement("div");item.className="recap-summary-item";
    const caption=document.createElement("small");caption.textContent=label;
    const text=document.createElement("strong");text.textContent=String(value);
    item.append(caption,text);grid.append(item);
   });
   wrap.append(grid);return wrap;
  };
  recap.replaceChildren(section("Votre demande",facts),section("Vos coordonnées",contact));
 }
}

// Page de paiement : affiche la demande enregistrée sans simuler de transaction.
const paymentSummary=document.getElementById("paymentSummary");
if(paymentSummary){let data={};try{data=JSON.parse(sessionStorage.getItem("xwelioBookingDraft")||"{}");}catch(e){}
 if(!data.name||!data.reference){paymentSummary.textContent="Aucune réservation enregistrée. Veuillez d’abord compléter le formulaire de réservation.";const actions=document.getElementById("paymentActions");if(actions)actions.innerHTML='<a class="button button-orange" href="services.html">Choisir un service</a>';}
 else{const lines=[["Référence",data.reference],...(data.clientPriceXof?[["Tarif prestataire",new Intl.NumberFormat("fr-FR").format(data.publicPriceBaseXof)+" FCFA"],["Commission XWELIO SERVICES (15 %)",new Intl.NumberFormat("fr-FR").format(data.xwelioCommissionXof)+" FCFA"],["Total à payer",new Intl.NumberFormat("fr-FR").format(data.clientPriceXof)+" FCFA"]]:[]),["Service",data.service],["Prestation",data.serviceDetail],["Client",data.name],["Adresse du lieu",data.providerAddress],["Prestataire / logement",data.assignedListing||data.assignedProvider||"À confirmer"]];lines.forEach(([label,value])=>{if(!value)return;const row=document.createElement("p");const strong=document.createElement("strong");strong.textContent=label+" : ";row.append(strong,document.createTextNode(value));paymentSummary.append(row);});}
}


// Images locales affichées immédiatement, puis remplacement par la photo réelle si le serveur répond.
document.querySelectorAll("img.local-first-image[data-photo]").forEach(img=>{
 const photoUrl=img.dataset.photo;
 const photoLoader=new Image();
 photoLoader.onload=()=>{img.src=photoLoader.src;img.classList.add("photo-loaded");};
 photoLoader.onerror=()=>{img.classList.add("photo-fallback");};
 photoLoader.src=photoUrl;
});


// XWELIO SERVICES — diaporama d'accueil.
// Chaque photo reste affichée 5 secondes. La suivante est entièrement
// téléchargée et décodée avant d'apparaître en fondu PAR-DESSUS l'actuelle :
// aucun écran vide ni saut. Une photo qui ne charge pas est simplement ignorée.
(()=>{
 const SLIDE_MS=5000, FADE_MS=1200, KEY='xwelio_slide_state_v2';
 const box=document.querySelector('.heritage-slideshow');
 if(!box)return;
 const slides=[...box.querySelectorAll('.heritage-slide')];
 if(slides.length<2)return;
 const readState=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'null');}catch{return null;}};
 const saveState=st=>{try{localStorage.setItem(KEY,JSON.stringify(st));}catch{}};
 const srcOf=img=>img.getAttribute('src')||img.dataset.src||'';
 const preload=src=>new Promise((resolve,reject)=>{
  const im=new Image();im.decoding='async';
  im.onload=()=>{(im.decode?im.decode():Promise.resolve()).catch(()=>{}).then(()=>resolve());};
  im.onerror=reject;im.src=src;
 });
 let busy=false;
 const show=async()=>{
  if(busy)return;busy=true;
  const st=readState()||{order:slides.map((_,i)=>i),pos:0};
  const current=slides.find(s=>s.classList.contains('is-active'));
  for(let tries=0;tries<slides.length;tries++){
   st.pos=(st.pos+1)%slides.length;
   const next=slides[st.order[st.pos]];
   if(!next||next===current||next.dataset.failed==='1')continue;
   const img=next.querySelector('img');const src=srcOf(img);if(!src)continue;
   try{
    await preload(src);
    if(!img.getAttribute('src')){img.src=src;img.removeAttribute('data-src');}
    if(img.decode)await img.decode().catch(()=>{});
    if(current){current.classList.add('is-leaving');current.classList.remove('is-active');}
    next.classList.add('is-active');
    setTimeout(()=>current&&current.classList.remove('is-leaving'),FADE_MS+100);
    st.at=Date.now();saveState(st);busy=false;return;
   }catch{next.dataset.failed='1';}
  }
  busy=false; // aucune autre photo disponible : l'image actuelle reste affichée
 };
 // Si la photo affichée n'arrive pas à charger, passer immédiatement à une autre.
 const activeImg=slides.find(s=>s.classList.contains('is-active'))?.querySelector('img');
 if(activeImg){activeImg.addEventListener('error',()=>{activeImg.closest('.heritage-slide').dataset.failed='1';show();},{once:true});if(activeImg.complete&&activeImg.naturalWidth===0&&activeImg.getAttribute('src'))show();}
 let timer=setTimeout(function tick(){show().finally(()=>{timer=setTimeout(tick,SLIDE_MS);});},SLIDE_MS);
 window.addEventListener('pagehide',()=>clearTimeout(timer),{once:true});
})();

// Fond patrimonial fixe : seul le diaporama principal de l’accueil défile.


/* V107 — navigation uniquement après validation du bouton « Voir les prestataires ». */
(()=>{
 const form=document.getElementById('homeServiceSearch');
 const select=document.getElementById('homeSearchService');
 if(!form||!select)return;
 const routeMap={
  restaurants:['loisirs','restaurants'],maquis:['loisirs','maquis'],traiteur:['loisirs','traiteur'],
  'bars-lounges':['loisirs','bars-lounges'],nightclubs:['loisirs','nightclubs'],hotels:['hotels','hotels'],
  courses:['courses','courses'],commerce:['commerce','commerce'],'beaute-bien-etre':['beaute-bien-etre','beaute-bien-etre'],
  'salon-coiffure':['beaute-bien-etre','coiffure'],'barber-shop':['beaute-bien-etre','barber-shop'],
  'institut-beaute':['beaute-bien-etre','institut-beaute'],'spa-massage':['beaute-bien-etre','spa-massage'],
  onglerie:['beaute-bien-etre','onglerie'],'appartements-meubles':['appartements-meubles','appartement-meuble'],
  nettoyage:['nettoyage','nettoyage'],'petits-travaux':['petits-travaux','petits-travaux'],
  depannage:['depannage','depannage'],'assistance-technique':['assistance-technique','assistance-technique'],
  jardinage:['autres-services','jardinage'],livraison:['livraison','livraison'],transport:['transport','transport'],
  loisirs:['loisirs','activites'],'photographie-video':['autres-services','photographie-video'],
  evenementiel:['autres-services','evenementiel'],'autres-services':['autres-services','autres-services']
 };
 form.addEventListener('submit',event=>{
  event.preventDefault();
  const value=select.value;
  if(!value){select.focus();return;}
  const route=routeMap[value]||[value,value];
  const query=new URLSearchParams({service:route[0],detail:route[1]});
  window.location.assign('recherche.html?'+query.toString());
 });
})();
