import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

// Assemble the existing static site: published public UI + corrected private
// journeys. No framework, hosting service, or backend has been replaced.
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const out=path.join(root,".wrangler/site");
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
const sharedHeader=`<header class="site-header">
 <button aria-controls="mainNav" aria-expanded="false" aria-label="Ouvrir le menu" class="menu-toggle" type="button"><span class="menu-bars" aria-hidden="true"><i></i><i></i><i></i></span></button>
 <a aria-label="XWELIO SERVICES — accueil" class="brand-centered" href="index.html"><img src="assets/logo-xwelio-transparent.png" alt="Logo officiel XWELIO SERVICES"></a>
 <nav aria-label="Navigation principale" class="main-nav" id="mainNav">
  <a href="index.html">Accueil</a><a href="services.html">Services</a><a class="nav-cta" href="reservation.html">Faire une demande</a><a href="partenaires.html">Prestataires</a><a href="devenir-partenaire.html">Devenir partenaire</a><a href="contact.html">Contact</a><a href="connexion.html?espace=client">Espace client</a>
 </nav>
</header>`;
const sharedFooter=`<footer class="footer">
 <a aria-label="Retour à l’accueil XWELIO SERVICES" class="footer-logo-link" href="index.html"><img class="footer-logo-image" src="assets/logo-xwelio-transparent.png" alt="Logo officiel XWELIO SERVICES"></a>
 <p class="footer-tagline">Votre plateforme multiservices du quotidien au Bénin.</p>
 <a class="footer-partner-cta" href="devenir-partenaire.html">Devenir partenaire</a>
 <div class="footer-bottom"><span>© 2026 XWELIO SERVICES · Bénin</span><a href="mailto:contact@xwelio.bj">contact@xwelio.bj</a><a href="tel:+2290197340635">+229 01 97 34 06 35</a></div>
</footer>`;
const copy=(source,target)=>fs.cpSync(path.join(root,source),path.join(out,target||source),{recursive:true});
copy("assets");
for(const file of fs.readdirSync(root).filter(f=>f.endsWith(".html")))copy(file);
for(const file of ["styles.css","script.js","booking.js"])copy(file);
// Preserve the old URL, but send it to the current XWELIO booking flow rather
// than exposing a second, legacy-branded homepage.
fs.writeFileSync(path.join(out,"demande-service.html"),'<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Faire une demande — XWELIO SERVICES</title><link rel="stylesheet" href="styles.css"></head><body><main class="section"><p>Cette page a été regroupée avec le formulaire actuel de XWELIO.</p><a class="button button-orange" href="reservation.html">Continuer vers ma demande</a></main><script>location.replace("reservation.html"+location.search)</script></body></html>');
for(const file of fs.readdirSync(path.join(root,"site-public")).filter(f=>f==="assets"||/\.(html|css|js)$/.test(f)))copy("site-public/"+file,file);
// Private pages retain the corrected controls, price and commission management.
for(const file of ["admin.html","espace-partenaire.html","activation-partenaire.html","candidature-partenaire.html","paiement.html"])copy(file);
copy("scripts/session-compat.js","session-compat.js");
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);
const decodeEmail=hex=>{
  const key=parseInt(hex.slice(0,2),16);
  return (hex.slice(2).match(/../g)||[]).map(x=>String.fromCharCode(parseInt(x,16)^key)).join("");
};
for(const file of walk(out).filter(f=>/\.(html|js)$/.test(f))){
  let text=fs.readFileSync(file,"utf8");
  text=text.replaceAll("xwelioClientToken","xwelio_customer_token");
  if(file.endsWith(".html")){
    text=text.replaceAll('href="/#services"','href="services.html"')
      .replaceAll('href="/#professionnels"','href="partenaires.html"')
      .replaceAll('href="/#fonctionnement"','href="index.html#accueil"');
    // Decode only Cloudflare's public email obfuscation, never credentials.
    text=text.replace(/href="\/cdn-cgi\/l\/email-protection#([a-f0-9]+)"/gi,(_,h)=>'href="mailto:'+decodeEmail(h)+'"')
      .replace(/<span class="__cf_email__" data-cfemail="([a-f0-9]+)">[\s\S]*?<\/span>/gi,(_,h)=>decodeEmail(h))
      .replace(/<script[^>]*src="\/cdn-cgi\/scripts\/[^"]*email-decode[^"]*"[^>]*><\/script>/gi,"");
    if(!/<link\b[^>]*href=["'][^"']*styles\.css(?:\?[^"']*)?["']/i.test(text)){
      const sharedStyles='<link rel="stylesheet" href="styles.css">';
      text=/<style\b/i.test(text)?text.replace(/<style\b/i,sharedStyles+"<style"):text.replace(/<\/head>/i,sharedStyles+"</head>");
    }
    text=text.replace("</head>",'<meta name="referrer" content="no-referrer"><script src="session-compat.js"></script></head>');
    const header=/<header\b[^>]*>[\s\S]*?<\/header>/i;
    const footer=/<footer\b[^>]*>[\s\S]*?<\/footer>/i;
    text=header.test(text)?text.replace(header,sharedHeader):text.replace(/<body\b[^>]*>/i,match=>match+sharedHeader);
    text=footer.test(text)?text.replace(footer,sharedFooter):text.replace(/<\/body>/i,sharedFooter+"</body>");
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
