(()=>{
const form=document.getElementById("clientNewRequestForm");if(!form)return;
const API="https://xwelio-api.xwelio-services.workers.dev",$=id=>document.getElementById(id);
const category=$("clientRequestCategory"),specialty=$("clientRequestSpecialty"),city=$("clientRequestCity"),district=$("clientRequestDistrict");
const box=$("clientRequestProviders"),count=$("clientRequestProviderCount"),providerId=$("clientRequestProviderId"),providerName=$("clientRequestProviderName"),providerSearch=$("clientRequestProviderSearch"),message=$("clientNewRequestMessage"),submit=$("clientNewRequestSubmit"),locationFields=$("clientRequestLocation"),choices=$("clientProviderChoices"),selectedCard=$("clientSelectedProvider");
let selectedProvider=null,providerRows=[];
const isEN=(document.documentElement.lang||navigator.language||"fr").toLowerCase().startsWith("en");
  const T=(fr,en)=>isEN?en:fr;
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const norm=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const options={
"Appartements meublés":["Studio meublé","Appartement une chambre","Appartement deux chambres","Résidence meublée","Location moyenne durée"],
"Assistance technique":["Informatique","Maintenance informatique","Réparation de téléphones","Réseaux et Wi-Fi","Télévision et équipements"],
"Beauté & bien-être":["Maquillage","Coiffure","Barber shop","Soins esthétiques","Onglerie","Spa et massage"],
"Commerce":["Boutique et magasin","Achat de produits","Commerce de détail","Autre commerce"],
"Courses":["Courses et achats","Courses au marché","Achats en pharmacie","Autres courses"],
"Dépannage":["Plomberie","Électricité","Climatisation et froid","Réparation électroménager","Serrurerie"],
"Hôtels":["Réservation d'hôtel","Séjour et hébergement"],
"Livraison":["Livraison de colis","Livraison de repas","Livraison de courses","Coursier"],
"Loisirs & sorties":["Restaurants","Maquis","Bars et lounges","Night-clubs / boîtes de nuit","Traiteurs","Activités et sorties"],
"Nettoyage":["Nettoyage à domicile","Nettoyage de bureaux","Nettoyage professionnel","Désinfection et nuisibles"],
"Petits travaux":["Maçonnerie","Menuiserie bois","Menuiserie aluminium","Peinture bâtiment","Vitrerie et soudure"],
"Transport":["Taxi et chauffeur","Transport de personnes","Transport de marchandises","Déménagement"],
"Autres activités immobilières":["Agence immobilière","Gestion locative","Vente immobilière","Location immobilière"],
"Autres services":["Jardinage","Photographie et vidéo","Événementiel","Autres prestations"]};
const token=()=>localStorage.getItem("xwelio_customer_token")||sessionStorage.getItem("xwelio_customer_token")||"";
async function api(path,opts={}){const r=await fetch(API+path,{...opts,headers:{"Accept":"application/json",...(opts.body?{"Content-Type":"application/json"}:{}),...(token()?{"Authorization":"Bearer "+token()}:{}),...(opts.headers||{})}});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||"Une erreur est survenue.");return d;}
function say(t,error=false){message.textContent=t;message.style.color=error?"#a93232":"#087f83";}
function empty(t){box.innerHTML='<p class="client-request-empty">'+esc(t)+'</p>';count.textContent="En attente de votre sélection";}
function chooseProvider(p){selectedProvider=p;providerId.value=String(p.id||"");providerName.value=p.business_name||p.title||p.full_name||"Prestataire";const zone=[p.district,p.city].filter(Boolean).join(", ");const availability=p.availability||p.availability_status||"Disponibilité à confirmer";selectedCard.innerHTML=`<div class="client-selected-provider-head"><div><span class="client-selected-provider-kicker">Prestataire choisi</span><strong>${esc(providerName.value)}</strong></div><button class="client-provider-change" id="changeClientProvider" type="button">Changer de prestataire</button></div><div class="client-selected-provider-details"><span><b>Prestation</b>${esc(p.specialty||category.value||"À confirmer")}</span><span><b>Localisation</b>${esc(zone||"À confirmer")}</span><span><b>Disponibilité</b>${esc(availability)}</span></div>`;selectedCard.hidden=false;choices.hidden=true;locationFields.hidden=true;city.required=false;district.required=false;count.textContent="Prestataire sélectionné";say("Prestataire sélectionné : "+providerName.value);}
function clearProvider(){selectedProvider=null;providerId.value="";providerName.value="";selectedCard.replaceChildren();selectedCard.hidden=true;choices.hidden=false;locationFields.hidden=false;city.required=true;district.required=true;}
let availableRows=[];
function categoryMatches(p){
 const target=norm(category.value),cat=norm(p.category),text=norm([p.category,p.specialty,p.description,p.business_name,p.title].filter(Boolean).join(" "));
 if(cat===target)return true;
 if(target==="loisirs sorties")return /loisirs sorties|restaurants?|restauration|maquis|bars? et lounges|bars lounges|boites de nuit|night ?clubs?|traiteurs?|evenements?/.test(text);
 if(target==="courses")return cat==="commerce"||cat==="courses"||/courses|achat|marche|pharmacie|supermarche/.test(text);
 if(target==="appartements meubles")return /appartements? meubles?|logements? meubles?|studio meuble|residence meublee|location meublee/.test(text)&&!/hotel|hotellerie/.test(text);
 if(target==="autres activites immobilieres")return /activites immobilieres|agence immobiliere|gestion locative|vente immobiliere|location immobiliere/.test(text);
 if(target==="beaute bien etre")return /beaute|bien etre|coiffure|esthetique|institut|spa|massage|onglerie/.test(text);
 if(target==="autres services")return /autres services|jardinage|photograph|video|evenementiel/.test(text);
 return false;
}
function mergeProviders(local,remote){
 const merged=new Map();
 for(const p of [...local,...remote]){
  const name=p.business_name||p.title||p.full_name||"",key=norm(name)+"|"+norm(p.city);
  if(!name)continue;
  const previous=merged.get(key);
  merged.set(key,previous?{...previous,...p,...Object.fromEntries(["phone","email","photo_url","district","description","specialty"].filter(k=>!p[k]&&previous[k]).map(k=>[k,previous[k]]))}:p);
 }
 return [...merged.values()];
}
function render(list){
 const catRows=(Array.isArray(list)?list:[]).filter(categoryMatches),wanted=norm(specialty.value),cityQuery=norm(city.value),searchQuery=norm(providerSearch?.value);
 const specialtyRows=wanted?catRows.filter(p=>{const hay=norm([p.specialty,p.description,p.business_name,p.full_name].filter(Boolean).join(" "));return hay.includes(wanted)||wanted.split(" ").filter(w=>w.length>3).every(w=>hay.includes(w));}):catRows;
 const baseRows=wanted&&specialtyRows.length?specialtyRows:catRows;
 const rows=baseRows.filter(p=>{
  const zone=norm([p.city,p.district,p.coverage_areas].filter(Boolean).join(" "));
  const searchable=norm([p.business_name,p.title,p.full_name,p.category,p.specialty,p.city,p.district,p.description].filter(Boolean).join(" "));
  return (!cityQuery||zone.includes(cityQuery))&&(!searchQuery||searchable.includes(searchQuery));
 }).sort((a,b)=>String(a.business_name||a.title||a.full_name||"").localeCompare(String(b.business_name||b.title||b.full_name||""),"fr"));
 const visible=rows.slice(0,100);providerRows=visible;
 count.textContent=rows.length+" établissement(s) correspondant(s)"+(rows.length>100?" · 100 affichés, utilisez la recherche pour affiner":"");
 if(!rows.length){empty("Aucun établissement ne correspond à ces critères. Modifiez la recherche ou la commune.");return;}
 box.innerHTML=visible.map(p=>{const name=p.business_name||p.title||p.full_name||"Prestataire";const zone=[p.district,p.city].filter(Boolean).join(" · ");const status=p.availability||p.availability_status||"Disponibilité à confirmer";return `<label class="client-request-provider"><input type="radio" name="clientProviderChoice" value="${esc(p.id)}"><span><strong>${esc(name)}</strong><small>${esc(p.specialty||category.value)}${zone?" · "+esc(zone):""}</small><small>${esc(status)}</small></span></label>`}).join("");
 box.querySelectorAll('input[name="clientProviderChoice"]').forEach(el=>el.addEventListener("change",()=>{const chosen=providerRows.find(p=>String(p.id)===el.value);if(chosen)chooseProvider(chosen)}));
}
let seq=0;
async function load(){if(!category.value){providerRows=[];availableRows=[];empty("Choisissez une catégorie pour afficher les prestataires correspondants.");return;}const n=++seq;const params=new URLSearchParams({category:category.value});if(city.value.trim())params.set("city",city.value.trim());empty("Recherche des prestataires de cette catégorie…");count.textContent="Recherche en cours…";try{const results=await Promise.allSettled([api("/api/providers?"+params),fetch("assets/annuaire-public.json",{cache:"no-store"}).then(r=>r.ok?r.json():[]),fetch("assets/annuaire-ajouts.json",{cache:"no-store"}).then(r=>r.ok?r.json():[])]);if(n!==seq)return;const remote=results[0].status==="fulfilled"?results[0].value.providers||[]:[];const local=results.slice(1).flatMap(result=>result.status==="fulfilled"&&Array.isArray(result.value)?result.value:[]);availableRows=mergeProviders(local,remote);render(availableRows);if(results[0].status==="rejected"&&!local.length)say("Impossible de charger les prestataires. Vous pouvez tout de même envoyer votre demande.",true)}catch(e){if(n===seq){empty("Impossible de charger les prestataires. Vous pouvez tout de même envoyer votre demande.");say(e.message,true)}}}
selectedCard.addEventListener("click",e=>{if(e.target.closest("#changeClientProvider")){clearProvider();load();}});
category.addEventListener("change",()=>{clearProvider();specialty.innerHTML='<option value="">Choisir une prestation</option>';(options[category.value]||[]).forEach(v=>{const o=document.createElement("option");o.value=v;o.textContent=v;specialty.append(o)});specialty.disabled=!category.value;load()});
city.addEventListener("change",()=>{clearProvider();load()});city.addEventListener("blur",()=>{if(category.value&&!selectedProvider)load()});specialty.addEventListener("change",()=>{clearProvider();load()});
providerSearch?.addEventListener("input",()=>{if(category.value)render(availableRows)});
const time=$("clientRequestTime");for(let h=6;h<=23;h++)for(const m of [0,30]){if(h===23&&m===30)continue;const v=String(h).padStart(2,"0")+":"+String(m).padStart(2,"0"),o=document.createElement("option");o.value=v;o.textContent=v;time.append(o)}
$("clientRequestDate").min=new Date().toISOString().slice(0,10);
(async()=>{try{const d=await api("/api/clients/me"),c=d.client||{};form.dataset.name=c.full_name||"";form.dataset.phone=c.phone||"";form.dataset.email=c.email||""}catch{}})();
form.addEventListener("submit",async e=>{e.preventDefault();if(!token()){say("Votre session a expiré. Reconnectez-vous.",true);return}if(!form.reportValidity())return;const c=category.value,s=specialty.value;const name=form.dataset.name,phone=form.dataset.phone,email=form.dataset.email;if(!name||!phone||!email){say("Les coordonnées de votre compte sont incomplètes. Mettez à jour votre profil ou contactez l’assistance.",true);return}
 const payload={name,phone,email,service:c,serviceDetail:s,provider:selectedProvider?.id||providerId.value||"",providerKind:selectedProvider?.record_type||"",providerName:selectedProvider?(selectedProvider.business_name||selectedProvider.title||selectedProvider.full_name||"Prestataire"):providerName.value,providerAddress:selectedProvider?.business_address||selectedProvider?.address||"",city:selectedProvider?.city||city.value.trim(),area:selectedProvider?.district||district.value.trim(),details:$("clientRequestDescription").value.trim(),requestedDate:$("clientRequestDate").value,requestedTime:time.value};
submit.disabled=true;submit.textContent="Envoi en cours…";say("Enregistrement de votre demande…");
try{const d=await api("/api/bookings",{method:"POST",body:JSON.stringify(payload)});payload.reference=d.reference||"XW-"+String(d.id||Date.now()).slice(-8);payload.bookingId=d.id||"";payload.assignedProvider=d.assignedProvider||"Attribution en attente";payload.assignedListing=d.assignedListing||"";payload.assignmentStatus=d.assignmentStatus||"pending";payload.emailSent=d.email_sent===true;payload.paymentAccessToken=d.payment_access_token||"";if(payload.paymentAccessToken)sessionStorage.setItem("xwelioPayment:"+payload.bookingId,payload.paymentAccessToken);sessionStorage.setItem("xwelioBookingDraft",JSON.stringify(payload));location.assign("recapitulatif.html")}
catch(err){say(err.message||"Impossible d’enregistrer votre demande.",true);submit.disabled=false;submit.textContent="Envoyer ma demande"}
});
})();