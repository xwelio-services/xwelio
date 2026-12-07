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
// Keep the repository homepage's request form available rather than deleting it.
copy("index.html","demande-service.html");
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
      .replaceAll('href="/#fonctionnement"','href="demande-service.html#fonctionnement"');
    // Decode only Cloudflare's public email obfuscation, never credentials.
    text=text.replace(/href="\/cdn-cgi\/l\/email-protection#([a-f0-9]+)"/gi,(_,h)=>'href="mailto:'+decodeEmail(h)+'"')
      .replace(/<span class="__cf_email__" data-cfemail="([a-f0-9]+)">[\s\S]*?<\/span>/gi,(_,h)=>decodeEmail(h))
      .replace(/<script[^>]*src="\/cdn-cgi\/scripts\/[^"]*email-decode[^"]*"[^>]*><\/script>/gi,"");
    text=text.replace("</head>",'<meta name="referrer" content="no-referrer"><script src="session-compat.js"></script></head>');
    if(path.basename(file)==="index.html")text=text.replace('</nav>','<a href="demande-service.html">Faire une demande</a></nav>');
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
