(()=>{
 const API='https://xwelio-api.xwelio-services.workers.dev/api/providers';
 const grid=document.querySelector('.service-grid');
 const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const mapOption={
  restaurants:'loisirs',maquis:'loisirs',traiteur:'loisirs','bars-lounges':'loisirs',nightclubs:'loisirs',
  'salon-coiffure':'beaute-bien-etre','barber-shop':'beaute-bien-etre','institut-beaute':'beaute-bien-etre',
  'spa-massage':'beaute-bien-etre',onglerie:'beaute-bien-etre',
  'photographie-video':'autres-services',evenementiel:'autres-services',jardinage:'autres-services',
  'autres-activites-immobilieres':'immobilier'
 };
 const catalogKey=value=>mapOption[value]||value;
 const identity=row=>normalize(row.business_name||row.full_name||row.title)+'|'+normalize(row.city);
 const matches=(row,key)=>{
   const c=normalize(row.category||'').replace(/\s+/g,' ').trim(),sp=normalize(row.specialty||''),desc=normalize(row.description||''),cs=c+' '+sp,all=cs+' '+desc;
   if(key==='hotels')return /^(hotel|hotels|hotellerie|etablissement hotelier)$/.test(c)||(/hotel|hotellerie/.test(sp+' '+desc)&&!/appartement|studio meuble|residence meublee/.test(sp+' '+desc));
   if(key==='appartements-meubles')return /appartement(s)? meuble(s)?|logement(s)? meuble(s)?|location meublee|studio meuble|residence meublee/.test(all)&&!/hotel|hotellerie/.test(c);
   if(key==='immobilier')return /immobilier|agence immobiliere|gestion locative|promotion immobiliere|location immobiliere/.test(cs)&&!/appartement(s)? meuble(s)?|studio meuble|residence meublee/.test(cs);
   if(key==='livraison')return /livraison/.test(c)||(/livraison|coursier|livreur|colis express/.test(sp+' '+desc)&&!/transport de personnes|taxi/.test(sp+' '+desc));
   if(key==='transport')return /^(transport|transport et demenagement)$/.test(c)||(/transport|chauffeur|taxi|demenagement|location de voiture/.test(cs)&&!/livraison|coursier|livreur/.test(sp+' '+desc));
   if(key==='loisirs')return /loisir|sortie|restauration|restaurant|maquis|bar|lounge|night ?club|discotheque|evenementiel|activite/.test(c)||/loisir|sortie|restaurant|maquis|bar|lounge|night ?club|discotheque|cinema|tourisme|excursion|plage|activite|evenement/.test(sp+' '+desc);
   if(key==='depannage')return /depannage|plomberie|electricite|climatisation|reparation|serrurerie/.test(cs);
   if(key==='nettoyage')return /nettoyage|menage|entretien|pressing|lavage/.test(cs);
   if(key==='courses')return /courses|achat|approvisionnement/.test(cs);
   if(key==='petits-travaux')return /petits travaux|bricolage|peinture|menuiserie|maconnerie|soudure/.test(cs);
   if(key==='assistance-technique')return /assistance technique|informatique|maintenance informatique|reparation telephone|wifi/.test(cs);
   if(key==='beaute-bien-etre')return /beaute|bien etre|coiffure|esthetique|institut|spa|massage|onglerie|manucure|pedicure/.test(cs);
   if(key==='commerce')return /commerce|boutique|magasin|vente|supermarche|retail/.test(cs);
   if(key==='autres-services')return /jardinage|photograph|video|evenementiel|autres services/.test(cs);
   return false;
 };
  const merge=rows=>{
  const records=new Map();
   rows.forEach(row=>{const key=identity(row);if(key!=='|')records.set(key,{...(records.get(key)||{}),...row});});
   return [...records.values()];
  };
  function render(rows,final){
  document.querySelectorAll('.service-card[data-service]').forEach(card=>{
   const key=card.dataset.service,count=rows.filter(row=>matches(row,key)).length;
   card.hidden=count===0;
   card.dataset.providerCount=String(count);
   if(count)card.setAttribute('aria-label',(card.querySelector('strong')?.textContent||key)+', '+count+' prestataire(s)');
  });
  const search=document.getElementById('homeSearchService');
  if(search){
   [...search.options].forEach(option=>{
    if(!option.value)return;
    const key=catalogKey(option.value);
    option.hidden=rows.filter(row=>matches(row,key)).length===0;
   });
   search.querySelectorAll('optgroup').forEach(group=>{group.hidden=[...group.querySelectorAll('option')].every(option=>option.hidden);});
  }
  const switcher=document.getElementById('categorySwitcher');
  if(switcher){
   [...switcher.options].forEach(option=>{
    if(!option.value)return;
    const key=catalogKey(option.value);
    option.hidden=rows.filter(row=>matches(row,key)).length===0;
   });
  }
  if(grid){grid.classList.remove('catalog-loading');grid.classList.add('catalog-ready');}
   if(final&&grid&&!rows.length){
   const status=document.createElement('p');status.className='service-catalog-status';status.textContent='Le catalogue est temporairement indisponible.';
   grid.replaceChildren(status);
  }
 }
  async function load(){
    const localResult=await Promise.allSettled([
     fetch('assets/annuaire-public.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]),
     fetch('assets/annuaire-ajouts.json',{cache:'no-store'}).then(r=>r.ok?r.json():[])
    ]);
    const local=localResult.flatMap(result=>result.status==='fulfilled'&&Array.isArray(result.value)?result.value:[]);
   if(local.length)render(merge(local),false);
   const remoteResult=await Promise.allSettled([fetch(API,{cache:'no-store',signal:AbortSignal.timeout(6000)}).then(r=>r.ok?r.json():{providers:[]})]);
   const remote=remoteResult[0].status==='fulfilled'&&Array.isArray(remoteResult[0].value.providers)?remoteResult[0].value.providers:[];
   render(merge([...local,...remote]),true);
  }
  load().catch(()=>{if(grid){grid.classList.remove('catalog-loading');grid.replaceChildren(Object.assign(document.createElement('p'),{className:'service-catalog-status',textContent:'Le catalogue est temporairement indisponible.'}));}});
})();
