const API_BASE="https://xwelio-api.xwelio-services.workers.dev";
const $=id=>document.getElementById(id), state={providers:[]};
const norm=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const aliases={"Dépannage":["depannage","plomberie","plombier","electricite","electricien","climatisation","climatiseur","reparation","serrurerie","electromenager"],"Nettoyage":["nettoyage","menage","entretien","cleaning"],"Livraison":["livraison","livreur","coursier","colis","delivery"],"Courses":["courses","achat","marche","supermarche","pharmacie"],"Petits travaux":["petits travaux","bricolage","peinture","menuiserie","maconnerie","soudure"],"Assistance technique":["assistance technique","informatique","ordinateur","telephone","maintenance","wifi"],"Transport":["transport","chauffeur","taxi","demenagement"],"Loisirs & sorties":["loisirs","restaurant","bar","evenement","tourisme","nightclub","discotheque"],"Beauté & bien-être":["beaute","esthetique","massage","coiffure","spa","bien etre"],"Appartements meublés":["logement","appartement","studio","hebergement","meuble"],"Autres services":["jardinage","aide ponctuelle","autres services"]};
function belongs(p,c){if(!c)return true;return parentCategory(p.category)===c;}
function parentCategory(value){const s=norm(value);if(/depannage|plomb|electric|clim|serrur|repar/.test(s))return "Dépannage";if(/nettoy|menage|entretien/.test(s))return "Nettoyage";if(/livraison|livreur|coursier/.test(s))return "Livraison";if(/course|achat|marche|pharmacie/.test(s))return "Courses";if(/petit travail|bricol|peint|menuis|maconn|soud/.test(s))return "Petits travaux";if(/assistance|informat|ordinateur|telephone|wifi|maintenance/.test(s))return "Assistance technique";if(/transport|chauffeur|taxi|demenag/.test(s))return "Transport";if(/loisir|restaurant|bar|lounge|rooftop|maquis|evenement|tourisme|nightclub|discotheque|activit|experience|sortie/.test(s))return "Loisirs & sorties";if(/beaute|esthetique|massage|coiffure|spa|bien etre/.test(s))return "Beauté & bien-être";if(/appartement|logement|studio|hebergement|meuble/.test(s))return "Appartements meublés";return "Autres services";}
function status(id,msg,type=""){const e=$(id);e.textContent=msg;e.className="status "+type;}
function card(p){const a=document.createElement("article");a.className="provider";const h=document.createElement("h3");h.textContent=p.business_name||p.full_name||"Professionnel référencé";const d=document.createElement("p");d.textContent=[p.category,p.specialty].filter(Boolean).join(" · ");const z=document.createElement("p");z.textContent="Zone : "+[p.district,p.city,p.coverage_areas].filter(Boolean).join(", ");const tag=document.createElement("span");tag.className="tag";tag.textContent=p.record_type==="directory"?"Référencé · disponibilité à confirmer":"Partenaire XWELIO";const b=document.createElement("button");b.className="btn btn-gold";b.type="button";b.textContent="Faire une demande";b.onclick=()=>{$("service").value=parentCategory(p.category||p.specialty||"");if(p.city)$("city").value=p.city;const s=$("provider");s.innerHTML='<option value="">Attribution par XWELIO</option>';const o=document.createElement("option");o.value=p.id;o.textContent=h.textContent;o.selected=true;s.append(o);$("booking").scrollIntoView({behavior:"smooth"});};a.append(h,d,z,tag,b);return a;}
function render(){const c=$("filterCategory").value,city=norm($("filterCity").value),q=norm($("filterText").value);const rows=state.providers.filter(p=>belongs(p,c)&&(!city||norm([p.city,p.district,p.coverage_areas].join(" ")).includes(city))&&(!q||norm([p.business_name,p.category,p.specialty,p.description].join(" ")).includes(q)));const box=$("directory");box.innerHTML="";if(!rows.length){const e=document.createElement("p");e.className="empty";e.textContent="Aucun professionnel ne correspond à ces critères. Vous pouvez tout de même envoyer une demande à XWELIO.";box.append(e);}else rows.forEach(p=>box.append(card(p)));}
async function loadDirectory(){try{const r=await fetch(API_BASE+"/api/providers");const d=await r.json();if(!r.ok)throw Error(d.error||"API indisponible");state.providers=d.providers||[];render();}catch(e){$("directory").innerHTML='<p class="empty">Le réseau est momentanément inaccessible. Vous pouvez néanmoins envoyer une demande via le formulaire.</p>';}}
async function loadBookingProviders(){const category=$("service").value,city=$("city").value,s=$("provider");s.innerHTML='<option value="">Attribution par XWELIO</option>';if(!category)return;try{const q=new URLSearchParams({category,city});const r=await fetch(API_BASE+"/api/providers?"+q);const d=await r.json();if(!r.ok)throw Error();(d.providers||[]).forEach(p=>{const o=document.createElement("option");o.value=p.id;o.textContent=(p.business_name||p.full_name||"Professionnel")+" — "+[p.city,p.district].filter(Boolean).join(", ")+(p.record_type==="directory"?" · disponibilité à confirmer":"");s.append(o);});$("providerHint").textContent=s.options.length>1?(s.options.length-1)+" fiche(s) trouvée(s). Disponibilité à confirmer avant intervention.":"Aucun prestataire trouvé. Vous pouvez quand même envoyer votre demande.";}catch{$("providerHint").textContent="Liste momentanément indisponible. Vous pouvez quand même envoyer votre demande.";}}
["filterCategory","filterCity","filterText"].forEach(id=>$(id).addEventListener(id==="filterCategory"?"change":"input",render));
$("service").addEventListener("change",loadBookingProviders);$("city").addEventListener("change",loadBookingProviders);
document.querySelectorAll("[data-service]").forEach(b=>b.addEventListener("click",()=>{$("service").value=b.dataset.service;loadBookingProviders();$("booking").scrollIntoView({behavior:"smooth"});}));
$("bookingForm").addEventListener("submit",async e=>{
 e.preventDefault();const f=e.currentTarget;if(!f.reportValidity())return;
 const b=f.querySelector('[type=submit]');b.disabled=true;b.textContent="Enregistrement…";status("bookingStatus","Enregistrement de votre demande…");
 const d=Object.fromEntries(new FormData(f));
 try{
  const token=localStorage.getItem("xwelioClientToken")||sessionStorage.getItem("xwelioClientToken");
  const r=await fetch(API_BASE+"/api/bookings",{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(d)});
  const x=await r.json().catch(()=>({}));if(!r.ok||x.success===false)throw Error(x.error||"La demande n'a pas pu être enregistrée.");
  const booking={...d,reference:x.reference,id:x.id,assignedProvider:x.assignedProvider||"Attribution à confirmer",paymentAccessToken:x.payment_access_token};
  sessionStorage.setItem("xwelioBooking",JSON.stringify(booking));sessionStorage.setItem("xwelioBookingDraft",JSON.stringify(booking));
  sessionStorage.setItem("xwelioPayment:"+x.id,x.payment_access_token);
  const rows=$("summaryRows");rows.innerHTML="";
  [["Référence",booking.reference],["Nom",booking.name],["Téléphone",booking.phone],["Service",booking.service],["Prestation",booking.serviceDetail],["Commune",booking.city],["Quartier",booking.area],["Professionnel",booking.assignedProvider],["Moment souhaité",booking.when],["Détails",booking.details]].forEach(([k,v])=>{if(!v)return;const dt=document.createElement("dt"),dd=document.createElement("dd");dt.textContent=k;dd.textContent=v;rows.append(dt,dd);});
  $("bookingSummary").classList.add("visible");$("continuePayment").disabled=false;status("bookingStatus","Demande enregistrée. Référence : "+booking.reference,"ok");$("bookingSummary").scrollIntoView({behavior:"smooth"});
 }catch(err){status("bookingStatus",err.message,"error");}finally{b.disabled=false;b.textContent="Envoyer ma demande";}
});
$("continuePayment").addEventListener("click",()=>{const raw=sessionStorage.getItem("xwelioBooking");if(!raw){status("bookingStatus","Aucune demande enregistrée.","error");return;}const booking=JSON.parse(raw);location.href="paiement.html?request_id="+encodeURIComponent(booking.id);});
$("partnerForm").addEventListener("submit",async e=>{
 e.preventDefault();const f=e.currentTarget;if(!f.reportValidity())return;
 const b=f.querySelector('[type=submit]');b.disabled=true;b.textContent="Envoi…";status("partnerStatus","Transmission sécurisée de la candidature…");
 const fd=new FormData(f);
 fd.set("categories_json",JSON.stringify([fd.get("category")]));
 fd.set("category_details_json",JSON.stringify({[fd.get("category")]:fd.get("description")}));
 try{
  const r=await fetch(API_BASE+"/api/partners/apply",{method:"POST",body:fd});
  const x=await r.json().catch(()=>({}));if(!r.ok||x.success===false)throw Error(x.error||"Candidature non enregistrée.");
  f.reset();status("partnerStatus","Candidature enregistrée. Votre dossier sera examiné par XWELIO avant toute publication.","ok");
 }catch(err){status("partnerStatus",err.message,"error");}
 finally{b.disabled=false;b.textContent="Envoyer ma candidature";}
});
const menuButton=$("menuButton"),mobileMenu=$("mobileMenu");
if(menuButton&&mobileMenu){
 const closeMenu=()=>{mobileMenu.classList.remove("open");menuButton.setAttribute("aria-expanded","false");};
 menuButton.addEventListener("click",()=>{const open=menuButton.getAttribute("aria-expanded")!=="true";mobileMenu.classList.toggle("open",open);menuButton.setAttribute("aria-expanded",String(open));});
 mobileMenu.querySelectorAll('a[href^="#"]').forEach(link=>link.addEventListener("click",closeMenu));
 document.addEventListener("keydown",event=>{if(event.key==="Escape")closeMenu();});
 document.addEventListener("click",event=>{if(!mobileMenu.contains(event.target)&&!menuButton.contains(event.target))closeMenu();});
}
document.querySelectorAll('a[href="#reseau"]').forEach(link=>link.addEventListener("click",()=>{ $("filterCategory").value="";$("filterCity").value="";$("filterText").value=""; if(!state.providers.length)loadDirectory(); else render(); }));
loadDirectory();
// Explorateur des catégories : toutes les fiches publiques/validées sont chargées,
// puis filtrées par catégorie, sous-catégorie de loisirs et zone (commune/quartier).
(()=>{
 const root=document.getElementById("categoryBrowser");if(!root)return;
 const API="https://xwelio-api.xwelio-services.workers.dev";
 const area=document.getElementById("categoryArea"),results=document.getElementById("categoryResults");
 const count=document.getElementById("categoryResultCount"),sub=document.getElementById("leisureSubcategories");
 const leisure=[
  ["Tous",""],["Restaurants & brunchs","restaurants"],["Bars, lounges & rooftops","bars-lounges"],
  ["Night-clubs & discothèques","nightclubs"],["Activités & expériences","activites"],
  ["Événements & spectacles","evenements"],["Sorties en couple & en famille","sorties-famille"]
 ];
 const norm=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const groups={
  "Dépannage":["depannage","plomberie","plombier","electricite","electricien","climatisation","climatiseur","reparation","serrurerie","electromenager"],
  "Nettoyage":["nettoyage","menage","entretien","cleaning"],
  "Livraison":["livraison","livreur","coursier","colis","delivery"],
  "Courses":["courses","achat","marche","supermarche","pharmacie"],
  "Petits travaux":["petits travaux","bricolage","peinture","menuiserie","maconnerie","soudure"],
  "Assistance technique":["assistance technique","informatique","ordinateur","telephone","maintenance","wifi"],
  "Transport":["transport","chauffeur","taxi","demenagement"],
  "Loisirs & sorties":["loisir","restaurant","resto","brunch","bar","lounge","rooftop","maquis","nightclub","night club","discotheque","club","evenement","spectacle","concert","festival","tourisme","activite","experience","plage","parc","cinema"],
  "Beauté & bien-être":["beaute","esthetique","massage","coiffure","spa","bien etre"],
  "Appartements meublés":["logement","appartement","studio","hebergement","meuble"],
  "Autres services":["jardinage","aide ponctuelle","autres services"]
 };
 const types={
  restaurants:["restaurant","resto","restauration","brunch","cafe","hotel restaurant"],
  "bars-lounges":["bar","lounge","rooftop","maquis","terrasse","restaurant bar"],
  nightclubs:["nightclub","night club","discotheque","club","boite de nuit"],
  activites:["activite","experience","loisir","plage","parc","cinema","tourisme","nautique"],
  evenements:["evenement","spectacle","concert","festival","soiree"],
  "sorties-famille":["famille","parc","plage","cinema","activite","experience","loisir"]
 };
 let chosen="",leisureType="",records=[];
 const match=(hay,terms)=>terms.some(t=>hay.includes(norm(t)));
 const show=()=>{
  const zone=norm(area.value);
  const rows=records.filter(p=>{
   const category=norm(p.category);
   const isCategory=parentCategory(p.category)===chosen;
   const categoryTypes={restaurants:["restaurant","restaurants","restauration"],"bars-lounges":["bar","bars","bars lounges","bars et lounges","lounge","rooftop","maquis"],nightclubs:["nightclub","nightclubs","night club","discotheque","discotheques"],activites:["activite","activites","activites experiences"],evenements:["evenement","evenements","evenements spectacles"],"sorties-famille":["sorties famille","sorties en famille"]};
   const isType=!leisureType||(categoryTypes[leisureType]||[]).includes(category);
   const location=norm([p.city,p.district,p.coverage_areas].join(" "));
   const isZone=!zone||zone.split(" ").every(w=>location.includes(w));
   return isCategory&&isType&&isZone;
  });
  results.replaceChildren();
  if(!chosen){count.textContent="Choisissez une catégorie pour afficher les fiches.";return;}
  count.textContent=rows.length+" fiche(s) publiée(s) ou professionnel(s) validé(s)"+(zone?" dans la zone recherchée":" dans toutes les zones");
  if(!rows.length){const p=document.createElement("p");p.className="empty";p.textContent="Aucune fiche publiée ou aucun professionnel validé ne correspond à cette catégorie et à cette zone. Essayez une commune ou un quartier voisin.";results.append(p);return;}
  rows.forEach(p=>{
   const card=document.createElement("article");card.className="category-result-card";
   if(p.photo_url){const img=document.createElement("img");img.src=p.photo_url;img.alt=p.business_name||p.category||"Photo de l'établissement";img.loading="lazy";card.append(img);}
   const h=document.createElement("h3");h.textContent=p.business_name||p.full_name||"Établissement référencé";
   const c=document.createElement("p");c.textContent=[p.category,p.specialty].filter(Boolean).join(" · ");
   const z=document.createElement("p");z.textContent="Zone : "+[p.district,p.city,p.coverage_areas].filter(Boolean).join(", ");
   const status=document.createElement("p");status.textContent=p.record_type==="directory"?(p.availability||"Disponibilité à confirmer"):"Professionnel XWELIO validé";
   const link=document.createElement("a");link.className="btn btn-gold";link.href="reservation.html?service="+encodeURIComponent(chosen==="Loisirs & sorties"?"loisirs":norm(chosen).replace(/\s+/g,"-"))+"&city="+encodeURIComponent(p.city||"")+"&detail="+encodeURIComponent(p.specialty||p.category||"")+"&provider="+encodeURIComponent(p.id||"")+"&providerName="+encodeURIComponent(p.business_name||p.full_name||"");link.textContent="Voir / faire une demande";
   card.append(h,c,z,status,link);results.append(card);
  });
 };
 const setCategory=cat=>{
  chosen=cat;leisureType="";sub.replaceChildren();sub.hidden=cat!=="Loisirs & sorties";
  if(cat==="Loisirs & sorties")leisure.forEach(([label,value],i)=>{
   const b=document.createElement("button");b.type="button";b.textContent=label;b.setAttribute("aria-pressed",String(i===0));
   b.addEventListener("click",()=>{leisureType=value;sub.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));show();});sub.append(b);
  });
  document.querySelectorAll("[data-category]").forEach(b=>b.classList.toggle("is-selected",b.dataset.category===cat));
  show();root.scrollIntoView({behavior:"smooth",block:"start"});
 };
 document.querySelectorAll("[data-category]").forEach(b=>b.addEventListener("click",e=>{e.preventDefault();e.stopImmediatePropagation();setCategory(b.dataset.category);},true));
 area.addEventListener("input",show);
 count.textContent="Chargement des fiches du réseau…";
 fetch(API+"/api/providers").then(r=>{if(!r.ok)throw new Error("API indisponible");return r.json();}).then(d=>{records=Array.isArray(d.providers)?d.providers:[];count.textContent=records.length+" fiches publiques chargées. Choisissez une catégorie.";}).catch(()=>{count.textContent="Impossible de charger le réseau pour le moment. Réessayez dans quelques instants.";});
})();
