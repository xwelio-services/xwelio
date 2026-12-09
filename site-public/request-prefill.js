/* XWELIO SERVICES V146 — préremplissage du service et de l'établissement sélectionnés. */
(()=>{
 const params=new URLSearchParams(location.search);
 const map={'depannage':'Dépannage','nettoyage':'Nettoyage','livraison':'Livraison','courses':'Courses','petits-travaux':'Petits travaux','assistance-technique':'Assistance technique','transport':'Transport','loisirs':'Loisirs & sorties','appartements-meubles':'Appartements meublés','beaute-bien-etre':'Beauté & bien-être','commerce':'Commerce','autres-services':'Autres services','hotels':'Hôtels','restaurants':'Restaurants','maquis':'Maquis','traiteur':'Traiteurs','bars-lounges':'Bars / Lounges','nightclubs':'Nightclubs'};
 const raw=params.get('service')||'';
 const service=map[raw]||raw;
 const detail=params.get('detail')||'';
 const provider=params.get('provider')||'';
  const providerKind=params.get('providerKind')||'';
 const providerName=params.get('providerName')||'';
 const providerAddress=params.get('providerAddress')||'';
 const set=(id,value)=>{const el=document.getElementById(id);if(el)el.value=value||'';};
 const serviceEl=document.getElementById('serviceSelect');
 if(serviceEl){serviceEl.value=service;serviceEl.required=true;}
  set('serviceDetail',detail);set('providerId',provider);set('providerKind',providerKind);set('providerName',providerName);set('providerAddress',providerAddress);
 const label=document.getElementById('prefilledServiceLabel');if(label)label.textContent=[service,detail].filter(Boolean).join(' — ')||'Service non identifié';
 const providerLabel=document.getElementById('prefilledProviderLabel');if(providerLabel)providerLabel.textContent=providerName?'Établissement sélectionné : '+providerName:'';
 // Établissement déjà choisi : sa localisation est reprise automatiquement,
 // le client n'a plus à saisir commune ni quartier.
 const providerCity=params.get('providerCity')||'';
 const providerDistrict=params.get('providerDistrict')||'';
 if(provider||providerName){
  const form=document.getElementById('bookingForm');
  const hidden=(name,value)=>{if(!form)return;let el=form.querySelector('input[type="hidden"][name="'+name+'"]');if(!el){el=document.createElement('input');el.type='hidden';el.name=name;form.append(el);}el.value=value||'';};
  hidden('providerCity',providerCity);hidden('providerDistrict',providerDistrict);
  const loc=document.querySelector('.xwelio-request-location');if(loc)loc.hidden=true;
  ['requestCity','requestArea'].forEach(id=>{const el=document.getElementById(id);if(el){el.required=false;el.disabled=true;}});
  if(providerLabel){
   providerLabel.textContent='';
   const strong=document.createElement('b');strong.textContent=providerName||'Établissement sélectionné';
   providerLabel.append('Établissement choisi : ',strong);
    const providerZone=[providerDistrict,providerCity].filter(Boolean).join(', ');
    const details=[providerAddress,providerZone].filter((value,index,list)=>value&&list.indexOf(value)===index).join(' · ');
    if(details){const addr=document.createElement('span');addr.className='prefilled-provider-address';addr.textContent=details;providerLabel.append(addr);}
  }
 }
 // Client non connecté : reprendre ses coordonnées de la dernière demande (modifiables).
 try{
  if(!(localStorage.getItem('xwelio_customer_token')||sessionStorage.getItem('xwelio_customer_token'))){
   const last=JSON.parse(localStorage.getItem('xwelio_last_contact')||'{}');
   const form=document.getElementById('bookingForm');
   for(const name of ['name','phone','email']){const el=form?.elements.namedItem(name);if(el&&!el.value&&last[name])el.value=last[name];}
  }
 }catch{}
 // Si l'utilisateur arrive directement sans sélection préalable, ne pas proposer un formulaire incohérent.
 if(!service){if(label)label.textContent='Aucun service sélectionné';const submit=document.querySelector('#bookingForm button[type="submit"]');if(submit)submit.disabled=true;}
})();
