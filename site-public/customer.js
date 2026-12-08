const API="https://xwelio-api.xwelio-services.workers.dev";
if(!window.fetch){console.error("XWELIO SERVICES : fetch indisponible dans ce navigateur.");}
const $=id=>document.getElementById(id);
let CUSTOMER_TOKEN="",CUSTOMER=null,CUSTOMER_REQUESTS=[];
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function api(path,options={}){
 const r=await fetch(API+path,{...options,headers:{"Content-Type":"application/json",...(CUSTOMER_TOKEN?{Authorization:"Bearer "+CUSTOMER_TOKEN}:{}),...options.headers}});
 let d={};try{d=await r.json();}catch{}
 if(!r.ok){const error=new Error(d.error||`Erreur serveur (${r.status})`);error.status=r.status;throw error;}return d;
}
function authMessage(t,error=false){const el=$("authMessage");if(!el)return;el.textContent=t;el.className="auth-message "+(error?"customer-error":"customer-ok");}
function setSessionPending(pending){document.documentElement.classList.toggle("xwelio-session-pending",!!pending);}
function showSessionLoading(message="Vérification sécurisée de votre session…",retry=false){$("sessionLoading").hidden=false;$("customerAuthPanel").hidden=true;$("customerDashboard").hidden=true;$("sessionLoadingMessage").textContent=message;$("retryCustomerSession").hidden=!retry;setSessionPending(true);}
function fullAddress(c){return [c?.address,c?.street,c?.district,c?.city,c?.postal_code].filter(Boolean).join(", ")||"Non renseignée";}
function renderCustomerProfile(){
 const parts=String(CUSTOMER?.full_name||"").trim().split(/\s+/);
 const first=CUSTOMER?.first_name||parts.shift()||"";
 const last=CUSTOMER?.last_name||parts.join(" ");
 const values={profileFirstName:first,profileLastName:last,profilePhone:CUSTOMER?.phone||"",profileAddress:CUSTOMER?.address||"",profileDistrict:CUSTOMER?.district||"",profileCity:CUSTOMER?.city||""};
 Object.entries(values).forEach(([id,value])=>{const el=$(id);if(el)el.value=value;});
 const profileEmail=$("profileEmailDisplay");if(profileEmail)profileEmail.textContent=CUSTOMER?.email||"";
 const resetEmail=$("securityResetEmail");if(resetEmail)resetEmail.value=CUSTOMER?.email||"";
 const currentEmail=$("securityCurrentEmail");if(currentEmail)currentEmail.value=CUSTOMER?.email||"";
}
function showAuth(mode){const login=mode!=="register";$("authChoiceView").hidden=true;$("loginView").hidden=!login;$("registerView").hidden=login;$("passwordResetRequestView").hidden=true;$("passwordResetConfirmView").hidden=true;$("authTabLogin").hidden=false;$("authTabRegister").hidden=false;document.querySelector(".auth-tabs").hidden=false;$("authTabLogin").setAttribute("aria-selected",String(login));$("authTabRegister").setAttribute("aria-selected",String(!login));authMessage("");}
function openCustomer(mode="login"){$("sessionLoading").hidden=true;$("rolePanel").hidden=true;$("customerAuthPanel").hidden=false;$("customerDashboard").hidden=true;$("pageTitle")?.setAttribute("hidden","");setSessionPending(false);showAuth(mode);}
const pageNames={requests:"Mes demandes",profile:"Informations personnelles",history:"Historique",security:"Sécurité du compte",support:"Assistance"};
function showCustomerPage(page="home",push=true){
 const valid=Object.prototype.hasOwnProperty.call(pageNames,page)?page:"home";
 const home=$("customerHomeView"),sub=$("customerSubpage");if(!home||!sub)return;
 home.hidden=valid!=="home";sub.hidden=valid==="home";
 document.querySelectorAll("[data-page-panel]").forEach(el=>el.hidden=el.dataset.pagePanel!==valid);
 if(valid!=="home"){$("customerPageBack").setAttribute("aria-label","Retour à la page précédente");}
 if(push){const url=new URL(location.href);url.hash=valid==="home"?"":"client/"+valid;history.pushState({clientPage:valid},"",url);}
 window.scrollTo({top:0,behavior:"auto"});
}
function currentClientPage(){const m=location.hash.match(/^#client\/(requests|profile|history|security|support)$/);return m?m[1]:"home";}
function showDashboard(){
 $("sessionLoading").hidden=true;$("customerAuthPanel").hidden=true;$("rolePanel").hidden=true;$("customerDashboard").hidden=false;
 const name=CUSTOMER?.full_name?.trim()||"votre espace personnel";$("customerGreeting").textContent="Bienvenue "+name;
 renderCustomerProfile();setSessionPending(false);showCustomerPage(currentClientPage(),false);
}
$("authTabLogin")?.addEventListener("click",()=>showAuth("login"));$("authTabRegister")?.addEventListener("click",()=>showAuth("register"));
$("customerPageBack")?.addEventListener("click",()=>{if(history.state?.clientPage){history.back();}else{showCustomerPage("home");}});
document.querySelectorAll("[data-client-page]").forEach(a=>a.addEventListener("click",e=>{e.preventDefault();showCustomerPage(a.dataset.clientPage);}));
window.addEventListener("popstate",()=>{if(CUSTOMER&&CUSTOMER_TOKEN)showCustomerPage(currentClientPage(),false);});
let authTouchStartX=0,authTouchStartY=0;
$("customerAuthPanel")?.addEventListener("touchstart",e=>{const t=e.changedTouches?.[0];if(t){authTouchStartX=t.clientX;authTouchStartY=t.clientY;}},{passive:true});
$("customerAuthPanel")?.addEventListener("touchend",e=>{const t=e.changedTouches?.[0];if(!t)return;const dx=t.clientX-authTouchStartX,dy=t.clientY-authTouchStartY;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.25)showAuth(dx<0?"register":"login");},{passive:true});
function showResetView(view){$("authChoiceView").hidden=true;$("loginView").hidden=true;$("registerView").hidden=true;$("passwordResetRequestView").hidden=view!=="request";$("passwordResetConfirmView").hidden=view!=="confirm";$("authTabLogin").hidden=true;$("authTabRegister").hidden=true;document.querySelector(".auth-tabs").hidden=true;if(view==="request"&&CUSTOMER?.email){const e=$("passwordResetRequestForm")?.elements.namedItem("email");if(e&&!e.value)e.value=CUSTOMER.email;}const back=$("backToLoginFromReset");if(back)back.textContent=CUSTOMER&&CUSTOMER_TOKEN?"Retour à mon espace":"Retour à la connexion";authMessage("");}
$("forgotPasswordLink")?.addEventListener("click",e=>{e.preventDefault();showResetView("request");});
$("backToLoginFromReset")?.addEventListener("click",()=>{if(CUSTOMER&&CUSTOMER_TOKEN)showDashboard();else showAuth("login");});
$("passwordResetRequestForm")?.addEventListener("submit",async e=>{e.preventDefault();const b=Object.fromEntries(new FormData(e.currentTarget)),btn=e.currentTarget.querySelector('button[type="submit"]');btn.disabled=true;btn.textContent="Envoi en cours…";try{const d=await api("/api/clients/password-reset/request",{method:"POST",body:JSON.stringify(b)});authMessage(d.message||"Si un compte existe, vous recevrez un lien sécurisé.");}catch(err){authMessage(err.message||"Impossible de traiter la demande. Réessayez.",true);}finally{btn.disabled=false;btn.textContent="Envoyer le lien de réinitialisation";}});
$("passwordResetConfirmForm")?.addEventListener("submit",async e=>{e.preventDefault();const b=Object.fromEntries(new FormData(e.currentTarget));if(b.password!==b.password_confirm){authMessage("Les deux mots de passe ne correspondent pas.",true);return;}const token=new URLSearchParams(location.search).get("reset");if(!token){authMessage("Le lien de réinitialisation est incomplet. Faites une nouvelle demande.",true);return;}const btn=e.currentTarget.querySelector('button[type="submit"]');btn.disabled=true;btn.textContent="Enregistrement…";try{const d=await api("/api/clients/password-reset/confirm",{method:"POST",body:JSON.stringify({token,password:b.password})});history.replaceState({},"",location.pathname+"?espace=client");e.currentTarget.reset();CUSTOMER_TOKEN="";CUSTOMER=null;localStorage.removeItem("xwelio_customer_token");sessionStorage.removeItem("xwelio_customer_token");openCustomer("login");authMessage(d.message||"Mot de passe modifié. Vous pouvez vous connecter.");}catch(err){authMessage(err.message||"Le lien n'est plus valide. Faites une nouvelle demande.",true);}finally{btn.disabled=false;btn.textContent="Enregistrer le nouveau mot de passe";}});
$("customerProfileForm")?.addEventListener("submit",async e=>{
 e.preventDefault();const form=e.currentTarget,data=Object.fromEntries(new FormData(form));
 const fullName=[data.first_name,data.last_name].map(v=>String(v||"").trim()).filter(Boolean).join(" ");
 const msg=$("profileFormMessage"),btn=form.querySelector('button[type="submit"]');
 if(!fullName){msg.textContent="Saisissez votre prénom et votre nom.";msg.className="client-form-message customer-error";return;}
 btn.disabled=true;btn.textContent="ENREGISTREMENT EN COURS…";msg.textContent="";
 try{const d=await api("/api/clients/profile",{method:"POST",body:JSON.stringify({full_name:fullName,phone:data.phone||"",address:data.address||"",district:data.district||"",city:data.city||""})});
 CUSTOMER={...CUSTOMER,...d.client};renderCustomerProfile();$("customerGreeting").textContent="Bienvenue "+(CUSTOMER.full_name||"dans votre espace");
 msg.textContent=d.message||"Vos données personnelles ont été mises à jour.";msg.className="client-form-message customer-ok";
 }catch(err){msg.textContent=err.message||"Impossible d’enregistrer vos modifications.";msg.className="client-form-message customer-error";}
 finally{btn.disabled=false;btn.textContent="CONFIRMER LA MISE À JOUR DE MES DONNÉES PERSONNELLES";}
});
$("securityEmailChangeForm")?.addEventListener("submit",e=>{
 e.preventDefault();const newEmail=$("securityNewEmail").value.trim();
 if(!newEmail||newEmail.toLowerCase()===String(CUSTOMER?.email||"").toLowerCase()){$("securityEmailMessage").textContent="Saisissez une nouvelle adresse e-mail différente de l’adresse actuelle.";$("securityEmailMessage").className="client-form-message customer-error";return;}
 const body=`Bonjour XWELIO SERVICES,\n\nJe souhaite demander le changement de l’adresse e-mail associée à mon compte.\n\nNom : ${CUSTOMER?.full_name||""}\nAdresse actuelle : ${CUSTOMER?.email||""}\nNouvelle adresse souhaitée : ${newEmail}\n\nMerci de m’indiquer la procédure de vérification et de validation.`;
 $("securityEmailMessage").textContent="Votre application de messagerie va s’ouvrir. La nouvelle adresse ne sera active qu’après vérification par XWELIO SERVICES.";
 $("securityEmailMessage").className="client-form-message customer-ok";
 location.href=`mailto:contact@xwelio.bj?subject=${encodeURIComponent("Demande de changement d’adresse e-mail")}&body=${encodeURIComponent(body)}`;
});
$("securityPasswordResetForm")?.addEventListener("submit",async e=>{e.preventDefault();const msg=$("securityResetMessage"),btn=e.currentTarget.querySelector('button[type="submit"]');btn.disabled=true;btn.textContent="Envoi en cours…";msg.textContent="";try{const d=await api("/api/clients/password-reset/request",{method:"POST",body:JSON.stringify({email:CUSTOMER?.email||$("securityResetEmail").value})});msg.textContent=d.message||"Si un compte existe, un lien sécurisé sera envoyé à l’adresse associée.";msg.className="client-form-message customer-ok";}catch(err){msg.textContent=err.message||"Impossible d’envoyer la demande. Réessayez.";msg.className="client-form-message customer-error";}finally{btn.disabled=false;btn.textContent="Recevoir un lien de réinitialisation";}});
$("clientSupportForm")?.addEventListener("submit",e=>{e.preventDefault();const b=Object.fromEntries(new FormData(e.currentTarget));const body=`Bonjour XWELIO SERVICES,\n\n${b.message}\n\nRéférence : ${b.reference||"Non renseignée"}\nClient : ${CUSTOMER?.full_name||""}\nE-mail : ${CUSTOMER?.email||""}\nTéléphone : ${CUSTOMER?.phone||""}`;const url=`mailto:contact@xwelio.bj?subject=${encodeURIComponent("Assistance client : "+b.subject)}&body=${encodeURIComponent(body)}`;$("supportFormMessage").textContent="Ouverture de votre application de messagerie…";location.href=url;});
async function enter(data){if(!data?.token||!data?.client?.id)throw new Error("Le serveur n’a pas confirmé la création de votre session. Réessayez.");CUSTOMER_TOKEN=data.token;localStorage.setItem("xwelio_customer_token",CUSTOMER_TOKEN);CUSTOMER=data.client;history.replaceState({},"",location.pathname+"?espace=client");showDashboard();try{await loadOrders();}catch(e){const msg=$("ordersMessage");if(msg)msg.textContent=e.message||"Impossible de charger vos demandes.";}}
$("loginForm")?.addEventListener("submit",async e=>{e.preventDefault();const b=Object.fromEntries(new FormData(e.currentTarget)),btn=e.currentTarget.querySelector('button[type="submit"]');if(btn){btn.disabled=true;btn.textContent="Connexion…";}try{authMessage("Connexion en cours…");await enter(await api("/api/clients/login",{method:"POST",body:JSON.stringify(b)}));}catch(err){authMessage(err.message,true);}finally{if(btn){btn.disabled=false;btn.textContent="Se connecter";}}});
$("registerForm")?.addEventListener("submit",async e=>{e.preventDefault();const b=Object.fromEntries(new FormData(e.currentTarget));if(b.password!==b.password_confirm){authMessage("Les deux mots de passe ne correspondent pas.",true);return;}delete b.password_confirm;const btn=e.currentTarget.querySelector('button[type="submit"]');if(btn){btn.disabled=true;btn.textContent="Création…";}try{authMessage("Création de votre compte…");await enter(await api("/api/clients/register",{method:"POST",body:JSON.stringify(b)}));}catch(err){authMessage(err.message,true);}finally{if(btn){btn.disabled=false;btn.textContent="Créer mon compte";}}});
const labels={pending:"En attente",awaiting_partner:"En attente du partenaire",accepted:"Acceptée",in_progress:"En cours",completed:"Terminée",cancelled:"Annulée",rejected:"Refusée"};
const closedStatuses=new Set(["completed","cancelled","rejected"]);
function beninDate(v){if(!v)return "";const m=String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);if(m)return `${m[3]}/${m[2]}/${m[1]}`;const d=new Date(v);return Number.isNaN(d.getTime())?String(v):new Intl.DateTimeFormat("fr-FR",{timeZone:"Africa/Porto-Novo",day:"2-digit",month:"2-digit",year:"numeric"}).format(d);}
function beninTime(v){if(!v)return "";const m=String(v).match(/^(\d{1,2}):(\d{2})/);if(m)return `${m[1].padStart(2,"0")}:${m[2]}`;const d=new Date(v);return Number.isNaN(d.getTime())?String(v):new Intl.DateTimeFormat("fr-FR",{timeZone:"Africa/Porto-Novo",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(d);}
function orderCard(x){const ref=esc(x.reference||x.id),cat=esc(x.category||"Demande de service"),status=esc(labels[x.status]||x.status||"En attente"),date=beninDate(x.requested_date),time=beninTime(x.requested_time);return `<article class="customer-order"><div class="customer-meta">${ref}</div><h3>${cat}${x.specialty?" — "+esc(x.specialty):""}</h3><p>${esc(x.description||"")}</p><p>${esc([x.district,x.city].filter(Boolean).join(", "))}</p>${date?`<p class="customer-request-datetime">Date souhaitée : <strong>${esc(date)}</strong>${time?` · Heure : <strong>${esc(time)}</strong>`:""}</p>`:""}<span class="customer-status">${status}</span><p><a class="customer-order-open" href="demande-client.html?id=${encodeURIComponent(x.id)}">Consulter ma demande →</a></p></article>`;}
function renderRequestPanels(items){CUSTOMER_REQUESTS=Array.isArray(items)?items:[];const active=CUSTOMER_REQUESTS.filter(x=>!closedStatuses.has(String(x.status||"").toLowerCase()));const history=CUSTOMER_REQUESTS.filter(x=>closedStatuses.has(String(x.status||"").toLowerCase()));$("customerOrders").innerHTML=active.length?active.map(orderCard).join(""):'<p>Vous n’avez pas encore de demande. Vous pouvez commencer en cliquant sur « Faire une nouvelle demande ».</p>';$("customerHistory").innerHTML=history.length?history.map(orderCard).join(""):'<p>Aucune prestation terminée ou clôturée pour le moment. Votre historique apparaîtra ici après vos premières prestations.</p>';}
async function loadOrders(){const orders=$("customerOrders"),hist=$("customerHistory");if(orders)orders.innerHTML="<p>Chargement de vos demandes…</p>";if(hist)hist.innerHTML="<p>Chargement de votre historique…</p>";try{const d=await api("/api/clients/requests");renderRequestPanels(d.requests||[]);if($("ordersMessage"))$("ordersMessage").textContent="";}catch(e){if(orders)orders.innerHTML="";if(hist)hist.innerHTML="";if($("ordersMessage")){$("ordersMessage").textContent=e.message;$("ordersMessage").className="customer-error";}throw e;}}
const logoutClient=async()=>{try{await api("/api/clients/logout",{method:"POST"});}catch{}CUSTOMER_TOKEN="";CUSTOMER=null;CUSTOMER_REQUESTS=[];localStorage.removeItem("xwelio_customer_token");sessionStorage.removeItem("xwelio_customer_token");$("loginForm").reset();$("registerForm").reset();history.replaceState({},"",location.pathname+"?espace=client");openCustomer("login");window.scrollTo({top:0,behavior:"smooth"});};
$("logoutCustomer")?.addEventListener("click",logoutClient);$("retryCustomerSession")?.addEventListener("click",()=>initializeCustomerArea(true));
async function initializeCustomerArea(retry=false){const params=new URLSearchParams(location.search);if(params.has("reset")){openCustomer("login");showResetView("confirm");return;}const saved=localStorage.getItem("xwelio_customer_token")||sessionStorage.getItem("xwelio_customer_token")||"";if(!saved){openCustomer(params.get("action")==="register"?"register":"login");return;}CUSTOMER_TOKEN=saved;showSessionLoading(retry?"Nouvelle tentative de vérification…":"Ouverture de votre espace personnel…",false);try{const d=await api("/api/clients/me");if(!d?.client?.id)throw new Error("La session n’a pas pu être confirmée.");CUSTOMER=d.client;showDashboard();try{await loadOrders();}catch(e){/* accès conservé si le chargement des demandes échoue */}}catch(err){if(err.status===401||err.status===403){CUSTOMER_TOKEN="";CUSTOMER=null;localStorage.removeItem("xwelio_customer_token");sessionStorage.removeItem("xwelio_customer_token");openCustomer(params.get("action")==="register"?"register":"login");authMessage("Votre session a expiré. Veuillez vous reconnecter.",true);return;}showSessionLoading("Nous ne parvenons pas à vérifier votre session pour le moment. Votre compte n’a pas été déconnecté.",true);}}
initializeCustomerArea();
