(()=>{
const form=document.getElementById("clientNewRequestForm");if(!form)return;
const API="https://xwelio-api.xwelio-services.workers.dev",$=id=>document.getElementById(id);
const category=$("clientRequestCategory"),specialty=$("clientRequestSpecialty"),city=$("clientRequestCity");
const box=$("clientRequestProviders"),count=$("clientRequestProviderCount"),providerId=$("clientRequestProviderId"),providerName=$("clientRequestProviderName"),message=$("clientNewRequestMessage"),submit=$("clientNewRequestSubmit");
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
function render(list){const catRows=(Array.isArray(list)?list:[]).filter(p=>norm(p.category)===norm(category.value));const wanted=norm(specialty.value);const rows=wanted?catRows.filter(p=>{const hay=norm([p.specialty,p.description,p.business_name,p.full_name].filter(Boolean).join(" "));return hay.includes(wanted)||wanted.split(" ").filter(w=>w.length>3).every(w=>hay.includes(w));}):catRows;count.textContent=rows.length+" prestataire(s) correspondant(s) à cette prestation";if(!rows.length){empty("Aucun prestataire correspondant n’est actuellement référencé dans cette catégorie. Vous pouvez tout de même envoyer votre demande : XWELIO SERVICES étudiera votre besoin.");return;}
box.innerHTML=rows.map(p=>{const name=p.business_name||p.title||p.full_name||"Prestataire";const zone=[p.district,p.city].filter(Boolean).join(" · ");const status=p.availability||p.availability_status||"Disponibilité à confirmer";const kind=p.record_type==="partner"?"Partenaire XWELIO SERVICES":"Fiche d’annuaire public";return `<label class="client-request-provider"><input type="radio" name="clientProviderChoice" value="${esc(p.id)}" data-name="${esc(name)}"><span><strong>${esc(name)}</strong><small>${esc(p.specialty||category.value)}${zone?" · "+esc(zone):""}</small><small>${esc(kind)} · ${esc(status)}</small></span></label>`}).join("");
box.querySelectorAll('input[name="clientProviderChoice"]').forEach(el=>el.addEventListener("change",()=>{providerId.value=el.value;providerName.value=el.dataset.name||"";say("Prestataire sélectionné : "+providerName.value)}));}
let seq=0;
async function load(){if(!category.value){empty("Choisissez une catégorie pour afficher les prestataires correspondants.");return;}const n=++seq;const params=new URLSearchParams({category:category.value});if(city.value.trim())params.set("city",city.value.trim());empty("Recherche des prestataires de cette catégorie…");count.textContent="Recherche en cours…";providerId.value="";providerName.value="";try{const d=await api("/api/providers?"+params);if(n===seq)render(d.providers||[])}catch(e){if(n===seq){empty("Impossible de charger les prestataires. Vous pouvez envoyer votre demande sans sélectionner de professionnel.");say(e.message,true)}}}
category.addEventListener("change",()=>{specialty.innerHTML='<option value="">Choisir une prestation</option>';(options[category.value]||[]).forEach(v=>{const o=document.createElement("option");o.value=v;o.textContent=v;specialty.append(o)});specialty.disabled=!category.value;load()});
city.addEventListener("change",load);city.addEventListener("blur",()=>{if(category.value)load()});specialty.addEventListener("change",load);
const time=$("clientRequestTime");for(let h=6;h<=23;h++)for(const m of [0,30]){if(h===23&&m===30)continue;const v=String(h).padStart(2,"0")+":"+String(m).padStart(2,"0"),o=document.createElement("option");o.value=v;o.textContent=v;time.append(o)}
$("clientRequestDate").min=new Date().toISOString().slice(0,10);
(async()=>{try{const d=await api("/api/clients/me"),c=d.client||{};form.dataset.name=c.full_name||"";form.dataset.phone=c.phone||"";form.dataset.email=c.email||""}catch{}})();
form.addEventListener("submit",async e=>{e.preventDefault();if(!token()){say("Votre session a expiré. Reconnectez-vous.",true);return}if(!form.reportValidity())return;const c=category.value,s=specialty.value,selected=box.querySelector('input[name="clientProviderChoice"]:checked');const name=form.dataset.name,phone=form.dataset.phone,email=form.dataset.email;if(!name||!phone||!email){say("Les coordonnées de votre compte sont incomplètes. Mettez à jour votre profil ou contactez l’assistance.",true);return}
const payload={name,phone,email,service:c,serviceDetail:s,provider:selected?.value||"",providerName:selected?.dataset.name||"",city:city.value.trim(),area:$("clientRequestDistrict").value.trim(),details:$("clientRequestDescription").value.trim(),requestedDate:$("clientRequestDate").value,requestedTime:time.value};
submit.disabled=true;submit.textContent="Envoi en cours…";say("Enregistrement de votre demande…");
try{const d=await api("/api/bookings",{method:"POST",body:JSON.stringify(payload)});payload.reference=d.reference||"XW-"+String(d.id||Date.now()).slice(-8);payload.bookingId=d.id||"";payload.assignedProvider=d.assignedProvider||"Attribution en attente";payload.assignedListing=d.assignedListing||"";payload.assignmentStatus=d.assignmentStatus||"pending";payload.emailSent=d.email_sent===true;payload.paymentAccessToken=d.payment_access_token||"";if(payload.paymentAccessToken)sessionStorage.setItem("xwelioPayment:"+payload.bookingId,payload.paymentAccessToken);sessionStorage.setItem("xwelioBookingDraft",JSON.stringify(payload));location.assign("recapitulatif.html")}
catch(err){say(err.message||"Impossible d’enregistrer votre demande.",true);submit.disabled=false;submit.textContent="Envoyer ma demande"}
});
})();