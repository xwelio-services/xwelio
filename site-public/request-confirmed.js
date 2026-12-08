(()=>{
 const API="https://xwelio-api.xwelio-services.workers.dev";
 let data={};try{data=JSON.parse(sessionStorage.getItem("xwelioBookingDraft")||"{}");}catch{}
 const ref=document.getElementById("confirmedReference");
 if(ref)ref.textContent=data.reference||"";
 const notice=document.getElementById("emailNotice");
 const warning=sessionStorage.getItem("xwelioConfirmationNotice");
 if(notice&&warning)notice.textContent=warning;
 const payNotice=document.getElementById("paymentAvailability");
 const payLink=document.getElementById("openPayment");
 if(!data.bookingId){if(payNotice)payNotice.textContent="Le suivi du paiement sera disponible depuis votre espace client.";return;}
 const paymentUrl="paiement.html?request_id="+encodeURIComponent(data.bookingId);
 if(payLink)payLink.href=paymentUrl;
 const access=sessionStorage.getItem("xwelioPayment:"+data.bookingId)||data.paymentAccessToken||localStorage.getItem("xwelio_customer_token")||"";
 fetch(API+"/api/payments/status?request_id="+encodeURIComponent(data.bookingId),{headers:{Accept:"application/json",...(access?{Authorization:"Bearer "+access}:{})}})
  .then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||"Paiement non disponible pour le moment.");return d;})
  .then(d=>{
   if(d.payment_status==="ready"){
    if(payNotice)payNotice.textContent="Le tarif final a été confirmé. Vous pouvez procéder au paiement sécurisé.";
    if(payLink)payLink.hidden=false;
   }else if(d.payment_status==="paid"){
    if(payNotice)payNotice.textContent="Cette demande est déjà réglée.";
   }else if(payNotice){
    payNotice.textContent="Le tarif final doit d’abord être confirmé par XWELIO SERVICES. Aucun paiement ne sera demandé avant cette confirmation.";
   }
  })
  .catch(()=>{if(payNotice)payNotice.textContent="Le paiement en ligne sera proposé dès que le tarif aura été confirmé et que le service de paiement sera disponible.";});
})();