(function(){
 const normalize=value=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g," ").trim();
 const labelKey=value=>normalize(value).split(" ").map(word=>word.length>3?word.replace(/s$/,""):word).join(" ");
 const uniqueText=values=>{
  const seen=new Set();
  const entries=values.map(value=>({value:String(value||"").trim(),key:normalize(value)})).filter(entry=>{if(!entry.key||seen.has(entry.key))return false;seen.add(entry.key);return true;});
  return entries.filter((entry,index)=>!entries.some((other,otherIndex)=>otherIndex!==index&&other.key.length>entry.key.length&&(" "+other.key+" ").includes(" "+entry.key+" "))).map(entry=>entry.value);
 };
 const uniqueLabels=values=>{
  const seen=new Set();
  const entries=values.map(value=>({value:String(value||"").trim(),key:labelKey(value)})).filter(entry=>{if(!entry.key||seen.has(entry.key))return false;seen.add(entry.key);return true;});
  return entries.filter((entry,index)=>!entries.some((other,otherIndex)=>otherIndex!==index&&other.key.length>entry.key.length&&(" "+other.key+" ").includes(" "+entry.key+" "))).map(entry=>entry.value);
 };
 const photos={
  "appartements meubles":"assets/slides/hotel-plage-benin.jpg",
  "assistance technique":"assets/slides/port-cotonou-manutention.jpg",
  "autres activites immobilieres":"assets/slides/cite-historique-ouidah.jpg",
  "autres services":"assets/slides/cotonou-centre-ville.jpg",
  "bars et lounges":"assets/slides/hotel-plage-benin.jpg",
  "beaute & bien-etre":"assets/slides/cotonou-centre-ville.jpg",
  "boites de nuit":"assets/slides/boulevard-marina.jpg",
  "commerce":"assets/slides/centre-commercial-erevan.jpg",
  "depannage":"assets/slides/port-cotonou-manutention.jpg",
  "hotels":"assets/slides/sun-beach-hotel.jpg",
  "loisirs & sorties":"assets/slides/ganvie-pirogues.jpg",
  "nettoyage":"assets/slides/hotel-plage-benin.jpg",
  "petits travaux":"assets/slides/port-cotonou-manutention.jpg",
  "restaurants":"assets/slides/marche-dantokpa.jpg",
  "transport":"assets/slides/port-autonome-cotonou.jpg"
 };
 const officialPhoto=record=>record?.photo_url||record?.image_url||record?.logo_url||"";
 const conciseDescription=record=>{
  const description=String(record?.description||"").trim(),key=normalize(description);
  if(!key)return "";
  const labels=uniqueLabels([record?.specialty,record?.category]),city=String(record?.city||"").trim(),district=String(record?.district||"").trim();
  const templates=labels.flatMap(label=>[
   [label,city].filter(Boolean).join(" à ")+(city&&district?" — "+district:""),
   [label,city].filter(Boolean).join(" — "),
   label
  ]);
  if(templates.some(value=>labelKey(value)===labelKey(description))||labels.some(value=>labelKey(value)===labelKey(description)))return "";
  return description;
 };
 window.xwelioDirectoryImage=record=>officialPhoto(record)||photos[normalize(record?.category)]||"assets/slides/cotonou-centre-ville.jpg";
 window.xwelioDirectoryUniqueText=uniqueText;
 window.xwelioDirectoryUniqueLabels=uniqueLabels;
 window.xwelioDirectoryDescription=conciseDescription;
 window.xwelioDirectoryImageCategories=Object.keys(photos);
})();
