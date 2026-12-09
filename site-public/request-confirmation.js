/* XWELIO SERVICES — enregistrement réel après validation du récapitulatif. */
(()=>{
 const button=document.getElementById('confirmBookingRequest');
 if(!button)return;
 const API='https://xwelio-api.xwelio-services.workers.dev';
 const feedback=document.getElementById('confirmationFeedback');
 const editButton=document.getElementById('editBooking');
 let initialDraft={};try{initialDraft=JSON.parse(sessionStorage.getItem('xwelioBookingDraft')||'{}');}catch{}
 if(initialDraft.bookingId&&initialDraft.reference){button.textContent='Voir ma confirmation';if(editButton)editButton.hidden=true;}
 editButton?.addEventListener('click',()=>{
  const returnTo=sessionStorage.getItem('xwelioBookingReturnTo')||'';
  try{if(returnTo&&new URL(returnTo,location.href).origin===location.origin){location.assign(returnTo);return;}}catch{}
  history.back();
 });
 const say=(message,error=false)=>{if(feedback){feedback.textContent=message;feedback.style.color=error?'#a32626':'#176b42';}};
 button.addEventListener('click',async()=>{
  let data={};try{data=JSON.parse(sessionStorage.getItem('xwelioBookingDraft')||'{}');}catch{}
  const chosen=Boolean(data.provider||data.providerName);
  if(!data.name||!data.phone||!data.email||!data.service||(!chosen&&(!data.city||!data.area))||!data.details){say('Votre demande est incomplète. Vérifiez le nom, l’e-mail, le téléphone, le service, la commune, le quartier et les détails.',true);return;}
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(data.email).trim())){say('Adresse e-mail invalide. Revenez au formulaire pour la corriger.',true);return;}
  if(data.bookingId&&data.reference){location.assign('demande-confirmee.html');return;}
  button.disabled=true;button.textContent='Enregistrement de la commande…';
  say('Transmission de votre commande à XWELIO SERVICES…');
  try{
   const token=localStorage.getItem('xwelio_customer_token')||sessionStorage.getItem('xwelio_customer_token')||'';
   const headers={'Content-Type':'application/json','Accept':'application/json',...(token?{'Authorization':'Bearer '+token}:{})};
   let response=await fetch(API+'/api/bookings',{method:'POST',headers,body:JSON.stringify(data)});
   if(response.status===404||response.status===405){
     response=await fetch(API+'/api/requests',{method:'POST',headers,body:JSON.stringify({name:data.name,customer_name:data.name,email:data.email,customer_email:data.email,phone:data.phone,service:data.service,category:data.service,specialty:data.serviceDetail,serviceDetail:data.serviceDetail,details:data.details,description:data.details,city:data.city,area:data.area,district:data.area,provider:data.provider||'',providerKind:data.providerKind||'',provider_id:data.provider||'',providerName:data.providerName||'',provider_name:data.providerName||'',providerAddress:data.providerAddress||'',provider_address:data.providerAddress||'',amount_xof:data.amount_xof||null,when:data.when||'',eventDate:data.eventDate||'',eventTime:data.eventTime||'',guestCount:data.guestCount||'',bookingMode:data.bookingMode||''})});
   }
   const raw=await response.text();let result={};try{result=raw?JSON.parse(raw):{};}catch{}
   if(!response.ok||result.success===false)throw new Error(result.error||result.message||('Le serveur a refusé la commande (HTTP '+response.status+').'));
   data.reference=result.reference||result.ref||('XW-'+String(result.id||result.request_id||Date.now()).slice(-8));
   data.bookingId=result.id||result.requestId||result.request_id||'';
   if(!data.bookingId)throw new Error('Le serveur n’a pas retourné de référence de commande exploitable. Contactez XWELIO SERVICES avant de recommencer.');
   data.assignedProvider=result.assignedProvider||result.provider_name||'Attribution en attente';
   data.assignedListing=result.assignedListing||'';
   data.assignmentStatus=result.assignmentStatus||'pending';
   data.emailSent=result.email_sent===true;
   data.paymentAccessToken=result.payment_access_token||'';
   if(data.paymentAccessToken)sessionStorage.setItem('xwelioPayment:'+data.bookingId,data.paymentAccessToken);
   data.confirmed=true;
   sessionStorage.setItem('xwelioBookingDraft',JSON.stringify(data));
   location.assign('demande-confirmee.html');
  }catch(error){
   console.error('XWELIO SERVICES order confirmation failed:',error);
   say(error.message||'Impossible d’enregistrer la commande. Réessayez.',true);
    button.disabled=false;button.textContent='Confirmer ma demande';
  }
 });
})();
