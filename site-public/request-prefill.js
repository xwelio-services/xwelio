/* XWELIO V146 — préremplissage du service et de l'établissement sélectionnés. */
(()=>{
 const params=new URLSearchParams(location.search);
 const map={'depannage':'Dépannage','nettoyage':'Nettoyage','livraison':'Livraison','courses':'Courses','petits-travaux':'Petits travaux','assistance-technique':'Assistance technique','transport':'Transport','loisirs':'Loisirs & sorties','appartements-meubles':'Appartements meublés','beaute-bien-etre':'Beauté & bien-être','commerce':'Commerce','autres-services':'Autres services','hotels':'Hôtels','restaurants':'Restaurants','maquis':'Maquis','traiteur':'Traiteurs','bars-lounges':'Bars / Lounges','nightclubs':'Nightclubs'};
 const raw=params.get('service')||'';
 const service=map[raw]||raw;
 const detail=params.get('detail')||'';
 const provider=params.get('provider')||'';
 const providerName=params.get('providerName')||'';
 const providerAddress=params.get('providerAddress')||'';
 const set=(id,value)=>{const el=document.getElementById(id);if(el)el.value=value||'';};
 const serviceEl=document.getElementById('serviceSelect');
 if(serviceEl){serviceEl.value=service;serviceEl.required=true;}
 set('serviceDetail',detail);set('providerId',provider);set('providerName',providerName);set('providerAddress',providerAddress);
 const label=document.getElementById('prefilledServiceLabel');if(label)label.textContent=[service,detail].filter(Boolean).join(' — ')||'Service non identifié';
 const providerLabel=document.getElementById('prefilledProviderLabel');if(providerLabel)providerLabel.textContent=providerName?'Établissement sélectionné : '+providerName:'';
 // Si l'utilisateur arrive directement sans sélection préalable, ne pas proposer un formulaire incohérent.
 if(!service){if(label)label.textContent='Aucun service sélectionné';const submit=document.querySelector('#bookingForm button[type="submit"]');if(submit)submit.disabled=true;}
})();
