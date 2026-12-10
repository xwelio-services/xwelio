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
 const categories=[
  ["appartements meubles","habitat","#e8f0eb","#2e6b4f"],
  ["assistance technique","technology","#e7eef4","#315a78"],
  ["autres activites immobilieres","habitat","#e8f0eb","#2e6b4f"],
  ["autres services","business","#edf0ec","#466452"],
  ["bars et lounges","dining","#f2eee7","#805d38"],
  ["beaute & bien-etre","wellness","#f3eaf0","#855776"],
  ["boites de nuit","nightlife","#ebeafa","#57518f"],
  ["commerce","retail","#e9eff5","#3d6587"],
  ["depannage","tools","#f2eee5","#86652e"],
  ["hotels","hospitality","#e8f0ee","#39756b"],
  ["loisirs & sorties","leisure","#e9eff4","#456d8a"],
  ["nettoyage","cleaning","#e9f2ed","#3d7b5d"],
  ["petits travaux","tools","#f2eee5","#86652e"],
  ["restaurants","dining","#f2eee7","#805d38"],
  ["transport","transport","#e8eff2","#3d687c"]
 ];
 const iconPaths={
  business:'<path d="M5 20V8l7-4 7 4v12M3 20h18M9 20v-5h6v5M9 9h.01M15 9h.01"/>',
  cleaning:'<path d="m5 19 8-8M10 21l9-9M14 4l6 6M4 20l-2 2M8 16l4 4M16 6l2-2"/>',
  dining:'<path d="M5 3v7M9 3v7M5 7h4M7 10v11M15 3v18M15 3c4 1 5 5 5 9h-5"/>',
  habitat:'<path d="M3 20h18M5 20V9l7-5 7 5v11M9 20v-6h6v6M8 10h.01M16 10h.01"/>',
  hospitality:'<path d="M4 20V5h16v15M2 20h20M8 9h2M14 9h2M8 13h2M14 13h2M10 20v-3h4v3"/>',
  leisure:'<path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"/>',
  nightlife:'<path d="M7 4h10l-1 7a4 4 0 0 1-8 0L7 4ZM12 15v5M9 20h6M17 7l3-3M19 10h3M5 7 3 5"/>',
  retail:'<path d="M4 10v10h16V10M3 10l2-6h14l2 6M3 10a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0M9 20v-5h6v5"/>',
  technology:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4M8 10l2 2 4-4"/>',
  tools:'<path d="M14 6a5 5 0 0 0-6 6L3 17l4 4 5-5a5 5 0 0 0 6-6l-3 3-4-4 3-3Z"/>',
  transport:'<path d="M3 6h12v12H3zM15 10h4l3 4v4h-7M7 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM18 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z"/>',
  wellness:'<path d="M12 21s-8-4.5-8-11a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6.5-8 11-8 11ZM12 10v6M9 13h6"/>'
 };
 const paletteFor=record=>{
  const key=normalize([record?.specialty,record?.category].filter(Boolean).join(" "));
  return categories.find(([category])=>key.includes(category))||categories.find(([category])=>normalize(record?.category).includes(category))||["autres services","business","#edf0ec","#466452"];
 };
 const stableHash=value=>{let h=2166136261;for(const char of String(value||"")){h^=char.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;};
 const xml=value=>String(value||"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[char]));
 const categoryVisual=record=>{
  const [category,kind,background,accent]=paletteFor(record);
  const name=String(record?.business_name||record?.title||record?.full_name||record?.id||record?.reference||category);
  const seed=stableHash([record?.id,record?.provider_id,name,record?.city,record?.district,category].join("|"));
  const x=38+(seed%74),y=44+((seed>>>8)%53),r=16+((seed>>>16)%20);
  const label=String(record?.specialty||record?.category||"Service").trim().slice(0,34);
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="360" fill="${background}"/><circle cx="${x}" cy="${y}" r="${r}" fill="${accent}" opacity=".09"/><circle cx="${640-x}" cy="${360-y}" r="${r+12}" fill="${accent}" opacity=".07"/><path d="M0 286C118 246 184 330 302 286s206-42 338 0v74H0Z" fill="${accent}" opacity=".08"/><rect x="242" y="66" width="156" height="156" rx="30" fill="#fff" opacity=".9"/><g transform="translate(290 112) scale(2.5)" fill="none" stroke="${accent}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${iconPaths[kind]}</g><rect x="52" y="270" width="536" height="1" fill="${accent}" opacity=".2"/><text x="52" y="308" font-family="Arial,sans-serif" font-size="20" font-weight="700" fill="${accent}">${xml(label)}</text><text x="52" y="333" font-family="Arial,sans-serif" font-size="12" letter-spacing="1.3" fill="#53615a">${xml(name.slice(0,42))}</text></svg>`;
  return "data:image/svg+xml;charset=UTF-8,"+encodeURIComponent(svg);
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
 window.xwelioDirectoryImage=record=>officialPhoto(record)||categoryVisual(record);
 window.xwelioDirectoryUniqueText=uniqueText;
 window.xwelioDirectoryUniqueLabels=uniqueLabels;
 window.xwelioDirectoryDescription=conciseDescription;
 window.xwelioDirectoryImageCategories=categories.map(([category])=>category);
})();
