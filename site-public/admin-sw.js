// XWELIO SERVICES — application d'administration installable.
// Aucune donnée d'administration ni réponse d'API n'est mise en cache :
// seules les pages et ressources du site sont servies depuis le réseau,
// avec une page hors connexion de secours.
const SHELL="xwelio-admin-shell-v2";
self.addEventListener("install",e=>{e.waitUntil(caches.open(SHELL).then(c=>c.addAll(["/admin.html","/assets/admin-icon-192.png"])).then(()=>self.skipWaiting()));});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==SHELL).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",e=>{
 const url=new URL(e.request.url);
 if(e.request.method!=="GET"||url.origin!==location.origin)return;
 if(e.request.mode==="navigate"&&url.pathname.endsWith("/admin.html")){
  e.respondWith(fetch(e.request).then(r=>{const copy=r.clone();caches.open(SHELL).then(c=>c.put("/admin.html",copy));return r;}).catch(()=>caches.match("/admin.html")));
 }
});

// Notifications push : nouvelle demande, candidature, paiement, réponse de prestataire.
self.addEventListener("push",e=>{
 let d={};try{d=e.data?e.data.json():{}}catch{d={body:e.data&&e.data.text()}}
 const title=d.title||"XWELIO SERVICES";
 e.waitUntil(Promise.all([
  self.registration.showNotification(title,{body:d.body||"",icon:"/assets/admin-icon-192.png",badge:"/assets/admin-icon-192.png",tag:d.tag||undefined,data:{url:d.url||"/admin.html"},requireInteraction:false}),
  self.navigator&&self.navigator.setAppBadge?self.navigator.setAppBadge().catch(()=>{}):null,
  self.clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>list.forEach(c=>c.postMessage({type:"xwelio-admin-push"})))
 ]));
});
self.addEventListener("notificationclick",e=>{
 e.notification.close();
 const target=new URL((e.notification.data&&e.notification.data.url)||"/admin.html",self.location.origin).href;
 e.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>{
  const open=list.find(c=>new URL(c.url).pathname.endsWith("/admin.html"));
  if(open){open.focus();return open.navigate?open.navigate(target).catch(()=>open):open;}
  return self.clients.openWindow(target);
 }));
});
