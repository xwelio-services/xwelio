// XWELIO SERVICES — application d'administration installable.
// Aucune donnée d'administration ni réponse d'API n'est mise en cache :
// seules les pages et ressources du site sont servies depuis le réseau,
// avec une page hors connexion de secours.
const SHELL="xwelio-admin-shell-v1";
self.addEventListener("install",e=>{e.waitUntil(caches.open(SHELL).then(c=>c.addAll(["/admin.html","/assets/admin-icon-192.png"])).then(()=>self.skipWaiting()));});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==SHELL).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",e=>{
 const url=new URL(e.request.url);
 if(e.request.method!=="GET"||url.origin!==location.origin)return;
 if(e.request.mode==="navigate"&&url.pathname.endsWith("/admin.html")){
  e.respondWith(fetch(e.request).then(r=>{const copy=r.clone();caches.open(SHELL).then(c=>c.put("/admin.html",copy));return r;}).catch(()=>caches.match("/admin.html")));
 }
});
