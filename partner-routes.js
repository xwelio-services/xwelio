const uid=()=>crypto.randomUUID();
const clean=(v,n=2000)=>v==null?"":String(v).trim().slice(0,n);
const esc=s=>clean(s,10000).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const json=(d,s=200,o="")=>new Response(JSON.stringify(d),{status:s,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","Access-Control-Allow-Origin":o||"https://xwelio-services.pages.dev","Access-Control-Allow-Headers":"Content-Type, Authorization","Access-Control-Allow-Methods":"GET, POST, PATCH, OPTIONS","Vary":"Origin"}});
const sha=async s=>{const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");};
const token=()=>[...crypto.getRandomValues(new Uint8Array(32))].map(x=>x.toString(16).padStart(2,"0")).join("");
async function passwordHash(password,saltHex){
 const salt=saltHex?Uint8Array.from(saltHex.match(/.{2}/g).map(x=>parseInt(x,16))):crypto.getRandomValues(new Uint8Array(16));
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]);
 const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt,iterations:210000,hash:"SHA-256"},key,256);
 return {salt:[...salt].map(x=>x.toString(16).padStart(2,"0")).join(""),hash:[...new Uint8Array(bits)].map(x=>x.toString(16).padStart(2,"0")).join("")};
}

async function verifyClientPassword(password,saltHex,expectedHash){
 if(!saltHex||!expectedHash||!/^(?:[0-9a-f]{2})+$/i.test(saltHex)||!/^[0-9a-f]{64}$/i.test(expectedHash))return false;
 const salt=Uint8Array.from(saltHex.match(/.{2}/g).map(x=>parseInt(x,16)));
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]);
 for(const iterations of [210000,100000]){
  const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt,iterations,hash:"SHA-256"},key,256);
  const actual=[...new Uint8Array(bits)].map(x=>x.toString(16).padStart(2,"0")).join("");
  if(actual===expectedHash.toLowerCase())return true;
 }
 return false;
}
async function mailTo(env,to,subject,html){
 if(!env.RESEND_API_KEY||!env.RESEND_FROM)return false;
 const r=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+env.RESEND_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({from:env.RESEND_FROM,to:[to],subject,html})});
 if(!r.ok){console.error("Resend partner email",await r.text());return false;}return true;
}
async function partnerFor(req,env){
 const t=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");if(!t)return null;
 return env.DB.prepare(`SELECT a.id,a.email,a.provider_id,a.application_id,p.full_name,p.business_name,p.phone,p.category,p.specialty,p.city,p.district,p.description,
 app.rccm,app.ifu,app.business_address,app.categories_json,app.category_details_json
 FROM partner_sessions s JOIN partner_accounts a ON a.id=s.partner_id JOIN providers p ON p.id=a.provider_id
 JOIN provider_applications app ON app.id=a.application_id
 WHERE s.token_hash=? AND s.expires_at>CURRENT_TIMESTAMP AND a.is_active=1 AND p.status='approved' LIMIT 1`).bind(await sha(t)).first();
}
function admin(req,env){return Boolean(env.ADMIN_TOKEN)&&req.headers.get("Authorization")===`Bearer ${env.ADMIN_TOKEN}`;}
export async function handlePartnerRoute(request,env,url,origin){
 const path=url.pathname,method=request.method,DB=env.DB;
 if(path==="/api/partners/apply"&&method==="POST"){
  if(!env.MEDIA_BUCKET)return json({error:"Le stockage R2 MEDIA_BUCKET n'est pas connecté."},503,origin);
  const form=await request.formData();
  const full=clean(form.get("full_name"),160),business=clean(form.get("business_name"),160),email=clean(form.get("email"),180).toLowerCase(),phone=clean(form.get("phone"),50),address=clean(form.get("business_address"),300),city=clean(form.get("city"),100),district=clean(form.get("district")||form.get("coverage_areas"),500),rccm=clean(form.get("rccm"),100),ifu=clean(form.get("ifu"),100),category=clean(form.get("category"),120),specialty=clean(form.get("specialty"),160),description=clean(form.get("description"),4000);
  if(!full||!business||!email||!/^\S+@\S+\.\S+$/.test(email)||!phone||!address||!city||!district||!rccm||!category||!specialty||!description)return json({error:"Veuillez renseigner tous les champs obligatoires : entreprise, contact, e-mail, téléphone, adresse, commune, zone, RCCM, catégorie, spécialité et présentation."},400,origin);
  const categories=clean(form.get("categories_json"),6000)||JSON.stringify([category]);
  const categoryDetails=clean(form.get("category_details_json"),12000)||"{}";
  const files=form.getAll("files").filter(x=>x&&typeof x==="object"&&"arrayBuffer" in x&&x.size>0);
  if(files.length>10)return json({error:"Maximum 10 fichiers par candidature."},400,origin);
  const allowed=new Set(["image/jpeg","image/png","image/webp","application/pdf"]);
  if(files.some(f=>!allowed.has(f.type)||f.size>8*1024*1024))return json({error:"Formats acceptés : JPG, PNG, WEBP et PDF. Taille maximale : 8 Mo par fichier."},400,origin);
  const exists=await DB.prepare("SELECT id FROM provider_applications WHERE lower(email)=lower(?) AND status IN ('pending','under_review','approved') LIMIT 1").bind(email).first();
  if(exists)return json({error:"Une candidature existe déjà pour cette adresse e-mail."},409,origin);
  const id=uid(),media=[];
  try{
   for(const f of files){const key="partner-applications/"+id+"/"+uid()+"-"+clean(f.name,100).replace(/[^a-zA-Z0-9._-]/g,"_");await env.MEDIA_BUCKET.put(key,f.stream(),{httpMetadata:{contentType:f.type}});media.push({key,name:clean(f.name,120),type:f.type,size:f.size});}
   await DB.prepare(`INSERT INTO provider_applications
   (id,full_name,business_name,phone,email,category,specialty,city,district,description,status,rccm,business_address,ifu,categories_json,category_details_json,media_json)
   VALUES(?,?,?,?,?,?,?,?,?,?,'pending',?,?,?,?,?,?)`).bind(id,full,business,phone,email,category,specialty,city,district,description,rccm,address,ifu||null,categories,categoryDetails,JSON.stringify(media)).run();
  }catch(e){for(const f of media){try{await env.MEDIA_BUCKET.delete(f.key)}catch{}}throw e;}
  const notified=await mailTo(env,env.NOTIFY_EMAIL||"xwelio.services@gmail.com","Nouvelle candidature partenaire — "+business,`<h2>Nouvelle candidature partenaire</h2><p>${esc(business)} — ${esc(full)}</p><p>${esc(email)} · ${esc(phone)}</p><p>RCCM : ${esc(rccm)} · IFU : ${esc(ifu||"Non renseigné")}</p><p>Adresse : ${esc(address)}, ${esc(city)}</p><p>Catégorie : ${esc(category)} / ${esc(specialty)}</p><p>Pièces jointes : ${media.length}</p><p>Référence : ${id}</p>`);
  return json({success:true,id,application_id:id,email_sent:notified,message:"Candidature enregistrée. Elle sera examinée par l'administration."},201,origin);
 }
 if(path==="/api/partners/activate"&&method==="POST"){
  const b=await request.json().catch(()=>null),raw=clean(b?.token,200),password=String(b?.password||"");
  if(!raw||password.length<10)return json({error:"Lien invalide ou mot de passe trop court (10 caractères minimum)."},400,origin);
  const row=await DB.prepare(`SELECT t.id token_id,t.partner_id FROM partner_activation_tokens t JOIN partner_accounts a ON a.id=t.partner_id WHERE t.token_hash=? AND t.used_at IS NULL AND t.expires_at>CURRENT_TIMESTAMP AND a.is_active=0 LIMIT 1`).bind(await sha(raw)).first();
  if(!row)return json({error:"Ce lien d'activation est expiré ou déjà utilisé. Contactez XWELIO."},410,origin);
  const p=await passwordHash(password);
  await DB.batch([
   DB.prepare("UPDATE partner_accounts SET password_salt=?,password_hash=?,is_active=1,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(p.salt,p.hash,row.partner_id),
   DB.prepare("UPDATE partner_activation_tokens SET used_at=CURRENT_TIMESTAMP WHERE id=?").bind(row.token_id)
  ]);
  return json({success:true,message:"Compte partenaire activé."},200,origin);
 }
 if(path==="/api/partners/login"&&method==="POST"){
  const b=await request.json().catch(()=>null),email=clean(b?.email,180).toLowerCase(),password=String(b?.password||"");
  const a=await DB.prepare("SELECT id,password_salt,password_hash,is_active FROM partner_accounts WHERE lower(email)=lower(?) LIMIT 1").bind(email).first();
  if(!a||!a.is_active||!a.password_salt||!a.password_hash)return json({error:"Identifiants incorrects ou compte non activé."},401,origin);
  const p=await passwordHash(password,a.password_salt);if(p.hash!==a.password_hash)return json({error:"Identifiants incorrects."},401,origin);
  const raw=token();
  const expires=await DB.prepare("SELECT datetime('now','+30 days') AS expires_at").first();
  await DB.prepare("INSERT INTO partner_sessions (id,partner_id,token_hash,expires_at) VALUES(?,?,?,?)").bind(uid(),a.id,await sha(raw),expires.expires_at).run();
  return json({success:true,token:raw,expires_at:expires.expires_at},200,origin);
 }
 if(path==="/api/partners/me"&&method==="GET"){
  const p=await partnerFor(request,env);if(!p)return json({error:"Session invalide. Reconnectez-vous."},401,origin);
  return json({partner:p},200,origin);
 }
 if(path==="/api/partners/requests"&&method==="GET"){
  const p=await partnerFor(request,env);if(!p)return json({error:"Session invalide."},401,origin);
  const r=await DB.prepare("SELECT id,reference,customer_name,phone,category,specialty,description,city,district,status,amount_xof,commission_xof,partner_status,payment_status,created_at FROM service_requests WHERE provider_id=? ORDER BY created_at DESC LIMIT 200").bind(p.provider_id).all();
  return json({requests:r.results||[]},200,origin);
 }
 if(path.startsWith("/api/partners/requests/")&&method==="PATCH"){
  const p=await partnerFor(request,env);if(!p)return json({error:"Session invalide."},401,origin);
  const requestId=path.slice("/api/partners/requests/".length);if(!requestId||requestId.includes("/"))return json({error:"Route introuvable."},404,origin);
  const b=await request.json().catch(()=>null),status=clean(b?.status,30);
  if(!["accepted","in_progress","completed"].includes(status))return json({error:"Statut non autorisé."},400,origin);
  const row=await DB.prepare("SELECT id,amount_xof,commission_xof,status FROM service_requests WHERE id=? AND provider_id=?").bind(requestId,p.provider_id).first();
  if(!row)return json({error:"Demande introuvable ou non attribuée à votre compte."},404,origin);
  if(row.status==="completed" && status!=="completed")return json({error:"Une prestation terminée ne peut pas être rouverte."},409,origin);
  if(status==="completed"){
    if(!Number.isSafeInteger(Number(row.amount_xof))||Number(row.amount_xof)<=0)return json({error:"Le montant client manque sur cette réservation. Contactez l'administration."},409,origin);
    const gross=Number(row.amount_xof),commission=Number(row.commission_xof)||Math.round(gross*0.15),providerAmount=gross-commission;
    await DB.batch([
      DB.prepare("UPDATE service_requests SET status='completed',partner_status='completed',commission_xof=?,completed_at=COALESCE(completed_at,CURRENT_TIMESTAMP),updated_at=CURRENT_TIMESTAMP WHERE id=? AND provider_id=?").bind(commission,requestId,p.provider_id),
      DB.prepare("INSERT OR IGNORE INTO provider_commissions (id,service_request_id,provider_id,gross_amount_fcfa,commission_rate,commission_amount_fcfa,provider_net_amount_fcfa,service_status,payment_status,commission_status,completed_at,updated_at) VALUES(?,?,?,?,15,?,?, 'completed','unpaid','due',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)").bind(uid(),requestId,p.provider_id,gross,commission,providerAmount)
    ]);
    return json({success:true,status,commission_xof:commission,provider_amount_xof:providerAmount,commission_status:"due"},200,origin);
  }
  const acceptedAt=status==="accepted"?"accepted_at=COALESCE(accepted_at,CURRENT_TIMESTAMP),":"";
  const r=await DB.prepare("UPDATE service_requests SET status=?,partner_status=?, "+acceptedAt+" updated_at=CURRENT_TIMESTAMP WHERE id=? AND provider_id=?").bind(status,status,requestId,p.provider_id).run();
  if(!r.meta?.changes)return json({error:"Impossible de mettre à jour cette demande."},409,origin);
  return json({success:true,status},200,origin);
 }
 if(path==="/api/partners/logout"&&method==="POST"){
  const t=(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");if(t)await DB.prepare("DELETE FROM partner_sessions WHERE token_hash=?").bind(await sha(t)).run();
  return json({success:true},200,origin);
 }

 if(path==="/api/clients/register"&&method==="POST"){
  const b=await request.json().catch(()=>null),name=clean(b?.full_name,160),email=clean(b?.email,180).toLowerCase(),phone=clean(b?.phone,50),password=String(b?.password||"");
  if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!phone||password.length<10)return json({error:"Renseignez tous les champs et choisissez un mot de passe de 10 caractères minimum."},400,origin);
  const exists=await DB.prepare("SELECT id FROM customer_accounts WHERE lower(email)=lower(?) UNION ALL SELECT id FROM client_accounts WHERE lower(email)=lower(?) LIMIT 1").bind(email,email).first();
  if(exists)return json({error:"Un compte existe déjà avec cette adresse e-mail. Connectez-vous."},409,origin);
  const id=uid(),p=await passwordHash(password),raw=token(),expires=await DB.prepare("SELECT datetime('now','+30 days') AS expires_at").first();
  await DB.prepare("INSERT INTO customer_accounts (id,full_name,email,phone,password_salt,password_hash,is_active,created_at,updated_at) VALUES(?,?,?,?,?,?,1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)").bind(id,name,email,phone,p.salt,p.hash).run();
  await DB.prepare("INSERT INTO customer_sessions (id,customer_id,token_hash,expires_at,created_at) VALUES(?,?,?, ?,CURRENT_TIMESTAMP)").bind(uid(),id,await sha(raw),expires.expires_at).run();
  return json({success:true,token:raw,client:{id,full_name:name,email,phone}},201,origin);
 }
 if(path==="/api/clients/login"&&method==="POST"){
  const b=await request.json().catch(()=>null),email=clean(b?.email,180).toLowerCase(),password=String(b?.password||"");
  if(!email||!password)return json({error:"Saisissez votre adresse e-mail et votre mot de passe."},400,origin);
  let a=await DB.prepare("SELECT id,full_name,email,phone,password_salt,password_hash,is_active,'customer' AS account_source FROM customer_accounts WHERE lower(email)=lower(?) LIMIT 1").bind(email).first();
  if(a && Number(a.is_active)!==1)a=null;
  if(!a)a=await DB.prepare("SELECT id,full_name,email,phone,password_salt,password_hash,1 AS is_active,'client' AS account_source FROM client_accounts WHERE lower(email)=lower(?) LIMIT 1").bind(email).first();
  if(!a||!await verifyClientPassword(password,a.password_salt,a.password_hash))return json({error:"Adresse e-mail ou mot de passe incorrect."},401,origin);
  const raw=token(),expires=await DB.prepare("SELECT datetime('now','+30 days') AS expires_at").first(),tokenHash=await sha(raw);
  if(a.account_source==="customer"){
   await DB.prepare("INSERT INTO customer_sessions (id,customer_id,token_hash,expires_at,created_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP)").bind(uid(),a.id,tokenHash,expires.expires_at).run();
  }else{
   await DB.prepare("INSERT INTO client_sessions (id,client_id,token_hash,expires_at,created_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP)").bind(uid(),a.id,tokenHash,expires.expires_at).run();
  }
  return json({success:true,token:raw,client:{id:a.id,full_name:a.full_name,email:a.email,phone:a.phone}},200,origin);
 }
 if(path==="/api/clients/me"&&method==="GET"){
  const t=(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
  let c=t?await DB.prepare("SELECT c.id,c.full_name,c.email,c.phone FROM customer_sessions s JOIN customer_accounts c ON c.id=s.customer_id WHERE s.token_hash=? AND s.expires_at>CURRENT_TIMESTAMP AND c.is_active=1 LIMIT 1").bind(await sha(t)).first():null;
  if(!c&&t)c=await DB.prepare("SELECT c.id,c.full_name,c.email,c.phone FROM client_sessions s JOIN client_accounts c ON c.id=s.client_id WHERE s.token_hash=? AND s.expires_at>CURRENT_TIMESTAMP LIMIT 1").bind(await sha(t)).first();
  if(!c)return json({error:"Session client invalide. Reconnectez-vous."},401,origin);
  return json({client:c},200,origin);
 }
 if(path==="/api/clients/requests"&&method==="GET"){
  const t=(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
  let c=t?await DB.prepare("SELECT c.id,c.email FROM customer_sessions s JOIN customer_accounts c ON c.id=s.customer_id WHERE s.token_hash=? AND s.expires_at>CURRENT_TIMESTAMP AND c.is_active=1 LIMIT 1").bind(await sha(t)).first():null;
  if(!c&&t)c=await DB.prepare("SELECT c.id,c.email FROM client_sessions s JOIN client_accounts c ON c.id=s.client_id WHERE s.token_hash=? AND s.expires_at>CURRENT_TIMESTAMP LIMIT 1").bind(await sha(t)).first();
  if(!c)return json({error:"Session client invalide."},401,origin);
  const r=await DB.prepare("SELECT s.id,s.reference,s.customer_name,s.phone,s.category,s.specialty,s.description,s.city,s.district,s.provider_id,s.status,s.amount_xof,s.commission_xof,s.partner_status,s.payment_status,s.payment_method,s.created_at,COALESCE(p.business_name,p.full_name) AS provider_name FROM service_requests s LEFT JOIN providers p ON p.id=s.provider_id WHERE s.customer_id=? OR lower(s.customer_email)=lower(?) ORDER BY s.created_at DESC LIMIT 200").bind(c.id,c.email).all();
  return json({requests:r.results||[]},200,origin);
 }
 if(path==="/api/clients/logout"&&method==="POST"){
  const t=(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
  if(t){const h=await sha(t);await DB.prepare("DELETE FROM customer_sessions WHERE token_hash=?").bind(h).run();await DB.prepare("DELETE FROM client_sessions WHERE token_hash=?").bind(h).run();}
  return json({success:true},200,origin);
 }
 if(path.startsWith("/api/admin/")){
  if(!admin(request,env))return json({error:"Accès refusé"},401,origin);
  const fileMatch=path.match(/^\/api\/admin\/applications\/([^/]+)\/files\/([0-9]+)$/);
  if(fileMatch&&method==="GET"){
   const app=await DB.prepare("SELECT media_json FROM provider_applications WHERE id=?").bind(fileMatch[1]).first();if(!app)return json({error:"Candidature introuvable."},404,origin);
   let list=[];try{list=JSON.parse(app.media_json||"[]")}catch{}
   const f=list[Number(fileMatch[2])];if(!f)return json({error:"Fichier introuvable."},404,origin);
   const obj=await env.MEDIA_BUCKET.get(f.key);if(!obj)return json({error:"Fichier absent du stockage."},404,origin);
   return new Response(obj.body,{headers:{"Content-Type":f.type||"application/octet-stream","Content-Disposition":`inline; filename="${(f.name||"document").replace(/["\r\n]/g,"_")}"`,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Access-Control-Allow-Origin":origin||"https://xwelio-services.pages.dev","Access-Control-Allow-Headers":"Authorization, Content-Type","Vary":"Origin"}});
  }
  const match=path.match(/^\/api\/admin\/applications\/([^/]+)\/(approve|reject)$/);
  if(match&&method==="POST"){
   const app=await DB.prepare("SELECT * FROM provider_applications WHERE id=?").bind(match[1]).first();if(!app)return json({error:"Candidature introuvable."},404,origin);
   if(match[2]==="reject"){
    const b=await request.json().catch(()=>({})),reason=clean(b?.reason,1000);if(!reason)return json({error:"Le motif du refus est obligatoire."},400,origin);
    await DB.prepare("UPDATE provider_applications SET status='rejected' WHERE id=?").bind(app.id).run();
    await mailTo(env,app.email,"Décision concernant votre candidature XWELIO",`<p>Bonjour ${esc(app.full_name)},</p><p>Votre candidature n'a pas été retenue pour le moment.</p><p>Motif : ${esc(reason)}</p>`);
    return json({success:true,status:"rejected",reason},200,origin);
   }
   if(app.status==="approved"){
    const existing=await DB.prepare("SELECT id FROM partner_accounts WHERE application_id=?").bind(app.id).first();
    if(existing){
     const raw=token();
     await DB.prepare("UPDATE partner_activation_tokens SET expires_at=datetime('now','-1 second') WHERE partner_id=? AND used_at IS NULL").bind(existing.id).run();
     await DB.prepare("INSERT INTO partner_activation_tokens (id,partner_id,token_hash,expires_at) VALUES(?,?,?,datetime('now','+24 hours'))").bind(uid(),existing.id,await sha(raw)).run();
     const link="https://xwelio.bj/activation-partenaire.html?token="+encodeURIComponent(raw);
     const sent=await mailTo(env,app.email,"Nouveau lien d'activation XWELIO",`<p>Bonjour ${esc(app.full_name)},</p><p>Votre candidature est approuvée. Activez votre compte :</p><p><a href="${link}">Activer mon compte partenaire</a></p><p>Ce lien expire dans 24 heures et ne peut être utilisé qu'une fois.</p>`);
     return json({success:true,status:"approved",partner_id:existing.id,activation_email_sent:sent,message:sent?"Nouveau lien envoyé.":"L'envoi a échoué. Vérifiez la configuration e-mail puis réessayez."},200,origin);
    }
   }
   const providerId=uid(),partnerId=uid(),raw=token(),courier=/livraison|livreur|coursier|course/i.test(app.category+" "+app.specialty);
   await DB.prepare(`INSERT INTO providers (id,full_name,business_name,phone,email,category,specialty,description,city,district,status,provider_type,is_available_for_delivery)
    VALUES(?,?,?,?,?,?,?,?,?,?,'approved',?,0)`).bind(providerId,app.full_name,app.business_name,app.phone,app.email,app.category,app.specialty,app.description,app.city,app.district,courier?"courier":"professional").run();
   await DB.prepare("INSERT INTO partner_accounts (id,application_id,provider_id,email,is_active) VALUES(?,?,?,?,0)").bind(partnerId,app.id,providerId,app.email.toLowerCase()).run();
   await DB.prepare("INSERT INTO partner_activation_tokens (id,partner_id,token_hash,expires_at) VALUES(?,?,?,datetime('now','+24 hours'))").bind(uid(),partnerId,await sha(raw)).run();
   await DB.prepare("UPDATE provider_applications SET status='approved' WHERE id=?").bind(app.id).run();
   const link="https://xwelio.bj/activation-partenaire.html?token="+encodeURIComponent(raw);
   const sent=await mailTo(env,app.email,"Activez votre espace partenaire XWELIO",`<p>Bonjour ${esc(app.full_name)},</p><p>Votre candidature a été approuvée. Activez votre compte en créant votre mot de passe :</p><p><a href="${link}">Activer mon compte partenaire</a></p><p>Ce lien est valable 24 heures et ne peut être utilisé qu'une fois.</p>`);
   return json({success:true,status:"approved",provider_id:providerId,partner_id:partnerId,activation_email_sent:sent,message:sent?"Partenaire validé. Le lien d'activation a été envoyé.":"Partenaire validé, mais l'e-mail d'activation n'a pas pu être envoyé."},200,origin);
  }
  const statusMatch=path.match(/^\/api\/admin\/providers\/([^/]+)\/(suspend|reactivate)$/);
  if(statusMatch&&method==="PATCH"){
   const status=statusMatch[2]==="suspend"?"suspended":"approved";
   const r=await DB.prepare("UPDATE providers SET status=? WHERE id=?").bind(status,statusMatch[1]).run();
   await DB.prepare("UPDATE partner_accounts SET is_active=? WHERE provider_id=?").bind(status==="approved"?1:0,statusMatch[1]).run();
   return json({success:true,status,changes:r.meta?.changes||0},200,origin);
  }
 }
 return null;
}
