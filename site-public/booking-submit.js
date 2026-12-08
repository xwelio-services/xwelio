/* XWELIO SERVICES V138 — gestion autonome du bouton Continuer du formulaire de réservation. */
(()=>{
  const form=document.getElementById('bookingForm');
  if(!form || form.dataset.xwelioBookingBound==='1') return;
  form.dataset.xwelioBookingBound='1';
  const API='https://xwelio-api.xwelio-services.workers.dev';
  const $=id=>document.getElementById(id);
  const button=form.querySelector('button[type="submit"],input[type="submit"]');
  const message=$('bookingSubmitMessage');
  const service=$('serviceSelect');
  const specialRoots=[$('restaurantBookingFields'),$('leisureBookingFields'),$('apartmentBookingFields')].filter(Boolean);
  const showMessage=(text,isError=true)=>{
    if(message){message.textContent=text;message.style.display='block';message.style.color=isError?'#a32626':'#176b42';}
    const toast=$('toast'); if(toast){toast.textContent=text;toast.classList.add('show');}
  };
  const configureRequired=()=>{
    const category=service?.value||'';
    const detail=String($('serviceDetail')?.value||new URLSearchParams(location.search).get('detail')||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const restaurant=(category==='Restaurants') || (category==='Loisirs & sorties' && /(restaurant|resto|brunch)/.test(detail));
    const nightclub=(category==='Nightclubs') || (category==='Loisirs & sorties' && /(nightclub|night club|discotheque|boite de nuit|club)/.test(detail));
    const leisure=['Loisirs & sorties','Traiteurs','Bars / Lounges','Maquis','Événements'].includes(category)&&!restaurant&&!nightclub;
    const apartment=category==='Appartements meublés';
    const special=restaurant||nightclub||leisure||apartment;
    const standard=$('standardRequestFields'); if(standard) standard.hidden=special;
    const standardDate=$('requestedDate'),standardTime=$('requestedTime');
    if(standardDate)standardDate.required=!special;
    if(standardTime)standardTime.required=!special;
    const details=$('bookingDetails'); if(details) details.required=!special;
    const configs=[
      [$('restaurantBookingFields'),restaurant||nightclub,['restaurantDate','restaurantTime','restaurantGuests']],
      [$('leisureBookingFields'),leisure,['eventDate','eventTime','guestCount']],
      [$('apartmentBookingFields'),apartment,['bookingMode','checkIn','checkOut','apartmentGuests']]
    ];
    for(const [root,active,ids] of configs){
      if(root)root.hidden=!active;
      root?.querySelectorAll('input,select,textarea').forEach(el=>{el.required=active&&ids.includes(el.id);});
    }
    return {restaurant,nightclub,leisure,apartment};
  };
  service?.addEventListener('change',configureRequired);
  $('serviceDetail')?.addEventListener('change',configureRequired);
  configureRequired();
  const dateInput=$('requestedDate');if(dateInput){dateInput.min=new Date().toISOString().slice(0,10);}
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(button?.disabled)return;
    configureRequired();
    if(!service?.value){showMessage('Veuillez choisir une catégorie de service.');service?.focus();return;}
    const checkIn=$('checkIn'),checkOut=$('checkOut');
    if(checkIn?.value&&checkOut?.value&&checkOut.value<=checkIn.value){showMessage('La date de départ doit être après la date d’arrivée.');checkOut.focus();return;}
    if(!form.reportValidity()){
      const invalid=form.querySelector(':invalid');
      invalid?.scrollIntoView({behavior:'smooth',block:'center'});
      invalid?.focus();
      showMessage('Veuillez compléter les champs obligatoires indiqués.');
      return;
    }
    const payload=Object.fromEntries(new FormData(form).entries());
    const modes=configureRequired();
    payload.requestedDate=payload.requestedDate||payload.restaurantDate||payload.eventDate||payload.checkIn||'';
    payload.requestedTime=payload.requestedTime||payload.restaurantTime||payload.eventTime||'';
    const detail=String(new URLSearchParams(location.search).get('detail')||payload.serviceDetail||'').trim();
    const lines=[];
    for(const root of specialRoots){
      if(!root.hidden)root.querySelectorAll('input,select,textarea').forEach(el=>{
        if(!el.disabled&&String(el.value||'').trim()){
          const label=el.closest('label')?.querySelector('span')?.textContent?.trim()||el.name||'Information';
          lines.push(label+' : '+String(el.value).trim());
        }
      });
    }
    if(modes.restaurant||modes.nightclub){payload.bookingType=modes.restaurant?'restaurant':'nightclub';payload.serviceDetail=payload.serviceDetail||(modes.restaurant?'Réservation restaurant':'Réservation boîte de nuit');payload.when=payload.restaurantDate;payload.requestedDate=payload.restaurantDate;payload.requestedTime=payload.restaurantTime;}
    else if(modes.leisure){payload.bookingType='leisure';payload.serviceDetail=payload.serviceDetail||detail||'Activité / sortie';payload.when=payload.eventDate;payload.requestedDate=payload.eventDate;payload.requestedTime=payload.eventTime;}
    else if(modes.apartment){payload.bookingType='apartment';payload.serviceDetail=payload.serviceDetail||detail||'Appartement meublé';payload.when=payload.checkIn;payload.requestedDate=payload.checkIn;payload.requestedTime='';}
    if(payload.provider||payload.providerName){
      // Localisation reprise de l'établissement choisi.
      payload.city=payload.city||payload.providerCity||'';
      payload.area=payload.area||payload.providerDistrict||payload.providerAddress||'Adresse de l’établissement choisi';
    }
    try{localStorage.setItem('xwelio_last_contact',JSON.stringify({name:payload.name||'',phone:payload.phone||'',email:payload.email||''}));}catch{}
    payload.details=lines.join('\n')||String(payload.details||'').trim()||('Demande de service : '+payload.service);
    const selectedEstablishment=String(payload.providerName||'').trim();
    const selectedAddress=String(payload.providerAddress||'').trim();
    if(selectedEstablishment){
      payload.details += '\n\nÉtablissement demandé : '+selectedEstablishment;
      if(selectedAddress)payload.details += '\nAdresse de l’établissement : '+selectedAddress;
    }
    if(!payload.details.trim())payload.details='Demande de service : '+payload.service;
    if(button){button.disabled=true;button.textContent='Préparation du récapitulatif…';}
    showMessage('Préparation de votre récapitulatif…',false);
    try{
      // Aucun enregistrement serveur à cette étape : le client vérifie sa commande
      // avant de cliquer sur « Passer la commande » dans le récapitulatif.
      payload.bookingId='';
      payload.reference='';
      payload.confirmed=false;
      sessionStorage.setItem('xwelioBookingReturnTo',location.href);
      sessionStorage.setItem('xwelioBookingDraft',JSON.stringify(payload));
      location.assign('recapitulatif.html');
    }catch(error){
      console.error('XWELIO SERVICES booking preparation failed:',error);
      showMessage('Impossible de préparer le récapitulatif. Réessayez.');
      if(button){button.disabled=false;button.textContent='Continuer';}
    }
  });
})();
