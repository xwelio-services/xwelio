(()=>{
 const API="https://xwelio-api.xwelio-services.workers.dev", $=id=>document.getElementById(id), token=sessionStorage.getItem("xwelio_customer_token")||"", id=new URLSearchParams(location.search).get("id");
 let item=null, client=null, currentView="detail";
 const labels={pending:"En attente",awaiting_partner:"En attente du partenaire",accepted:"Acceptée",assigned:"Prestataire attribué",in_progress:"En cours",completed:"Terminée",cancelled:"Annulée",rejected:"Refusée"};
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const localDate=v=>{if(!v)return "Non renseignée";const m=String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);if(!m)return esc(v);return `${m[3]}/${m[2]}/${m[1]}`;};
 const beninDateTime=v=>{if(!v)return "Non renseignée";let raw=String(v);if(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(raw))raw=raw.replace(" ","T")+"Z";const d=new Date(raw);return Number.isNaN(d.getTime())?esc(v):new Intl.DateTimeFormat("fr-FR",{timeZone:"Africa/Porto-Novo",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(d);};
 const localTime=v=>{if(!v)return "Non renseignée";const m=String(v).match(/^(\d{1,2}):(\d{2})/);return m?`${m[1].padStart(2,"0")}:${m[2]}`:esc(v);};
 async function api(path,opts={}){const r=await fetch(API+path,{...opts,headers:{"Content-Type":"application/json",Authorization:"Bearer "+token,...opts.headers}});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||"Une erreur est survenue.");return d;}
 function say(t,err=false){const el=$("requestDetailMessage");el.textContent=t;el.style.color=err?"#a32626":"#087f83";}
 function summary(){return `<strong>${esc(item.reference||item.id)}</strong><div style="margin-top:7px">${esc(item.category||"Demande de service")}${item.specialty?" — "+esc(item.specialty):""}</div><div style="margin-top:5px;color:#647789;font-size:13px">${esc(item.city||"")}${item.district?" — "+esc(item.district):""}</div>`;}
  function fulfillmentTimeline(){
    const order={awaiting_provider:0,sent_to_provider:1,accepted_by_provider:2,in_progress:3,confirmed_by_provider:4},current=order[String(item.fulfillment_status||"awaiting_provider")]??0;
    const steps=[["Paiement confirmé",null],["Transmise au prestataire",item.fulfillment_sent_at],["Prise en charge",item.fulfillment_accepted_at],["En cours de traitement",item.fulfillment_processing_at],["Finalisée et enregistrée",item.fulfillment_confirmed_at]];
   return `<section class="fulfillment-tracking" aria-label="Suivi de la commande"><h2>Suivi de ma commande</h2><ol>${steps.map(([label,date],index)=>`<li class="${index<=current?"done":"pending"}"><span class="fulfillment-mark" aria-hidden="true">${index<=current?"✓":index+1}</span><div><strong>${label}</strong>${date?`<small>${esc(beninDateTime(date))}</small>`:""}</div></li>`).join("")}</ol><button type="button" id="refreshOrderTracking" class="request-secondary">Actualiser le suivi</button></section>`;
  }
  function render(){
   const status=String(item.status||"pending").toLowerCase();
   const paymentStatus=String(item.payment_status||"unpaid").toLowerCase();
   const amount=Number(item.final_payment_amount_xof);
   const hasAmount=Number.isSafeInteger(amount)&&amount>0;
    const paymentStarted=Number(item.payment_started)===1||["creating","pending","paid","declined","canceled","cancelled","refunded","failed","expired"].includes(paymentStatus);
   const editable=status==="pending"&&!paymentStarted;
   const canCancel=editable;
   const cancelled=status==="cancelled";
    const paymentLabels={ready:"Tarif confirmé",pending:"Validation du paiement en cours",paid:"Paiement reçu",declined:"Paiement refusé",canceled:"Paiement annulé",cancelled:"Paiement annulé",refunded:"Paiement remboursé",failed:"Paiement non abouti",expired:"Paiement expiré",creating:"Préparation du paiement",unpaid:"Tarif à confirmer"};
    const fulfillmentStatus=String(item.fulfillment_status||"awaiting_provider"),fulfillmentLabels={awaiting_provider:"Paiement reçu — à transmettre au prestataire",sent_to_provider:"Transmise au prestataire",accepted_by_provider:"Prise en charge",in_progress:"En cours de traitement",confirmed_by_provider:"Finalisée et enregistrée"},displayStatus=paymentStatus==="paid"?(fulfillmentLabels[fulfillmentStatus]||fulfillmentLabels.awaiting_provider):labels[status]||item.status||"En attente";
   const statusClass=cancelled?"cancelled":"";
   const requestRows=[
    ["Localisation",[item.district,item.city].filter(Boolean).join(", ")||"Non renseignée"],
    ["Date souhaitée",localDate(item.requested_date)],
    ["Heure souhaitée",localTime(item.requested_time)],
    ["Description",item.description||"Non renseignée"],
    ["Envoyée le",beninDateTime(item.created_at)],
     ...((item.requested_provider_name||item.provider_name)?[["Prestataire",item.requested_provider_name||item.provider_name]]:[]),
    ...(hasAmount?[["Tarif confirmé",new Intl.NumberFormat("fr-FR").format(amount)+" FCFA"]]:[]),
    ["Paiement",paymentLabels[paymentStatus]||"À confirmer"]
   ];
     const normalizeService=value=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
     const detailTitle=item.specialty&&normalizeService(item.specialty)!==normalizeService(item.category)?` — ${esc(item.specialty)}`:"";
      $("requestDetailContent").innerHTML=`<div class="request-ref">${esc(item.reference||item.id)}</div><span class="request-status ${statusClass}">${esc(displayStatus)}</span><h2>${esc(item.category||"Demande de service")}${detailTitle}</h2><div class="request-data">${requestRows.map(([label,value])=>`<div class="request-row"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join("")}</div>${paymentStatus==="paid"?fulfillmentTimeline():""}${editable?`<form id="editRequestForm"><label>Description<textarea name="description" rows="4" required>${esc(item.description||"")}</textarea></label><label>Date souhaitée<input type="date" name="requested_date" value="${esc(item.requested_date||"")}" required></label><label>Heure souhaitée<select name="requested_time" required><option value="">Choisir une heure</option>${Array.from({length:36},(_,i)=>{const m=360+i*30,h=String(Math.floor(m/60)).padStart(2,"0"),mm=String(m%60).padStart(2,"0"),v=h+":"+mm;return `<option value="${v}" ${String(item.requested_time||"").slice(0,5)===v?"selected":""}>${v}</option>`}).join("")}</select></label><div class="request-detail-actions"><button class="request-primary" type="submit">Enregistrer les modifications</button></div></form>`:cancelled?`<p class="request-intro">Cette demande est annulée.</p>`:`<p class="request-intro">Pour toute question sur cette demande, contactez notre support.</p>`}`;
   const actions=[];
    const returnTo=location.pathname+location.search+location.hash;
    const paymentUrl=`/paiement.html?request_id=${encodeURIComponent(item.id)}&return_to=${encodeURIComponent(returnTo)}`;
   if(hasAmount&&paymentStatus==="ready"&&!cancelled&&status!=="rejected"&&status!=="completed")actions.push(`<a class="request-primary" id="requestPay" href="${paymentUrl}">Payer en toute sécurité</a>`);
   else if(hasAmount&&paymentStatus==="pending")actions.push(`<a class="request-primary" id="requestPay" href="${paymentUrl}">Suivre le paiement</a>`);
    else if(hasAmount&&["declined","canceled","cancelled","refunded","failed","expired"].includes(paymentStatus)&&!cancelled&&status!=="rejected"&&status!=="completed")actions.push(`<a class="request-primary" id="requestPay" href="${paymentUrl}">Réessayer le paiement</a>`);
   else if(paymentStatus==="paid")actions.push(`<a class="request-primary" id="requestPay" href="${paymentUrl}">Consulter mon reçu</a>`);
   if(canCancel)actions.push('<button class="request-danger" type="button" id="cancelRequest">Annuler ma demande</button>');
   actions.push('<button class="request-secondary" type="button" id="contactSupportDetail">Contacter le support</button>');
   $("requestDetailActions").innerHTML=actions.join("");
    $("refreshOrderTracking")?.addEventListener("click",async e=>{
     const button=e.currentTarget;button.disabled=true;button.textContent="Actualisation…";
     try{const data=await api("/api/clients/requests");const updated=(data.requests||[]).find(row=>String(row.id)===String(item.id));if(!updated)throw new Error("Commande introuvable dans votre espace.");item=updated;render();say("Le suivi de votre commande est à jour.");}
     catch(error){say(error.message,true);}
     finally{const current=$("refreshOrderTracking");if(current){current.disabled=false;current.textContent="Actualiser le suivi";}}
    });
   $("cancelRequest")?.addEventListener("click",()=>showView("cancel"));
   $("contactSupportDetail")?.addEventListener("click",openSupport);
   $("editRequestForm")?.addEventListener("submit",async e=>{
    e.preventDefault();const b=Object.fromEntries(new FormData(e.currentTarget)),btn=e.currentTarget.querySelector('button[type="submit"]');btn.disabled=true;btn.textContent="Enregistrement…";
    try{const d=await api(`/api/clients/requests/${encodeURIComponent(item.id)}/update`,{method:"POST",body:JSON.stringify(b)});item={...item,...b};say(d.message||"Votre demande a été mise à jour.");render();}
    catch(err){say(err.message,true);}
    finally{btn.disabled=false;btn.textContent="Enregistrer les modifications";}
   });
  }
 function showView(view,push=true){currentView=view;const views={detail:"requestDetailView",cancel:"requestCancelView",cancelled:"requestCancelledView",support:"requestSupportView",sent:"requestSupportSentView"};Object.entries(views).forEach(([key,elementId])=>{$(elementId).hidden=key!==view;});
  $("requestBack").hidden=false;
  if(view==="detail")$("requestBack").textContent="← Retour à mes demandes";
  else if(view==="cancel"||view==="cancelled"||view==="support"||view==="sent")$("requestBack").textContent="← Retour à ma demande";
  if(push){const u=new URL(location.href);u.hash=view==="detail"?"":"#"+view;history.pushState({requestView:view},"",u);}
  say("");window.scrollTo({top:0,behavior:"auto"});
 }
 function openSupport(){
  $("cancelRequestSummary").innerHTML=summary();$("cancelledRequestSummary").innerHTML=summary();$("supportRequestSummary").innerHTML=summary();$("supportSentSummary").innerHTML=summary();
  $("supportCustomerEmail").value=client?.email||"";$("supportCustomerMessage").value="";showView("support");
 }
 async function init(){if(!token){location.replace("connexion.html?espace=client");return;}if(!id){say("Référence de demande manquante.",true);return;}
  try{const [orders,me]=await Promise.all([api("/api/clients/requests"),api("/api/clients/me")]);client=me.client||{};item=(orders.requests||[]).find(x=>String(x.id)===String(id));if(!item)throw new Error("Demande introuvable dans votre espace.");render();$("cancelRequestSummary").innerHTML=summary();$("cancelledRequestSummary").innerHTML=summary();
   $("requestBack").addEventListener("click",()=>{if(currentView==="detail"){location.href="connexion.html?espace=client#client/requests";}else if(currentView==="cancel"||currentView==="cancelled"||currentView==="support"||currentView==="sent"){showView("detail");}});
   $("cancelGoBack").addEventListener("click",()=>showView("detail"));$("cancelledBackToRequest").addEventListener("click",()=>showView("detail"));$("contactSupportAfterCancel").addEventListener("click",openSupport);$("supportSentBack").addEventListener("click",()=>showView("detail"));
   $("confirmCancelRequest").addEventListener("click",async()=>{const btn=$("confirmCancelRequest");btn.disabled=true;btn.textContent="Annulation en cours…";try{const d=await api(`/api/clients/requests/${encodeURIComponent(item.id)}/cancel`,{method:"POST",body:JSON.stringify({})});item.status="cancelled";render();$("cancelledRequestSummary").innerHTML=summary();showView("cancelled");say(d.message||"Votre demande a bien été annulée.");}catch(e){say(e.message,true);}finally{btn.disabled=false;btn.textContent="Confirmer l’annulation";}});
   $("requestSupportForm").addEventListener("submit",async e=>{e.preventDefault();const btn=$("sendRequestSupport");btn.disabled=true;btn.textContent="Envoi en cours…";try{const message=$("supportCustomerMessage").value.trim();const email=$("supportCustomerEmail").value.trim();const d=await api(`/api/clients/requests/${encodeURIComponent(item.id)}/support`,{method:"POST",body:JSON.stringify({message,email})});$("supportSentSummary").innerHTML=summary();showView("sent");say(d.message||"Votre message a été transmis au support.");}catch(err){say(err.message,true);}finally{btn.disabled=false;btn.textContent="Envoyer au support";}});
   window.addEventListener("popstate",()=>{const v=location.hash.replace(/^#/,"");showView(["cancel","cancelled","support","sent"].includes(v)?v:"detail",false);});
   const initial=location.hash.replace(/^#/,"");showView(["cancel","cancelled","support","sent"].includes(initial)?initial:"detail",false);
  }catch(e){$("requestDetailContent").textContent=e.message;say(e.message,true);}}
 init();
})();
