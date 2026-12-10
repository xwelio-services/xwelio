(()=>{
 const API="https://xwelio-api.xwelio-services.workers.dev";
  let data={};try{data=JSON.parse(sessionStorage.getItem("xwelioBookingDraft")||"{}");}catch{}
  const params=new URLSearchParams(location.search),requestId=params.get("request_id")||data.bookingId||data.id;
  const accessToken=params.get("access_token");
  if(requestId&&accessToken){sessionStorage.setItem("xwelioPayment:"+requestId,accessToken);params.delete("access_token");history.replaceState(null,"",location.pathname+(params.toString()?"?"+params.toString():""));}
 const ref=document.getElementById("confirmedReference");
 if(ref)ref.textContent=data.reference||"";
 const notice=document.getElementById("emailNotice");
 const warning=sessionStorage.getItem("xwelioConfirmationNotice");
 if(notice&&warning)notice.textContent=warning;
 const payNotice=document.getElementById("paymentAvailability");
 const payLink=document.getElementById("openPayment");
  if(!requestId){if(payNotice)payNotice.textContent="Le suivi du paiement est disponible depuis votre espace client.";return;}
  const returnTo=location.pathname+location.search;
  const paymentUrl="/paiement.html?request_id="+encodeURIComponent(requestId)+"&return_to="+encodeURIComponent(returnTo);
 if(payLink)payLink.href=paymentUrl;
  const access=sessionStorage.getItem("xwelioPayment:"+requestId)||data.paymentAccessToken||sessionStorage.getItem("xwelio_customer_token")||"";
  fetch(API+"/api/payments/status?request_id="+encodeURIComponent(requestId),{headers:{Accept:"application/json",...(access?{Authorization:"Bearer "+access}:{})}})
  .then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||"Paiement non disponible pour le moment.");return d;})
  .then(d=>{
    if(d.payment_status==="ready"){
    if(payNotice)payNotice.textContent="Le tarif final a été confirmé. Vous pouvez procéder au paiement sécurisé.";
    if(payLink)payLink.hidden=false;
    }else if(d.payment_status==="pending"){
     if(payNotice)payNotice.textContent="Une tentative de paiement est en cours. Consultez son statut ou renvoyez la demande depuis la page sécurisée.";
     if(payLink){payLink.textContent="Suivre le paiement";payLink.hidden=false;}
    }else if(["declined","canceled","cancelled","refunded","failed","expired"].includes(d.payment_status)){
     if(payNotice)payNotice.textContent="La tentative précédente n’a pas abouti. Vous pouvez réessayer le paiement sécurisé.";
     if(payLink){payLink.textContent="Réessayer le paiement";payLink.hidden=false;}
   }else if(d.payment_status==="paid"){
    if(payNotice)payNotice.textContent="Cette demande est déjà réglée.";
   }else if(payNotice){
    payNotice.textContent="Le tarif final doit d’abord être confirmé par XWELIO SERVICES. Aucun paiement ne sera demandé avant cette confirmation.";
   }
  })
  .catch(()=>{if(payNotice)payNotice.textContent="Le paiement en ligne sera proposé dès que le tarif aura été confirmé et que le service de paiement sera disponible.";});
})();