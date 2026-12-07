(()=>{
const API="https://xwelio-api.xwelio-services.workers.dev";
const $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
const serviceMap={"depannage":"Dépannage","nettoyage":"Nettoyage","livraison":"Livraison","courses":"Courses","petits-travaux":"Petits travaux","assistance-technique":"Assistance technique","transport":"Transport","loisirs":"Loisirs & sorties","beaute-bien-etre":"Beauté & bien-être","appartements-meubles":"Appartements meublés","autres-services":"Autres services"};
params.set("service",(params.get("service")||"").replace(/\s+/g,"-"));
const details={
"Dépannage":["Plomberie","Électricité","Climatisation","Réparation électroménager","Serrurerie"],
"Nettoyage":["Nettoyage de maison","Nettoyage d'appartement","Nettoyage de bureaux"],
"Livraison":["Livraison de colis","Livraison de repas","Livraison de courses","Livraison urgente"],
"Courses":["Courses au supermarché","Achats au marché","Achat en pharmacie"],
"Petits travaux":["Montage de meubles","Peinture","Petite réparation","Installation et fixation"],
"Assistance technique":["Assistance informatique","Installation Wi-Fi","Installation TV","Réparation téléphone"],
"Transport":["Transport avec chauffeur","Transfert aéroport","Déménagement léger"],
"Loisirs & sorties":["Restaurant","Night-club / discothèque","Bar / lounge","Activité & expérience","Événement / spectacle","Sortie en famille"],
"Appartements meublés":["Studio meublé","Appartement 1 chambre","Appartement 2 chambres","Appartement familial"],
"Beauté & bien-être":["Coiffure","Esthétique","Massage","Spa"],
"Autres services":["Jardinage","Aide ponctuelle","Autre demande"]};
const form=$("bookingForm"), service=$("service"), city=$("city"), district=$("district"), detail=$("detail"), provider=$("provider"), hint=$("providerHint"), result=$("bookingResult"), submit=$("submitBooking");
if(form && !$("amount_xof")){
 const wrap=document.createElement("label");wrap.className="field";wrap.innerHTML='<span>Montant proposé pour la prestation (FCFA) *</span><input id="amount_xof" name="amount_xof" type="number" min="1" max="1000000000" step="1" inputmode="numeric" placeholder="Ex. 20000" required><small>Vous indiquez le montant que vous proposez. La commission XWELIO de 15 % est calculée après confirmation de la prestation terminée.</small>';
 if(submit?.parentElement)submit.parentElement.insertBefore(wrap,submit);else form.append(wrap);
}
let requestToken=0;
function message(t,err=false){result.textContent=t;result.className="status"+(err?" error":"");}
function fillDetails(wanted=""){detail.replaceChildren(new Option("Choisir une prestation",""));(details[service.value]||[]).forEach(x=>detail.add(new Option(x,x)));if(wanted&&!([...detail.options].some(o=>o.value===wanted)))detail.add(new Option(wanted,wanted));if(wanted)detail.value=wanted;}
async function loadProviders(){
 const cat=service.value;if(!cat)return;
 const token=++requestToken;
 provider.replaceChildren(new Option(cat==="Appartements meublés"?"Chargement des logements…":"Chargement des professionnels…",""));
 hint.textContent="Recherche selon la catégorie et la commune choisies…";
 const q=new URLSearchParams({category:cat,city:city.value||"",detail:detail.value||""});
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),12000);
 try{
  const r=await fetch(API+"/api/providers?"+q,{signal:controller.signal,cache:"no-store"});
  if(!r.ok)throw new Error("Service indisponible (HTTP "+r.status+")");
  const data=await r.json();if(token!==requestToken)return;
  const list=Array.isArray(data.providers)?data.providers:[];
  provider.replaceChildren(new Option("Attribution par XWELIO (facultatif)",""));
  list.forEach(p=>{const name=p.business_name||p.title||p.full_name||"Fiche référencée";const extra=[p.district,p.city,p.specialty,p.price_amount?new Intl.NumberFormat("fr-FR").format(p.price_amount)+" "+(p.price_currency||"FCFA"):""].filter(Boolean).join(" · ");const o=new Option(name+(extra?" — "+extra:""),String(p.id));o.dataset.name=name;provider.add(o);});
  const wanted=params.get("provider");
  const wantedIsListed=Boolean(wanted && list.some(p=>String(p.id)===wanted));
  if(wantedIsListed) provider.value=wanted;
  else if(wanted){params.delete("provider");hint.textContent="La fiche sélectionnée n'est plus publiée. Elle a été retirée de la réservation ; vous pouvez tout de même envoyer votre demande à XWELIO.";}
  if(!wanted || wantedIsListed) hint.textContent=list.length?(list.length+" résultat(s) trouvé(s) pour "+(city.value||"toutes les communes")+"."):cat==="Appartements meublés"?"Aucun logement publié et disponible pour cette commune et ce type. Vous pouvez tout de même envoyer une demande à XWELIO.":"Aucun professionnel publié ou validé pour cette catégorie et cette commune. Vous pouvez tout de même envoyer une demande.";
 }catch(e){if(token!==requestToken)return;provider.replaceChildren(new Option("Liste indisponible — demande possible",""));hint.textContent=e.name==="AbortError"?"La recherche prend trop de temps. Vérifiez votre connexion et réessayez.":"Impossible de charger les fiches. Votre demande peut tout de même être envoyée."; }
 finally{clearTimeout(timer);}
}
function refresh(){const c=service.value; $("selectedService").textContent=c?c:"Choisissez d’abord une catégorie."; $("providerLabel").textContent=c==="Appartements meublés"?"Choisir un logement":"Choisir un professionnel";$("providerBox").hidden=!c; $("leisureFields").hidden=c!=="Loisirs & sorties";fillDetails(params.get("detail")||"");loadProviders();}
service.addEventListener("change",()=>{params.delete("detail");refresh();});
city.addEventListener("change",loadProviders);district.addEventListener("change",loadProviders);detail.addEventListener("change",loadProviders);
if(serviceMap[params.get("service")])service.value=serviceMap[params.get("service")];
if(params.get("city"))city.value=params.get("city");
if(params.get("detail"))fillDetails(params.get("detail"));
refresh();
form.addEventListener("submit",async e=>{
 e.preventDefault();if(!form.reportValidity())return;
 submit.disabled=true;submit.textContent="Enregistrement de votre demande…";message("Enregistrement en cours. Merci de patienter.");
 const fd=new FormData(form);const payload=Object.fromEntries(fd.entries());
 payload.service=service.value;payload.serviceDetail=detail.value;payload.amount_xof=$("amount_xof")?.value||"";
 const chosen=provider.selectedOptions[0];payload.provider=provider.value||"";payload.providerName=chosen?.dataset.name||chosen?.textContent||"";
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),18000);
 try{
  const clientToken=localStorage.getItem("xwelioClientToken")||sessionStorage.getItem("xwelioClientToken")||"";
  const headers={"Content-Type":"application/json","Accept":"application/json"};if(clientToken)headers.Authorization="Bearer "+clientToken;
  const r=await fetch(API+"/api/bookings",{method:"POST",headers,body:JSON.stringify(payload),signal:controller.signal});
  const raw=await r.text();let data={};try{data=raw?JSON.parse(raw):{};}catch(_){throw new Error("Réponse serveur illisible (HTTP "+r.status+").");}
  if(!r.ok||data.success===false)throw new Error(data.error||data.detail||data.message||"La demande n’a pas été enregistrée.");
  const booking={...payload,reference:data.reference||("XW-"+Date.now()),id:data.id||"",assignedProvider:data.assignedProvider||"Attribution à confirmer",assignedListing:data.assignedListing||"",assignmentStatus:data.assignmentStatus||"pending",paymentAccessToken:data.payment_access_token||""};
  sessionStorage.setItem("xwelioBookingDraft",JSON.stringify(booking));
  if(booking.id&&booking.paymentAccessToken)sessionStorage.setItem("xwelioPayment:"+booking.id,booking.paymentAccessToken);
  location.href="recapitulatif.html";
 }catch(err){message(err.name==="AbortError"?"Le serveur ne répond pas dans le délai prévu. Réessayez dans un instant.":err.message,true);submit.disabled=false;submit.textContent="Continuer vers le récapitulatif";}
 finally{clearTimeout(timer);}
});
})();