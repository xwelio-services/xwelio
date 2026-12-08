import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

// Assemble the existing static site: published public UI + corrected private
// journeys. No framework, hosting service, or backend has been replaced.
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const out=path.join(root,".wrangler/site");
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
const copy=(source,target)=>fs.cpSync(path.join(root,source),path.join(out,target||source),{recursive:true});
copy("assets");
for(const file of fs.readdirSync(root).filter(f=>f.endsWith(".html")))copy(file);
for(const file of ["styles.css","script.js","booking.js"])copy(file);
// Preserve the old URL, but send it to the current XWELIO SERVICES booking flow rather
// than exposing a second, legacy-branded homepage.
fs.writeFileSync(path.join(out,"demande-service.html"),'<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Faire une demande — XWELIO SERVICES</title><link rel="stylesheet" href="styles.css"></head><body><main class="section"><p>Cette page a été regroupée avec le formulaire actuel de XWELIO SERVICES.</p><a class="button button-orange" href="reservation.html">Continuer vers ma demande</a></main><script>location.replace("reservation.html"+location.search)</script></body></html>');
for(const file of fs.readdirSync(path.join(root,"site-public")).filter(f=>f==="assets"||/\.(html|css|js|webmanifest)$/.test(f)))copy("site-public/"+file,file);
// Private pages retain the corrected controls, price and commission management.
for(const file of ["admin.html","espace-partenaire.html","activation-partenaire.html","candidature-partenaire.html","paiement.html"])copy(file);
copy("scripts/session-compat.js","session-compat.js");
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);
for(const file of walk(out).filter(f=>/\.(html|js)$/.test(f))){
  let text=fs.readFileSync(file,"utf8");
  text=text.replaceAll("xwelioClientToken","xwelio_customer_token");
  if(file.endsWith(".html")){
    text=text.replace("</head>",'<meta name="referrer" content="no-referrer"><script src="session-compat.js"></script></head>');
    const adminScripts=path.basename(file)==="admin.html"
      ? '<script>window.xwelioAdminSetToken=async sessionToken=>{token=sessionToken;try{await load();$("login").classList.add("hidden");$("dashboard").classList.remove("hidden");return true}catch(error){token="";throw error}};window.xwelioAdminLogout=async()=>{const activeToken=token;try{if(activeToken)await fetch(API+"/api/admin/session/logout",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+activeToken},body:"{}"})}catch{}token="";$("token").value="";$("dashboard").classList.add("hidden");$("login").classList.remove("hidden")};</script><script defer src="admin-email-test.js"></script>'
      : "";
    text=text.replace(/<\/body>/i,'<script defer src="site-shell.js"></script>'+adminScripts+"</body>");
  }
  fs.writeFileSync(file,text);
}
// Hash local styles/scripts so older manually versioned browser caches expire.
for(const file of walk(out).filter(f=>f.endsWith(".html"))){
  let text=fs.readFileSync(file,"utf8").replace(/((?:src|href)=["'])([^"'?#]+\.(?:js|css))(?:\?[^"']*)?(["'])/g,(all,a,url,z)=>{
    if(/^(?:https?:)?\/\//.test(url))return all;
    const target=path.resolve(path.dirname(file),url);
    if(!target.startsWith(out+path.sep)||!fs.existsSync(target))return all;
    const hash=crypto.createHash("sha256").update(fs.readFileSync(target)).digest("hex").slice(0,12);
    return a+url+"?v="+hash+z;
  });
  fs.writeFileSync(file,text);
}
console.log("Cloudflare Pages static output assembled; no backend, credentials or test fixtures included.");
