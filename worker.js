import { notifyAdmins, pushPublicKey, saveSubscription, sendPushToSubscription } from "./admin-push.js";
import { EMAIL_LOGO_PNG_BASE64 } from "./email-logo.js";
import { handleDirectoryQuotes, autoSendQuotes, listingImageUrl } from "./directory-quotes.js";
import { bytesToBase64Url, extractRegistrationCredential, verifyAssertion, webAuthnChallengeFromClientData } from "./webauthn.js";
function validSchedule(date,time){
 if(date&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))return false;
 return !time||(/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)&&Boolean(date));
}
function emailPlainText(html){
 const decode=text=>text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(all,entity)=>{
  const name=entity.toLowerCase();
  if(name[0]==="#"){
   const n=parseInt(name.startsWith("#x")?name.slice(2):name.slice(1),name.startsWith("#x")?16:10);
   return Number.isFinite(n)&&n>0&&n<=0x10ffff?String.fromCodePoint(n):all;
  }
  return {amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" "}[name]||all;
 });
 return decode(String(html)
  .replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,"")
  .replace(/<a\b[^>]*href\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a\s*>/gi,(_,quote,url,label)=>{
   const text=label.replace(/<[^>]*>/g,"").trim();
   return /^(?:https?:|mailto:|tel:)/i.test(url)?text+" ("+url+")":text;
  })
  .replace(/<img\b[^>]*>/gi,"")
  .replace(/<br\s*\/?>|<\/(?:p|div|tr|h[1-6]|li|ul|ol|table|section)>/gi,"\n")
  .replace(/<[^>]*>/g,""))
  .replace(/[ \t]+\n/g,"\n").replace(/\n[ \t]+/g,"\n").replace(/\n{3,}/g,"\n\n").trim();
}
async function sendTransactionalEmail(env,to,subject,html,idempotencyKey){
 if(!env.RESEND_API_KEY||!env.RESEND_FROM)return {sent:false,reason:"email_not_configured"};
 // Authentication and inbox placement are decided by Resend/mailbox providers,
 // not spoofable headers. Every existing email gets the same MIME/brand policy.
 // Nom d’expéditeur toujours « XWELIO SERVICES », quelle que soit la configuration.
 const senderAddress=String(env.RESEND_FROM).match(/<([^>]+)>/)?.[1]||String(env.RESEND_FROM).trim();
 const payload={
  from:"XWELIO SERVICES <"+senderAddress+">",to:[to],subject,html,text:emailPlainText(html),
  reply_to:env.RESEND_REPLY_TO||"contact@xwelio.bj",
  tags:[{name:"app",value:"xwelio"},{name:"stream",value:"transactional"}],
  attachments:[{filename:"xwelio-logo.png",content:EMAIL_LOGO_PNG_BASE64,content_type:"image/png",content_id:"xwelio-logo"}]
 };
 try{
   const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+env.RESEND_API_KEY,"Content-Type":"application/json",...(idempotencyKey?{"Idempotency-Key":idempotencyKey}:{})},body:JSON.stringify(payload)});
  if(!response.ok){console.error("Resend email rejected",response.status);return {sent:false,reason:"email_provider_error"};}
  // Accepted by the sending service, not proof of inbox delivery.
  return {sent:true};
 }catch{console.error("Resend network failure");return {sent:false,reason:"email_network_error"};}
}
function emailShell(content){
 // En-tête identique sur ordinateur, tablette et téléphone : logo toujours centré
 // (align + text-align + margin auto, compatible Gmail, Outlook et Apple Mail).
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"></head><body style="margin:0;padding:0;background:#f3f5f7;font-family:Arial,Helvetica,sans-serif;color:#24364a"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f3f5f7"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" align="center" style="max-width:620px;width:100%;margin:0 auto;background:#ffffff;border:1px solid #e2e8ee;border-radius:16px"><tr><td align="center" valign="middle" style="padding:26px 20px 22px;text-align:center;border-bottom:1px solid #e8edf1;background:#ffffff;border-radius:16px 16px 0 0"><img src="cid:xwelio-logo" alt="" width="240" align="center" style="display:block;margin:0 auto;width:240px;max-width:80%;height:auto;border:0;outline:none;text-decoration:none;color:#102b46;font-size:22px;font-weight:bold"></td></tr><tr><td align="left" style="padding:30px 28px;line-height:1.65;font-size:15px">${content}</td></tr><tr><td align="center" style="padding:22px 24px;text-align:center;background:#f7f9fa;border-top:1px solid #e8edf1;color:#526276;font-size:13px;line-height:1.8;border-radius:0 0 16px 16px"><strong>XWELIO SERVICES</strong><br>contact@xwelio.bj<br>+229 01 97 34 06 35<br>© 2026 XWELIO SERVICES · Bénin</td></tr></table></td></tr></table></body></html>`;
}
const {handlePartnerRoute,sendFulfillmentUpdateEmail} = (() => {
const uid=()=>crypto.randomUUID();
const clean=(v,n=2000)=>v==null?"":String(v).trim().slice(0,n);
const esc=s=>clean(s,10000).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const json=(d,s=200,o="")=>new Response(JSON.stringify(d),{status:s,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...cors(o)}});
const sha=async s=>{const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");};
const token=()=>[...crypto.getRandomValues(new Uint8Array(32))].map(x=>x.toString(16).padStart(2,"0")).join("");
async function passwordHash(password,saltHex){
 const salt=saltHex?Uint8Array.from(saltHex.match(/.{2}/g).map(x=>parseInt(x,16))):crypto.getRandomValues(new Uint8Array(16));
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]);
 const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt,iterations:100000,hash:"SHA-256"},key,256);
 return {salt:[...salt].map(x=>x.toString(16).padStart(2,"0")).join(""),hash:[...new Uint8Array(bits)].map(x=>x.toString(16).padStart(2,"0")).join("")};
}

async function verifyClientPassword(password,saltHex,expectedHash){
 if(!saltHex||!expectedHash||!/^(?:[0-9a-f]{2})+$/i.test(saltHex)||!/^[0-9a-f]{64}$/i.test(expectedHash))return false;
 const salt=Uint8Array.from(saltHex.match(/.{2}/g).map(x=>parseInt(x,16)));
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]);
 for(const iterations of [100000]){
  const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt,iterations,hash:"SHA-256"},key,256);
  const actual=[...new Uint8Array(bits)].map(x=>x.toString(16).padStart(2,"0")).join("");
  if(actual===expectedHash.toLowerCase())return true;
 }
 return false;
}
const publicClient=c=>({id:c.id,full_name:c.full_name,email:c.email,phone:c.phone,address:c.address||"",district:c.district||"",city:c.city||""});
async function clientFor(req,DB){
 const raw=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");if(!raw)return null;
 const h=await sha(raw);
 const modern=await DB.prepare("SELECT c.*,'customer' AS account_source FROM customer_sessions s JOIN customer_accounts c ON c.id=s.customer_id WHERE s.token_hash=? AND s.expires_at>CURRENT_TIMESTAMP AND c.is_active=1 LIMIT 1").bind(h).first();
 if(modern)return modern;
 const legacy=await DB.prepare("SELECT c.*,'client' AS account_source FROM client_sessions s JOIN client_accounts c ON c.id=s.client_id WHERE s.token_hash=? AND s.expires_at>CURRENT_TIMESTAMP LIMIT 1").bind(h).first();
 if(!legacy)return null;
 const promoted=await DB.prepare("SELECT *,'customer' AS account_source FROM customer_accounts WHERE id=? LIMIT 1").bind(legacy.id).first();
 return promoted?(Number(promoted.is_active)===1?promoted:null):legacy;
}
async function promoteClient(c,DB){
 if(c.account_source!=="client")return c;
 await DB.prepare("INSERT OR IGNORE INTO customer_accounts(id,full_name,email,phone,password_salt,password_hash) SELECT id,full_name,email,phone,password_salt,password_hash FROM client_accounts WHERE id=?").bind(c.id).run();
 const modern=await DB.prepare("SELECT *,'customer' AS account_source FROM customer_accounts WHERE id=? AND is_active=1").bind(c.id).first();
 return modern||null;
}
function brandedEmail(content){
 return emailShell(content);
}
async function mailTo(env,to,subject,html){
 return (await sendTransactionalEmail(env,to,subject,brandedEmail(html))).sent;
}
async function sendFulfillmentUpdateEmail(env,row,status){
 const updates={
  sent_to_provider:["Commande transmise au professionnel","Votre commande a été transmise au professionnel choisi. XWELIO SERVICES suit maintenant sa prise en charge."],
  accepted_by_provider:["Commande prise en charge","Le professionnel a pris en charge votre commande. XWELIO SERVICES suit la suite de la prestation."],
  in_progress:["Prestation en cours de traitement","Le professionnel a commencé le traitement de votre prestation."],
  confirmed_by_provider:["Prestation finalisée","Le professionnel a finalisé la prestation et XWELIO SERVICES a enregistré cette étape."]
 };
 const update=updates[status];if(!update)return {sent:false,admin_sent:false,reason:"unknown_fulfillment_state"};
 const service=[row.category,row.specialty].map(x=>clean(x,160)).filter((value,index,all)=>value&&all.findIndex(other=>other.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()===value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase())===index).join(" — ")||"Service XWELIO";
 const provider=row.requested_provider_name||row.provider_name||"Professionnel XWELIO SERVICES";
 const location=[row.district,row.city].filter(Boolean).map(x=>esc(clean(x,160))).join(", ")||"À confirmer";
 const amount=Number(row.final_payment_amount_xof||row.amount_xof),amountHtml=Number.isSafeInteger(amount)&&amount>0?`<p><strong>Montant confirmé :</strong> ${new Intl.NumberFormat("fr-FR").format(amount)} FCFA</p>`:"";
 const schedule=[row.requested_date,row.requested_time].filter(Boolean).join(" · ");
 const html=brandedEmail(`<h1 style="margin:0 0 14px;color:#102b46;font-size:22px">${esc(update[0])}</h1><p>Bonjour ${esc(row.customer_name||"")},</p><p>${esc(update[1])}</p><table role="presentation" width="100%" cellspacing="0" cellpadding="7" style="border-collapse:collapse;background:#f7f9fa"><tr><td><strong>Référence</strong></td><td>${esc(row.reference||row.id)}</td></tr><tr><td><strong>Service demandé</strong></td><td>${esc(service)}</td></tr><tr><td><strong>Prestataire</strong></td><td>${esc(provider)}</td></tr><tr><td><strong>Lieu</strong></td><td>${location}</td></tr>${schedule?`<tr><td><strong>Créneau demandé</strong></td><td>${esc(schedule)}</td></tr>`:""}</table>${amountHtml}<p>Consultez l’état à jour depuis votre espace client.</p><p><a href="https://xwelio.bj/connexion.html?espace=client&amp;page=requests">Ouvrir mes commandes</a></p>`);
 const subject=`${update[0]} — XWELIO SERVICES ${row.reference||row.id}`,adminEmail=String(env.NOTIFY_EMAIL||"xwelio.services@gmail.com").trim().toLowerCase();
 const clientResult=row.customer_email?await sendTransactionalEmail(env,row.customer_email,subject,html,await sha(`fulfillment:client:${row.id}:${status}`)):{sent:false,reason:"customer_email_missing"};
 const adminResult=adminEmail&&adminEmail!==String(row.customer_email||"").trim().toLowerCase()
  ?await sendTransactionalEmail(env,adminEmail,subject,html,await sha(`fulfillment:admin:${row.id}:${status}`))
  :{sent:adminEmail===String(row.customer_email||"").trim().toLowerCase(),reason:adminEmail?"same_recipient":"admin_email_missing"};
 return {sent:clientResult.sent,reason:clientResult.reason||null,admin_sent:adminResult.sent,admin_reason:adminResult.reason||null};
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
async function handlePartnerRoute(request,env,url,origin){
 const path=url.pathname,method=request.method,DB=env.DB;
 if(path==="/api/partners/apply"&&method==="POST"&&(request.headers.get("Content-Type")||"").includes("multipart/form-data")){
  if(!env.MEDIA_BUCKET)return json({error:"Le stockage R2 MEDIA_BUCKET n'est pas connecté."},503,origin);
  const form=await request.formData();
  const full=clean(form.get("full_name"),160),business=clean(form.get("business_name"),160),email=clean(form.get("email"),180).toLowerCase(),phone=clean(form.get("phone"),50),address=clean(form.get("business_address"),300),city=clean(form.get("city"),100),district=clean(form.get("district")||form.get("coverage_areas"),500),rccm=clean(form.get("rccm"),100),ifu=clean(form.get("ifu"),100),category=clean(form.get("category"),120),specialty=clean(form.get("specialty"),160),description=clean(form.get("description"),4000);
  if(!full||!business||!email||!/^\S+@\S+\.\S+$/.test(email)||!phone||!address||!city||!district||!rccm||!category||!specialty||!description)return json({error:"Veuillez renseigner tous les champs obligatoires : entreprise, contact, e-mail, téléphone, adresse, commune, zone, RCCM, catégorie, spécialité et présentation."},400,origin);
  const categories=clean(form.get("categories_json"),6000)||JSON.stringify([category]);
  const categoryDetails=clean(form.get("category_details_json"),12000)||"{}";
  try{if(!Array.isArray(JSON.parse(categories))||typeof JSON.parse(categoryDetails)!=="object"||JSON.parse(categoryDetails)===null)throw Error();}catch{return json({error:"Catégories ou détails de candidature invalides."},400,origin);}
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
  const notification=await sendMail(env,"Nouvelle candidature partenaire — "+business,`<h2>Nouvelle candidature partenaire</h2><p>${esc(business)} — ${esc(full)}</p><p>${esc(email)} · ${esc(phone)}</p><p>RCCM : ${esc(rccm)} · IFU : ${esc(ifu||"Non renseigné")}</p><p>Adresse : ${esc(address)}, ${esc(city)}</p><p>Catégorie : ${esc(category)} / ${esc(specialty)}</p><p>Pièces jointes : ${media.length}</p><p>Référence : ${id}</p>`);
  const notified=notification.sent;
  return json({success:true,id,application_id:id,email_sent:notified,message:"Candidature enregistrée. Elle sera examinée par l'administration."},201,origin);
 }
 if(path==="/api/partners/activate"&&method==="POST"){
  const b=await request.json().catch(()=>null),raw=clean(b?.token,200),password=String(b?.password||"");
  if(!raw||password.length<10)return json({error:"Lien invalide ou mot de passe trop court (10 caractères minimum)."},400,origin);
  const row=await DB.prepare(`SELECT t.id token_id,t.partner_id FROM partner_activation_tokens t JOIN partner_accounts a ON a.id=t.partner_id WHERE t.token_hash=? AND t.used_at IS NULL AND t.expires_at>CURRENT_TIMESTAMP AND a.is_active=0 LIMIT 1`).bind(await sha(raw)).first();
  if(!row)return json({error:"Ce lien d'activation est expiré ou déjà utilisé. Contactez XWELIO SERVICES."},410,origin);
  const p=await passwordHash(password);
  const activated=await DB.batch([
   DB.prepare("UPDATE partner_accounts SET password_salt=?,password_hash=?,is_active=1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND is_active=0 AND EXISTS (SELECT 1 FROM partner_activation_tokens WHERE id=? AND used_at IS NULL AND expires_at>CURRENT_TIMESTAMP)").bind(p.salt,p.hash,row.partner_id,row.token_id),
   DB.prepare("UPDATE partner_activation_tokens SET used_at=CURRENT_TIMESTAMP WHERE id=?").bind(row.token_id)
  ]);
  if(!activated[0].meta?.changes)return json({error:"Lien déjà utilisé ou expiré."},410,origin);
  return json({success:true,message:"Compte partenaire activé."},200,origin);
 }
 if(path==="/api/partners/login"&&method==="POST"){
  const b=await request.json().catch(()=>null),email=clean(b?.email,180).toLowerCase(),password=String(b?.password||"");
  const a=await DB.prepare("SELECT a.id,a.password_salt,a.password_hash,a.is_active FROM partner_accounts a JOIN providers p ON p.id=a.provider_id WHERE lower(a.email)=lower(?) AND p.status='approved' LIMIT 1").bind(email).first();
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
  const r=await DB.prepare("SELECT id,reference,customer_name,phone,category,specialty,description,city,district,status,amount_xof,final_payment_amount_xof,commission_xof,partner_status,payment_status,created_at FROM service_requests WHERE provider_id=? ORDER BY created_at DESC LIMIT 200").bind(p.provider_id).all();
  return json({requests:r.results||[]},200,origin);
 }
 if(path.startsWith("/api/partners/requests/")&&method==="PATCH"){
  const p=await partnerFor(request,env);if(!p)return json({error:"Session invalide."},401,origin);
  const requestId=path.slice("/api/partners/requests/".length);if(!requestId||requestId.includes("/"))return json({error:"Route introuvable."},404,origin);
  const b=await request.json().catch(()=>null),status=clean(b?.status,30);
  if(!["accepted","in_progress","completed"].includes(status))return json({error:"Statut non autorisé."},400,origin);
  const row=await DB.prepare(`SELECT s.*,COALESCE(p.business_name,p.full_name) AS provider_name FROM service_requests s
   LEFT JOIN providers p ON p.id=s.provider_id WHERE s.id=? AND s.provider_id=?`).bind(requestId,p.provider_id).first();
  if(!row)return json({error:"Demande introuvable ou non attribuée à votre compte."},404,origin);
  if(row.payment_status!=="paid")return json({error:"Le prestataire peut avancer la prestation uniquement après confirmation du paiement."},409,origin);
  if(row.status===status)return json({success:true,status},200,origin);
  const transitions={assigned:["accepted"],pending:["accepted"],accepted:["in_progress","completed"],in_progress:["completed"]};
  if(!transitions[row.status]?.includes(status))return json({error:"Transition de statut non autorisée."},409,origin);
  if(status==="completed"){
    const gross=Number(row.final_payment_amount_xof);
    if(!Number.isSafeInteger(gross)||gross<=0)return json({error:"Le tarif définitif doit être confirmé par l'administration avant de terminer."},409,origin);
    const commission=Math.round(gross*0.15),providerAmount=gross-commission;
    await DB.batch([
      DB.prepare("UPDATE service_requests SET status='completed',partner_status='completed',fulfillment_status='confirmed_by_provider',fulfillment_sent_at=COALESCE(fulfillment_sent_at,CURRENT_TIMESTAMP),fulfillment_accepted_at=COALESCE(fulfillment_accepted_at,CURRENT_TIMESTAMP),fulfillment_processing_at=COALESCE(fulfillment_processing_at,CURRENT_TIMESTAMP),fulfillment_confirmed_at=COALESCE(fulfillment_confirmed_at,CURRENT_TIMESTAMP),fulfillment_updated_at=CURRENT_TIMESTAMP,commission_xof=?,completed_at=COALESCE(completed_at,CURRENT_TIMESTAMP),updated_at=CURRENT_TIMESTAMP WHERE id=? AND provider_id=?").bind(commission,requestId,p.provider_id),
      DB.prepare("INSERT OR IGNORE INTO provider_commissions (id,service_request_id,provider_id,gross_amount_fcfa,commission_rate,commission_amount_fcfa,provider_net_amount_fcfa,service_status,payment_status,commission_status,completed_at,updated_at) VALUES(?,?,?,?,15,?,?, 'completed',?,'due',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)").bind(uid(),requestId,p.provider_id,gross,commission,providerAmount,row.payment_status||"unpaid")
    ]);
    const email=await sendFulfillmentUpdateEmail(env,row,"confirmed_by_provider");
    return json({success:true,status,fulfillment_status:"confirmed_by_provider",commission_xof:commission,provider_amount_xof:providerAmount,commission_status:"due",customer_email_sent:email.sent,admin_email_sent:email.admin_sent},200,origin);
  }
  const fulfillment=status==="accepted"?"accepted_by_provider":"in_progress",acceptedAt=status==="accepted"?"accepted_at=COALESCE(accepted_at,CURRENT_TIMESTAMP),fulfillment_sent_at=COALESCE(fulfillment_sent_at,CURRENT_TIMESTAMP),fulfillment_accepted_at=COALESCE(fulfillment_accepted_at,CURRENT_TIMESTAMP),":"fulfillment_processing_at=COALESCE(fulfillment_processing_at,CURRENT_TIMESTAMP),";
  const r=await DB.prepare(`UPDATE service_requests SET status=?,partner_status=?,fulfillment_status=?,${acceptedAt}fulfillment_updated_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=? AND provider_id=?`).bind(status,status,fulfillment,requestId,p.provider_id).run();
  if(!r.meta?.changes)return json({error:"Impossible de mettre à jour cette demande."},409,origin);
  const email=await sendFulfillmentUpdateEmail(env,row,fulfillment);
  return json({success:true,status,fulfillment_status:fulfillment,customer_email_sent:email.sent,admin_email_sent:email.admin_sent},200,origin);
 }
 if(path==="/api/partners/logout"&&method==="POST"){
  const t=(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");if(t)await DB.prepare("DELETE FROM partner_sessions WHERE token_hash=?").bind(await sha(t)).run();
  return json({success:true},200,origin);
 }

 if(path==="/api/clients/password-reset/request"&&method==="POST"){
  if(!env.RESEND_API_KEY||!env.RESEND_FROM)return json({error:"L’envoi d’e-mails n’est pas encore configuré. Contactez le support."},503,origin);
  const b=await request.json().catch(()=>null),email=clean(b?.email,180).toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return json({error:"Adresse e-mail invalide."},400,origin);
  const reply={success:true,message:"Si un compte actif correspond à cette adresse, vous recevrez un lien de réinitialisation. Consultez aussi vos courriers indésirables."};
  let c=await DB.prepare("SELECT *,'customer' AS account_source FROM customer_accounts WHERE lower(email)=lower(?)").bind(email).first();
  if(c&&Number(c.is_active)!==1)return json(reply,200,origin);
  if(!c)c=await DB.prepare("SELECT *,'client' AS account_source FROM client_accounts WHERE lower(email)=lower(?)").bind(email).first();
  if(!c)return json(reply,200,origin);
  c=await promoteClient(c,DB);if(!c)return json(reply,200,origin);
  const recent=await DB.prepare("SELECT COUNT(*) AS n,MAX(created_at) AS latest FROM customer_password_resets WHERE customer_id=? AND created_at>datetime('now','-1 hour')").bind(c.id).first();
  if(recent.n>=5||(recent.latest&&Date.now()-Date.parse(recent.latest.replace(" ","T")+"Z")<60000))return json(reply,200,origin);
  const raw=token(),id=uid(),link="https://xwelio.bj/connexion.html?espace=client&reset="+encodeURIComponent(raw);
  await DB.prepare("INSERT INTO customer_password_resets(id,customer_id,token_hash,expires_at) VALUES(?,?,?,datetime('now','+30 minutes'))").bind(id,c.id,await sha(raw)).run();
  const sent=await mailTo(env,c.email,"Réinitialisez votre mot de passe XWELIO SERVICES",`<p>Bonjour ${esc(c.full_name)},</p><p><a href="${esc(link)}">Choisir un nouveau mot de passe</a></p><p>Ce lien personnel expire dans 30 minutes et ne peut être utilisé qu’une fois. Si vous n’êtes pas à l’origine de cette demande, ignorez ce message.</p>`);
  if(!sent)await DB.prepare("UPDATE customer_password_resets SET used_at=CURRENT_TIMESTAMP WHERE id=?").bind(id).run();
  return json(reply,200,origin);
 }
 if(path==="/api/clients/password-reset/confirm"&&method==="POST"){
  const b=await request.json().catch(()=>null),raw=clean(b?.token,200),password=String(b?.password||"");
  if(!raw||password.length<10||password.length>1000)return json({error:"Lien valide et mot de passe de 10 caractères minimum requis."},400,origin);
  const r=await DB.prepare("SELECT r.id,r.customer_id FROM customer_password_resets r JOIN customer_accounts c ON c.id=r.customer_id WHERE r.token_hash=? AND r.used_at IS NULL AND r.expires_at>CURRENT_TIMESTAMP AND c.is_active=1").bind(await sha(raw)).first();
  if(!r)return json({error:"Ce lien est invalide, expiré ou déjà utilisé."},400,origin);
  const p=await passwordHash(password);
  const gate="EXISTS(SELECT 1 FROM customer_password_resets WHERE id=? AND used_at IS NULL AND expires_at>CURRENT_TIMESTAMP)";
  const changed=await DB.batch([
   DB.prepare("UPDATE customer_accounts SET password_salt=?,password_hash=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND is_active=1 AND "+gate).bind(p.salt,p.hash,r.customer_id,r.id),
   DB.prepare("UPDATE client_accounts SET password_salt=?,password_hash=? WHERE id=? AND "+gate).bind(p.salt,p.hash,r.customer_id,r.id),
   DB.prepare("DELETE FROM customer_sessions WHERE customer_id=? AND "+gate).bind(r.customer_id,r.id),
   DB.prepare("DELETE FROM client_sessions WHERE client_id=? AND "+gate).bind(r.customer_id,r.id),
   DB.prepare("UPDATE customer_password_resets SET used_at=CURRENT_TIMESTAMP WHERE customer_id=? AND used_at IS NULL AND "+gate).bind(r.customer_id,r.id)
  ]);
  if(!changed[0].meta?.changes)return json({error:"Ce lien est déjà utilisé ou expiré."},400,origin);
  return json({success:true,message:"Mot de passe modifié. Reconnectez-vous avec votre nouveau mot de passe."},200,origin);
 }
 if(path==="/api/clients/profile"&&(method==="POST"||method==="PATCH")){
  let c=await clientFor(request,DB);if(!c)return json({error:"Session client invalide."},401,origin);
  const b=await request.json().catch(()=>null),name=clean(b?.full_name,160),phone=clean(b?.phone,50);
  if(!name||!phone)return json({error:"Le nom et le téléphone sont obligatoires."},400,origin);
  c=await promoteClient(c,DB);if(!c)return json({error:"Le compte nécessite une vérification par le support."},409,origin);
  await DB.prepare("UPDATE customer_accounts SET full_name=?,phone=?,address=?,district=?,city=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND is_active=1").bind(name,phone,clean(b.address,300),clean(b.district,150),clean(b.city,100),c.id).run();
  c=await DB.prepare("SELECT * FROM customer_accounts WHERE id=?").bind(c.id).first();
  return json({success:true,client:publicClient(c),message:"Vos données personnelles ont été mises à jour."},200,origin);
 }
 const customerRequestMatch=path.match(/^\/api\/clients\/requests\/([^/]+)\/(update|cancel|support)$/);
 if(customerRequestMatch&&method==="POST"){
  const c=await clientFor(request,DB);if(!c)return json({error:"Session client invalide."},401,origin);
  const row=await DB.prepare("SELECT * FROM service_requests WHERE id=? AND customer_id=?").bind(customerRequestMatch[1],c.id).first();
  if(!row)return json({error:"Demande introuvable."},404,origin);
  const action=customerRequestMatch[2],b=await request.json().catch(()=>null);
  if(!b)return json({error:"Données invalides."},400,origin);
  if(action==="support"){
   const message=clean(b.message,4000);if(!message)return json({error:"Votre message est obligatoire."},400,origin);
   const sent=await mailTo(env,env.NOTIFY_EMAIL||"xwelio.services@gmail.com","Assistance demande "+(row.reference||row.id),`<p>Client : ${esc(c.full_name)} — ${esc(c.email)}</p><p>Demande : ${esc(row.reference||row.id)}</p><p>${esc(message).replace(/\n/g,"<br>")}</p>`);
   return sent?json({success:true,message:"Votre message a été transmis au support."},200,origin):json({error:"Le support n’a pas reçu ce message : l’envoi e-mail est indisponible. Réessayez ou contactez-nous par téléphone."},503,origin);
  }
  if(row.status!=="pending"||row.fedapay_transaction_id||row.payment_status==="creating"||row.payment_status==="paid")return json({error:"Cette demande n’est plus modifiable directement. Contactez le support."},409,origin);
  let result;
  const mutable="id=? AND customer_id=? AND status='pending' AND fedapay_transaction_id IS NULL AND coalesce(payment_status,'unpaid') NOT IN ('creating','paid')";
  if(action==="cancel"){
   result=await DB.prepare("UPDATE service_requests SET status='cancelled',partner_status='cancelled',cancellation_reason=?,updated_at=CURRENT_TIMESTAMP WHERE "+mutable).bind(clean(b.reason,1000)||"Annulée par le client",row.id,c.id).run();
  }else{
   const description=clean(b.description,2500),date=clean(b.requested_date,40),time=clean(b.requested_time,20);
   if(!description||!validSchedule(date,time))return json({error:"Description, date ou heure invalide."},400,origin);
   result=await DB.prepare("UPDATE service_requests SET description=?,requested_date=?,requested_time=?,updated_at=CURRENT_TIMESTAMP WHERE "+mutable).bind(description,date||null,time||null,row.id,c.id).run();
  }
  if(!result.meta?.changes)return json({error:"La demande a changé entre-temps. Actualisez la page."},409,origin);
  return json({success:true,message:action==="cancel"?"Votre demande a été annulée.":"Votre demande a été mise à jour."},200,origin);
 }
 if(path==="/api/clients/register"&&method==="POST"){
  const b=await request.json().catch(()=>null),name=clean(b?.full_name,160),email=clean(b?.email,180).toLowerCase(),phone=clean(b?.phone,50),password=String(b?.password||"");
  if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!phone||password.length<10)return json({error:"Renseignez tous les champs et choisissez un mot de passe de 10 caractères minimum."},400,origin);
  const exists=await DB.prepare("SELECT id FROM customer_accounts WHERE lower(email)=lower(?) UNION ALL SELECT id FROM client_accounts WHERE lower(email)=lower(?) LIMIT 1").bind(email,email).first();
  if(exists)return json({error:"Un compte existe déjà avec cette adresse e-mail. Connectez-vous."},409,origin);
  const id=uid(),p=await passwordHash(password),raw=token(),expires=await DB.prepare("SELECT datetime('now','+30 days') AS expires_at").first();
  await DB.prepare("INSERT INTO customer_accounts (id,full_name,email,phone,password_salt,password_hash,is_active,created_at,updated_at) VALUES(?,?,?,?,?,?,1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)").bind(id,name,email,phone,p.salt,p.hash).run();
  await DB.prepare("INSERT INTO customer_sessions (id,customer_id,token_hash,expires_at,created_at) VALUES(?,?,?, ?,CURRENT_TIMESTAMP)").bind(uid(),id,await sha(raw),expires.expires_at).run();
  const site="https://xwelio.bj";
  const welcomeHtml=`<h1 style="margin:0 0 16px;color:#102b46;font-size:25px">Votre compte est prêt</h1><p>Bonjour ${esc(name)},</p><p>Votre compte XWELIO SERVICES est créé. Connectez-vous pour accéder aux services et offres disponibles.</p><p style="text-align:center;margin:28px 0"><a href="${site}/connexion.html?espace=client&amp;source=welcome" style="display:inline-block;padding:15px 24px;background:#286348;color:#ffffff;text-decoration:none;border-radius:9px;font-weight:bold;letter-spacing:.3px">Accéder à mon compte</a></p>`;
  const welcomeEmailSent=await mailTo(env,email,"Bienvenue chez XWELIO SERVICES",welcomeHtml);
  return json({success:true,token:raw,client:{id,full_name:name,email,phone},welcome_email_sent:welcomeEmailSent},201,origin);
 }
 if(path==="/api/clients/login"&&method==="POST"){
  const b=await request.json().catch(()=>null),email=clean(b?.email,180).toLowerCase(),password=String(b?.password||"");
  if(!email||!password)return json({error:"Saisissez votre adresse e-mail et votre mot de passe."},400,origin);
  let a=await DB.prepare("SELECT id,full_name,email,phone,address,district,city,password_salt,password_hash,is_active,'customer' AS account_source FROM customer_accounts WHERE lower(email)=lower(?) LIMIT 1").bind(email).first();
  if(a && Number(a.is_active)!==1)return json({error:"Adresse e-mail ou mot de passe incorrect."},401,origin);
  if(!a)a=await DB.prepare("SELECT id,full_name,email,phone,password_salt,password_hash,1 AS is_active,'client' AS account_source FROM client_accounts WHERE lower(email)=lower(?) LIMIT 1").bind(email).first();
  if(!a||!await verifyClientPassword(password,a.password_salt,a.password_hash))return json({error:"Adresse e-mail ou mot de passe incorrect."},401,origin);
  const raw=token(),expires=await DB.prepare("SELECT datetime('now','+30 days') AS expires_at").first(),tokenHash=await sha(raw);
  if(a.account_source==="customer"){
   await DB.prepare("INSERT INTO customer_sessions (id,customer_id,token_hash,expires_at,created_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP)").bind(uid(),a.id,tokenHash,expires.expires_at).run();
  }else{
   await DB.prepare("INSERT INTO client_sessions (id,client_id,token_hash,expires_at,created_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP)").bind(uid(),a.id,tokenHash,expires.expires_at).run();
  }
  return json({success:true,token:raw,client:publicClient(a)},200,origin);
 }
 if(path==="/api/clients/me"&&method==="GET"){
  const c=await clientFor(request,DB);
  if(!c)return json({error:"Session client invalide. Reconnectez-vous."},401,origin);
  return json({client:publicClient(c)},200,origin);
 }
 if(path==="/api/clients/requests"&&method==="GET"){
  const c=await clientFor(request,DB);
  if(!c)return json({error:"Session client invalide."},401,origin);
     const r=await DB.prepare("SELECT s.id,s.reference,s.customer_name,s.phone,s.category,s.specialty,s.description,s.city,s.district,s.provider_id,s.requested_provider_id,s.requested_provider_kind,s.requested_provider_name,s.status,s.amount_xof,s.final_payment_amount_xof,s.commission_xof,s.partner_status,s.payment_status,s.fulfillment_status,s.fulfillment_sent_at,s.fulfillment_accepted_at,s.fulfillment_processing_at,s.fulfillment_confirmed_at,s.fulfillment_updated_at,CASE WHEN s.fedapay_transaction_id IS NULL THEN 0 ELSE 1 END AS payment_started,s.payment_method,s.created_at,s.requested_date,s.requested_time,s.cancellation_reason,COALESCE(p.business_name,p.full_name) AS provider_name FROM service_requests s LEFT JOIN providers p ON p.id=s.provider_id WHERE s.customer_id=? ORDER BY s.created_at DESC LIMIT 200").bind(c.id).all();
  return json({requests:r.results||[]},200,origin);
 }
 if(path==="/api/clients/logout"&&method==="POST"){
  const t=(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
  if(t){const h=await sha(t);await DB.prepare("DELETE FROM customer_sessions WHERE token_hash=?").bind(h).run();await DB.prepare("DELETE FROM client_sessions WHERE token_hash=?").bind(h).run();}
  return json({success:true},200,origin);
 }
   if(path==="/api/admin/magic-login"||path==="/api/admin/passkeys/status"||path==="/api/admin/passkeys/login/options"||path==="/api/admin/passkeys/login/verify")return null;
 if(path.startsWith("/api/admin/")){
   if(!await hasAdminAccess(request,env))return json({error:"Accès refusé"},401,origin);
  const fileMatch=path.match(/^\/api\/admin\/applications\/([^/]+)\/files\/([0-9]+)$/);
  if(fileMatch&&method==="GET"){
   const app=await DB.prepare("SELECT media_json FROM provider_applications WHERE id=?").bind(fileMatch[1]).first();if(!app)return json({error:"Candidature introuvable."},404,origin);
   let list=[];try{list=JSON.parse(app.media_json||"[]")}catch{}
   const f=list[Number(fileMatch[2])];if(!f)return json({error:"Fichier introuvable."},404,origin);
   if(!env.MEDIA_BUCKET)return json({error:"Stockage R2 indisponible."},503,origin);
   const obj=await env.MEDIA_BUCKET.get(f.key);if(!obj)return json({error:"Fichier absent du stockage."},404,origin);
   return new Response(obj.body,{headers:{"Content-Type":f.type||"application/octet-stream","Content-Disposition":"inline; filename*=UTF-8''"+encodeURIComponent(f.name||"document"),"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff",...cors(origin)}});
  }
   const applicationEditMatch=path.match(/^\/api\/admin\/applications\/([^/]+)$/);
   if(applicationEditMatch&&method==="PATCH"){
    const body=await request.json().catch(()=>null),id=decodeURIComponent(applicationEditMatch[1]),sets=[],args=[];
    const fields={full_name:160,business_name:160,phone:50,email:180,category:120,specialty:160,city:100,district:200,description:4000,business_address:300,rccm:100,ifu:100};
    for(const [key,max] of Object.entries(fields)){
     if(body?.[key]===undefined)continue;
     const value=clean(body[key],max);
     if(["full_name","phone","category","specialty","city"].includes(key)&&!value)return json({error:"Le nom, le téléphone, la catégorie, la spécialité et la ville sont obligatoires."},400,origin);
     if(key==="email"&&value&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))return json({error:"Adresse e-mail invalide."},400,origin);
     sets.push(key+"=?");args.push(value||null);
    }
    if(!sets.length)return json({error:"Aucune modification."},400,origin);
    const changed=await DB.prepare("UPDATE provider_applications SET "+sets.join(",")+" WHERE id=?").bind(...args,id).run();
    if(!changed.meta?.changes)return json({error:"Candidature introuvable."},404,origin);
    return json({success:true,changes:changed.meta.changes},200,origin);
   }
  const match=path.match(/^\/api\/admin\/applications\/([^/]+)\/(approve|reject)$/);
  if(match&&method==="POST"){
   const app=await DB.prepare("SELECT * FROM provider_applications WHERE id=?").bind(match[1]).first();if(!app)return json({error:"Candidature introuvable."},404,origin);
   if(match[2]==="reject"){
    if(app.status==="approved")return json({error:"Ce partenaire est déjà approuvé. Utilisez la suspension de son accès."},409,origin);
    const b=await request.json().catch(()=>({})),reason=clean(b?.reason,1000);if(!reason)return json({error:"Le motif du refus est obligatoire."},400,origin);
    await DB.prepare("UPDATE provider_applications SET status='rejected' WHERE id=?").bind(app.id).run();
    await mailTo(env,app.email,"Décision concernant votre candidature XWELIO SERVICES",`<p>Bonjour ${esc(app.full_name)},</p><p>Votre candidature n'a pas été retenue pour le moment.</p><p>Motif : ${esc(reason)}</p>`);
    return json({success:true,status:"rejected",reason},200,origin);
   }
   if(app.status==="approved"){
    const existing=await DB.prepare("SELECT id,is_active FROM partner_accounts WHERE application_id=?").bind(app.id).first();
    if(existing){
     if(existing.is_active)return json({success:true,status:"approved",message:"Le compte partenaire est déjà activé."},200,origin);
     const raw=token();
     await DB.prepare("UPDATE partner_activation_tokens SET expires_at=datetime('now','-1 second') WHERE partner_id=? AND used_at IS NULL").bind(existing.id).run();
     await DB.prepare("INSERT INTO partner_activation_tokens (id,partner_id,token_hash,expires_at) VALUES(?,?,?,datetime('now','+24 hours'))").bind(uid(),existing.id,await sha(raw)).run();
     const link="https://xwelio.bj/activation-partenaire.html?token="+encodeURIComponent(raw);
     const sent=await mailTo(env,app.email,"Nouveau lien d'activation XWELIO SERVICES",`<p>Bonjour ${esc(app.full_name)},</p><p>Votre candidature est approuvée. Activez votre compte :</p><p><a href="${link}">Activer mon compte partenaire</a></p><p>Ce lien expire dans 24 heures et ne peut être utilisé qu'une fois.</p>`);
     return json({success:true,status:"approved",partner_id:existing.id,activation_email_sent:sent,message:sent?"Nouveau lien envoyé.":"L'envoi a échoué. Vérifiez la configuration e-mail puis réessayez."},200,origin);
    }
   }
   if(!app.email||!/^\S+@\S+\.\S+$/.test(app.email))return json({error:"Une adresse e-mail valide est indispensable pour activer ce partenaire."},400,origin);
   const providerId=uid(),partnerId=uid(),raw=token(),courier=/livraison|livreur|coursier|course/i.test(app.category+" "+app.specialty);
   await DB.batch([
    DB.prepare(`INSERT INTO providers (id,full_name,business_name,phone,email,category,specialty,description,city,district,status,provider_type,is_available_for_delivery)
    VALUES(?,?,?,?,?,?,?,?,?,?,'approved',?,0)`).bind(providerId,app.full_name,app.business_name,app.phone,app.email,app.category,app.specialty,app.description,app.city,app.district,courier?"courier":"professional"),
    DB.prepare("INSERT INTO partner_accounts (id,application_id,provider_id,email,is_active) VALUES(?,?,?,?,0)").bind(partnerId,app.id,providerId,app.email.toLowerCase()),
    DB.prepare("INSERT INTO partner_activation_tokens (id,partner_id,token_hash,expires_at) VALUES(?,?,?,datetime('now','+24 hours'))").bind(uid(),partnerId,await sha(raw)),
    DB.prepare("UPDATE provider_applications SET status='approved' WHERE id=?").bind(app.id)
   ]);
   const link="https://xwelio.bj/activation-partenaire.html?token="+encodeURIComponent(raw);
   const sent=await mailTo(env,app.email,"Activez votre espace partenaire XWELIO SERVICES",`<p>Bonjour ${esc(app.full_name)},</p><p>Votre candidature a été approuvée. Activez votre compte en créant votre mot de passe :</p><p><a href="${link}">Activer mon compte partenaire</a></p><p>Ce lien est valable 24 heures et ne peut être utilisé qu'une fois.</p>`);
   return json({success:true,status:"approved",provider_id:providerId,partner_id:partnerId,activation_email_sent:sent,message:sent?"Partenaire validé. Le lien d'activation a été envoyé.":"Partenaire validé, mais l'e-mail d'activation n'a pas pu être envoyé."},200,origin);
  }
  const statusMatch=path.match(/^\/api\/admin\/providers\/([^/]+)\/(suspend|reactivate)$/);
  if(statusMatch&&method==="PATCH"){
   const status=statusMatch[2]==="suspend"?"suspended":"approved";
   const r=await DB.batch([
    DB.prepare("UPDATE providers SET status=? WHERE id=?").bind(status,statusMatch[1]),
    DB.prepare("DELETE FROM partner_sessions WHERE partner_id IN (SELECT id FROM partner_accounts WHERE provider_id=?)").bind(statusMatch[1])
   ]);
   if(!r[0].meta?.changes)return json({error:"Prestataire introuvable."},404,origin);
   return json({success:true,status,changes:r[0].meta.changes},200,origin);
  }
 }
 return null;
}

 return {handlePartnerRoute,sendFulfillmentUpdateEmail};
})();
export { handlePartnerRoute };

const ALLOWED_ORIGINS = [
  "https://xwelio-services.pages.dev",
  "https://xwelio.bj",
  "https://www.xwelio.bj"
];
const cors = origin => ({
  "Access-Control-Allow-Origin": (ALLOWED_ORIGINS.includes(origin) || /^https:\/\/[a-z0-9-]+\.xwelio-services\.pages\.dev$/.test(origin)) ? origin : ALLOWED_ORIGINS[0],
  "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Vary": "Origin"
});
const json = (data, status=200, origin="") => new Response(JSON.stringify(data), {
  status, headers: { ...cors(origin), "Content-Type":"application/json; charset=utf-8", "Cache-Control":"no-store" }
});
const clean = (v, max=2000) => v == null ? "" : String(v).trim().slice(0,max);
const uid = () => crypto.randomUUID();
const randomHex = (size=32) => [...crypto.getRandomValues(new Uint8Array(size))].map(x=>x.toString(16).padStart(2,"0")).join("");
const adminWebAuthnRpId="xwelio.bj",adminWebAuthnOrigin="https://xwelio.bj";
const newWebAuthnChallenge=()=>bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
const sqliteUtc = timestamp => new Date(timestamp).toISOString().slice(0,19).replace("T"," ");
async function sha(value) {
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
async function hasAdminAccess(request, env) {
  if(!env.ADMIN_TOKEN)return false;
  const token=(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
  if(!token)return false;
  if(token===env.ADMIN_TOKEN)return true;
  const session=await env.DB.prepare("SELECT 1 AS active FROM admin_sessions WHERE token_hash=? AND revoked_at IS NULL AND expires_at>CURRENT_TIMESTAMP LIMIT 1").bind(await sha(token)).first();
  return Boolean(session);
}
const norm = s => clean(s,200).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const delivery = s => /livraison|livreur|coursier|course/.test(norm(s));
const categoryAliases = {
"depannage":"depannage","depannage technique":"depannage","plomberie":"depannage","electricite":"depannage","climatisation":"depannage",
"livraison":"livraison","courses":"courses","nettoyage":"nettoyage","petits travaux":"petits travaux","assistance technique":"assistance technique",
"transport":"transport","appartements meubles":"appartements meubles","loisirs sorties":"loisirs sorties",
"restaurant":"restaurants","restaurants":"restaurants","restauration":"restaurants",
"bar":"bars lounges","bars lounges":"bars lounges","lounge":"bars lounges","rooftop":"bars lounges","maquis":"bars lounges",
"nightclub":"nightclubs","night club":"nightclubs","discotheque":"nightclubs","boite de nuit":"nightclubs",
"activite":"activites","activites":"activites","evenement":"evenements","evenements":"evenements",
"sorties famille":"sorties famille","beaute bien etre":"beaute bien etre"
};
function canonicalCategory(value) {
 const key=norm(value).replace(/[&_-]/g," ").replace(/\s+/g," ").trim();
 return categoryAliases[key] || key;
}
function directoryCategoryMatch(row, requested) {
 const wanted=canonicalCategory(requested);
 if(!wanted || wanted==="tous") return true;
 if(wanted==="loisirs sorties")return ["loisirs sorties","restaurants","bars lounges","nightclubs","activites","evenements","sorties famille"].includes(canonicalCategory(row.category));
 return canonicalCategory(row.category)===wanted;
}
function directoryZoneMatch(row, requested) {
 const words=norm(requested).replace(/[^a-z0-9]+/g," ").trim().split(/\s+/).filter(Boolean);
 const zone=norm([row.city,row.district,row.coverage_areas].filter(Boolean).join(" ")).replace(/[^a-z0-9]+/g," ");
 return words.every(word=>zone.split(/\s+/).includes(word));
}
async function readBody(req) { try { return await req.json(); } catch { return null; } }
function brandSystemEmail(content){
 return emailShell(content);
}
async function sendMail(env, subject, html) {
  // Chaque notification administrateur part aussi en notification push sur les appareils abonnés.
  const [mail]=await Promise.all([
    sendTransactionalEmail(env,env.NOTIFY_EMAIL || "xwelio.services@gmail.com",subject,brandSystemEmail(html)),
    notifyAdmins(env,subject,"Touchez pour ouvrir l’administration XWELIO SERVICES.")
  ]);
  return mail;
}
async function createPaymentLink(env,requestId){
 // Le lien ouvre d'abord le suivi de la demande ; le paiement reste une page dédiée.
 const token=randomHex(32);
 // Tolérant si la migration 0009 n'est pas appliquée : le suivi demandera une connexion.
 try{await env.DB.prepare("UPDATE service_requests SET payment_link_token_hash=? WHERE id=?").bind(await sha(token),requestId).run();}
 catch{return "https://xwelio.bj/demande-confirmee.html?request_id="+encodeURIComponent(requestId);}
  return "https://xwelio.bj/paiement.html?request_id="+encodeURIComponent(requestId)+"&access_token="+token;
}
function paymentReadyEmail(name,reference,amount,link){
 return "<h2 style=\"margin:0 0 14px;color:#102b46;font-size:22px\">Votre tarif définitif est confirmé</h2><p>Bonjour "+esc(name||"")+",</p><p>XWELIO SERVICES a confirmé la disponibilité et le tarif de votre prestation.</p><table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"margin:18px 0;border:1px solid #e8edf1;border-radius:12px\"><tr><td style=\"padding:14px 16px;color:#526276\">Référence</td><td align=\"right\" style=\"padding:14px 16px;font-weight:bold;color:#102b46\">"+esc(reference)+"</td></tr><tr><td style=\"padding:14px 16px;color:#526276;border-top:1px solid #e8edf1\">Montant à régler</td><td align=\"right\" style=\"padding:14px 16px;font-weight:bold;color:#102b46;font-size:18px;border-top:1px solid #e8edf1\">"+Number(amount).toLocaleString("fr-FR")+" FCFA</td></tr></table><p style=\"text-align:center;margin:26px 0\"><a href=\""+link+"\" style=\"display:inline-block;background:#102b46;color:#ffffff;text-decoration:none;font-weight:bold;padding:15px 30px;border-radius:10px\">Payer ma prestation</a></p><p style=\"font-size:13px;color:#526276\">Paiement par MTN MoMo, Moov Money ou carte bancaire, directement sur le site XWELIO SERVICES. Ce lien est personnel : ne le transférez pas.</p>";
}
function paymentConfirmationEmail(row){
 const method=({mtn:"MTN MoMo",mtn_open:"MTN MoMo",mtn_ci:"MTN MoMo",moov:"Moov Money",moov_tg:"Moov Money",sbin:"Celtiis Cash",celtiis:"Celtiis Cash",celtiis_cash:"Celtiis Cash",card:"Carte bancaire",visa:"Carte bancaire",mastercard:"Carte bancaire",bank_card:"Carte bancaire"})[String(row.payment_method||"").toLowerCase()]||"Paiement confirmé";
 const category=clean(row.category,120),specialty=clean(row.specialty,120);
 const service=category&&specialty&&norm(category)!==norm(specialty)?category+" — "+specialty:specialty||category||"Prestation";
 const rows=[["Référence",row.reference||row.id],["Prestation",service]];
 const establishment=clean(row.requested_provider_name||row.provider_name,180);
 if(establishment)rows.push(["Établissement choisi",establishment]);
 rows.push(["Moyen de paiement",method],["Montant réglé",Number(row.final_payment_amount_xof).toLocaleString("fr-FR")+" FCFA"]);
 const details=rows.map(([label,value],index)=>`<tr><td style="padding:12px 14px;${index?"border-top:1px solid #e8edf1;":""}color:#526276">${esc(label)}</td><td align="right" style="padding:12px 14px;${index?"border-top:1px solid #e8edf1;":""}font-weight:bold;color:#102b46">${esc(value)}</td></tr>`).join("");
 return "<h2 style=\"margin:0 0 14px;color:#102b46;font-size:22px\">Votre paiement est confirmé</h2><p>Bonjour "+esc(row.customer_name||"")+",</p><p>Nous confirmons la réception de votre paiement. Voici le détail de votre règlement :</p><table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"margin:18px 0;border:1px solid #e8edf1;border-radius:12px\">"+details+"</table><p>Votre demande est en cours de traitement par XWELIO SERVICES.</p>";
}
async function sendCustomerPaymentConfirmation(env,requestId){
 let row;
 try{
   row=await env.DB.prepare("SELECT s.id,s.reference,s.customer_name,s.customer_email,s.final_payment_amount_xof,s.payment_status,s.payment_confirmation_email_status,s.payment_method,s.category,s.specialty,s.requested_provider_name,COALESCE(p.business_name,p.full_name) AS provider_name FROM service_requests s LEFT JOIN providers p ON p.id=s.provider_id WHERE s.id=?").bind(requestId).first();
 }catch{return {sent:false,reason:"email_status_unavailable"};}
 if(!row||row.payment_status!=="paid")return {sent:false,reason:"payment_not_confirmed"};
 if(!row.customer_email){
  await env.DB.prepare("UPDATE service_requests SET payment_confirmation_email_status='skipped',updated_at=CURRENT_TIMESTAMP WHERE id=? AND payment_confirmation_email_status='pending'").bind(requestId).run().catch(()=>{});
  return {sent:false,reason:"customer_email_missing"};
 }
 let claim;
 try{
  claim=await env.DB.prepare(`UPDATE service_requests
   SET payment_confirmation_email_status='sending',payment_confirmation_email_attempted_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP
   WHERE id=? AND payment_status='paid' AND (
    COALESCE(payment_confirmation_email_status,'pending') IN ('pending','failed')
    OR (payment_confirmation_email_status='sending' AND payment_confirmation_email_attempted_at<datetime('now','-10 minutes'))
   )`).bind(requestId).run();
 }catch{return {sent:false,reason:"email_status_unavailable"};}
 if(!claim.meta?.changes)return {sent:row.payment_confirmation_email_status==="sent",skipped:true};
 let result={sent:false,reason:"email_not_sent"};
 try{
   const html=brandSystemEmail(paymentConfirmationEmail(row));
   result=await sendTransactionalEmail(env,row.customer_email,"Paiement XWELIO SERVICES confirmé — "+(row.reference||row.id),html,await sha("payment-confirmation:"+requestId));
 }catch{console.error("Customer payment confirmation failed");}
 try{
  await env.DB.prepare("UPDATE service_requests SET payment_confirmation_email_status=?,payment_confirmation_email_sent_at=CASE WHEN ?=1 THEN CURRENT_TIMESTAMP ELSE payment_confirmation_email_sent_at END,updated_at=CURRENT_TIMESTAMP WHERE id=? AND payment_confirmation_email_status='sending'").bind(result.sent?"sent":"failed",result.sent?1:0,requestId).run();
 }catch{console.error("Customer payment confirmation status could not be saved");}
 if(!result.sent)console.error("Customer payment confirmation was not accepted",result.reason||"unknown");
 return result;
}
function fedaPayCurrencyMatchesXof(tx){
 const currencyValue=typeof tx.currency==="string"?tx.currency:(tx.currency?.iso||tx.currency?.code||tx.currency_iso||tx.currency_code||"");
 const currencyIso=String(currencyValue||"").trim().toUpperCase();
 if(currencyIso)return currencyIso==="XOF";
 // FedaPay's currency_id identifies a provider catalog entry; it is not an ISO-4217 numeric code.
 // XWELIO creates these transactions with currency.iso="XOF", so validate the returned provider ID
 // without comparing it to ISO numeric 952.
 const providerCurrencyId=Number(tx.currency_id??tx.currency?.id);
 return Number.isSafeInteger(providerCurrencyId)&&providerCurrencyId>0;
}
function fedaPayPaymentMethod(mode){
 const value=String(mode||"").trim().toLowerCase();
 if(["mtn","mtn_open","mtn_ci"].includes(value))return "mtn";
 if(["moov","moov_tg"].includes(value))return "moov";
 if(["sbin","celtiis","celtiis_cash"].includes(value))return "celtiis";
 return null;
}
async function reconcileFedaPayPayment(env,row){
 const latestAttempt=await env.DB.prepare("SELECT transaction_id,amount_xof,payment_method,provider_status FROM payment_attempts WHERE service_request_id=? ORDER BY rowid DESC LIMIT 1").bind(row.id).first();
 const transactionId=latestAttempt?.transaction_id||row.fedapay_transaction_id;
 if(row.payment_status==="paid"){
  if(row.payment_confirmation_email_status==="failed")await sendCustomerPaymentConfirmation(env,row.id);
  return {ok:true,payment_status:"paid"};
 }
 if(!transactionId)return {ok:true,payment_status:row.payment_status||"unpaid"};
 if(!env.FEDAPAY_SECRET_KEY)return {ok:false,status:503,error:"Vérification FedaPay non configurée."};
 if(env.FEDAPAY_ENV&&!["sandbox","live"].includes(env.FEDAPAY_ENV))return {ok:false,status:503,error:"Environnement FedaPay invalide."};
 const base=env.FEDAPAY_ENV==="sandbox"?"https://sandbox-api.fedapay.com/v1":"https://api.fedapay.com/v1";
 let response,data;
 try{
  response=await fetch(base+"/transactions/"+encodeURIComponent(transactionId),{headers:{"Authorization":"Bearer "+env.FEDAPAY_SECRET_KEY}});
  data=await response.json().catch(()=>({}));
 }catch{return {ok:false,status:502,error:"Vérification FedaPay momentanément indisponible."};}
 if(!response.ok){
  console.error("FedaPay status",response.status);
  return {ok:false,status:502,error:"Vérification du paiement impossible."};
 }
 const tx=data["v1/transaction"]||data.transaction||data;
 const providerCurrencyId=Number(tx.currency_id??tx.currency?.id);
 const currencyMatches=fedaPayCurrencyMatchesXof(tx);
 const providerAmount=Number(tx.amount),expectedAmount=Number(row.final_payment_amount_xof);
 const attemptAmount=latestAttempt?Number(latestAttempt.amount_xof):expectedAmount;
 const providerStatus=String(tx.status||"").toLowerCase();
 if(String(tx.id)!==String(transactionId)||!Number.isSafeInteger(expectedAmount)||expectedAmount<1||providerAmount!==expectedAmount||attemptAmount!==expectedAmount||!currencyMatches){
  return {ok:false,status:409,code:"PAYMENT_REVIEW_REQUIRED",error:"Le paiement ne correspond pas au tarif confirmé. Ne relancez pas le paiement ; contactez XWELIO SERVICES pour vérifier cette transaction.",provider_amount_xof:Number.isSafeInteger(providerAmount)?providerAmount:null,provider_currency_id:Number.isSafeInteger(providerCurrencyId)?providerCurrencyId:null,provider_status:providerStatus||null};
 }
  const paymentMethod=fedaPayPaymentMethod(tx.mode)||latestAttempt?.payment_method||row.payment_method||null;
  await env.DB.prepare("UPDATE payment_attempts SET provider_status=?,payment_method=COALESCE(?,payment_method),updated_at=CURRENT_TIMESTAMP WHERE transaction_id=?").bind(providerStatus==="approved"?"paid":providerStatus||"pending",paymentMethod,transactionId).run();
 if(providerStatus==="approved"){
    const changed=await env.DB.prepare("UPDATE service_requests SET payment_status='paid',payment_method=COALESCE(?,payment_method),commission_xof=COALESCE(commission_xof,CAST(ROUND(final_payment_amount_xof*0.15) AS INTEGER)),updated_at=CURRENT_TIMESTAMP WHERE id=? AND payment_status<>'paid'").bind(paymentMethod,row.id).run();
   if(changed.meta?.changes){
    await notifyAdmins(env,"Paiement reçu — "+(row.reference||""),expectedAmount.toLocaleString("fr-FR")+" FCFA payés. Attribuez la prestation.");
    await sendCustomerPaymentConfirmation(env,row.id);
   }
 }else if(["declined","canceled","cancelled","refunded","failed","expired"].includes(providerStatus)){
   await env.DB.prepare("UPDATE service_requests SET payment_status=?,payment_method=COALESCE(?,payment_method),updated_at=CURRENT_TIMESTAMP WHERE id=? AND payment_status<>'paid'").bind(providerStatus,paymentMethod,row.id).run();
 }else{
   await env.DB.prepare("UPDATE service_requests SET payment_status=?,payment_method=COALESCE(?,payment_method),updated_at=CURRENT_TIMESTAMP WHERE id=? AND payment_status<>'paid'").bind(providerStatus||"pending",paymentMethod,row.id).run();
 }
 return {ok:true,payment_status:providerStatus==="approved"?"paid":providerStatus||"pending",provider_status:providerStatus||"pending"};
}
async function createAdminMagicLink(env, requestId) {
  const token=randomHex(32),expiresAt=sqliteUtc(Date.now()+15*60*1000);
  await env.DB.prepare("INSERT INTO admin_magic_links(id,token_hash,request_id,expires_at) VALUES(?,?,?,?)")
    .bind(uid(),await sha(token),requestId,expiresAt).run();
  return "https://xwelio.bj/admin.html#admin-login="+token;
}
const esc = s => clean(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

export default {
 async fetch(request, env) {
  const url = new URL(request.url), path=url.pathname, origin=request.headers.get("Origin") || "";
  if (request.method === "OPTIONS") return new Response(null,{status:204,headers:{...cors(origin),"Access-Control-Max-Age":"86400"}});
  if (path === "/" && request.method === "GET") return json({service:"XWELIO SERVICES API",status:"online",database:env.DB?"connected":"disconnected"},200,origin);
  if (!env.DB) return json({error:"Base D1 non connectée"},503,origin);
  try {
    const partnerResponse = await handlePartnerRoute(request, env, url, origin);
    if (partnerResponse) return partnerResponse;
    const quoteHelpers={json,clean,uid,randomHex,sqliteUtc,sha,esc,norm,hasAdminAccess,readBody,brandSystemEmail,sendTransactionalEmail,sendMail,directoryCategoryMatch,directoryZoneMatch,createPaymentLink,paymentReadyEmail};
    const directoryResponse = await handleDirectoryQuotes(request, env, url, origin, quoteHelpers);
    if (directoryResponse) return directoryResponse;

    // Réseau public : professionnels validés + annuaire public référencé.
    // Les fiches d'annuaire restent distinctes des partenaires XWELIO SERVICES et ne sont
    // jamais présentées comme disponibles sans confirmation.
    if (path === "/api/providers" && request.method === "GET") {
      const category = clean(url.searchParams.get("category"),100) || "";
      const city = clean(url.searchParams.get("city"),100) || "";
      const detail = norm(url.searchParams.get("detail"));
      if (norm(category) === norm("Appartements meublés")) {
        let accommodationSql = `SELECT id,title AS business_name,city,district,description,photo_url,
          price_amount,price_period AS price_currency,contact_phone AS phone,
          'accommodation' AS record_type,'Partenaire logement' AS verification_status
          FROM accommodations WHERE is_published=1 AND is_available=1`;
        const accommodationArgs=[];
        if(city){accommodationSql+=" AND (lower(city)=lower(?) OR lower(coalesce(district,'')) LIKE '%' || lower(?) || '%')";accommodationArgs.push(city,city);}
        if(detail){accommodationSql+=" AND lower(title || ' ' || coalesce(description,'')) LIKE '%' || ? || '%'";accommodationArgs.push(detail);}
         const accommodationResult=await env.DB.prepare(accommodationSql+" ORDER BY created_at DESC").bind(...accommodationArgs).all();
        let directorySql=`SELECT id,business_name,city,district,description,photo_url,phone,
          'directory' AS record_type,availability_status AS availability,
          verification_status,is_xwelio_partner
          FROM directory_listings
          WHERE is_published=1 AND lower(category)=lower('Appartements meublés')`;
        const directoryArgs=[];
        if(city){directorySql+=" AND (lower(city)=lower(?) OR lower(coalesce(district,'')) LIKE '%' || lower(?) || '%')";directoryArgs.push(city,city);}
        if(detail){directorySql+=" AND lower(business_name || ' ' || coalesce(description,'')) LIKE '%' || ? || '%'";directoryArgs.push(detail);}
         const directoryResult=await env.DB.prepare(directorySql+" ORDER BY business_name").bind(...directoryArgs).all();
        try{const ids=new Set(((await env.DB.prepare("SELECT DISTINCT listing_id FROM directory_media WHERE status='approved'").all()).results||[]).map(r=>r.listing_id));for(const row of directoryResult.results||[]) if(ids.has(row.id)) row.photo_url=listingImageUrl(url.origin,row.id);}catch{}
        const providers=[...(accommodationResult.results||[]),...(directoryResult.results||[])]
          .map(({phone,whatsapp,email,contact_phone,...provider})=>provider);
        return json({providers,count:providers.length,category,city:city||null},200,origin);
      }

      const [approvedResult, directoryResult] = await Promise.all([
        env.DB.prepare(`SELECT id,full_name,business_name,phone,whatsapp,email,category,specialty,description,city,district,
          photo_url,price_info,availability,provider_type,is_available_for_delivery,
          'partner' AS record_type, NULL AS source_url, NULL AS website, NULL AS coverage_areas,
          'verified' AS verification_status, 1 AS is_xwelio_partner
           FROM providers WHERE status='approved' ORDER BY created_at DESC`).all(),
        env.DB.prepare(`SELECT id,NULL AS full_name,business_name,phone,whatsapp,email,category,specialty,description,city,district,
          photo_url,NULL AS price_info,availability_status AS availability,'directory' AS provider_type,
          0 AS is_available_for_delivery,'directory' AS record_type,source_url,website,coverage_areas,
          verification_status,is_xwelio_partner
           FROM directory_listings WHERE is_published=1 ORDER BY business_name`).all()
      ]);

      let photoIds=new Set();
      try{photoIds=new Set(((await env.DB.prepare("SELECT DISTINCT listing_id FROM directory_media WHERE status='approved'").all()).results||[]).map(r=>r.listing_id));}catch{}
      for(const row of directoryResult.results||[]) if(photoIds.has(row.id)) row.photo_url=listingImageUrl(url.origin,row.id);
      const combined = [...(approvedResult.results||[]), ...(directoryResult.results||[])];
      const seen = new Set();
      const providers = combined.filter(p => {
        const phone = norm(p.phone || p.whatsapp);
        const name = norm(p.business_name || p.full_name);
        const cityKey = norm(p.city);
        const key = phone ? `phone:${phone}` : `name:${name}|${cityKey}`;
        if (!name || seen.has(key)) return false;
        seen.add(key);
        return true;
      }).filter(p => {
        if (category && !directoryCategoryMatch(p, category)) return false;
        if (city && !directoryZoneMatch(p, city)) return false;
        if (detail) {
          const text = norm([p.specialty,p.description,p.category,p.business_name].filter(Boolean).join(" "));
          if (!text.includes(detail) && !detail.split(" ").every(word => text.includes(word))) return false;
        }
        return true;
      }).map(({phone,whatsapp,email,...p}) => ({
        ...p,
        availability: p.record_type === "directory" ? (p.availability || "Disponibilité à confirmer") : (p.availability || "À confirmer"),
        profile_status: p.record_type === "directory" ? "Référencé — disponibilité à confirmer" : "Partenaire XWELIO SERVICES vérifié"
      }));
      return json({providers,count:providers.length,category:category||null,city:city||null},200,origin);
    }

    // Alias direct pour les pages logements.
    if (path === "/api/accommodations" && request.method === "GET") {
      const city=clean(url.searchParams.get("city"),100), district=clean(url.searchParams.get("district"),100);
      let sql=`SELECT id,title,city,district,description,photo_url,price_amount,price_period,created_at
        FROM accommodations WHERE is_published=1 AND is_available=1`;
      const args=[]; if(city){sql+=" AND lower(city)=lower(?)";args.push(city);} if(district){sql+=" AND lower(coalesce(district,'')) LIKE '%' || lower(?) || '%'";args.push(district);}
      const r=await env.DB.prepare(sql+" ORDER BY created_at DESC LIMIT 100").bind(...args).all();
      return json({accommodations:r.results||[]},200,origin);
    }

    // Candidatures : accepte les deux routes et les deux formats de formulaire.
    if ((path === "/api/partners/apply" || path === "/api/applications") && request.method === "POST") {
      const b=await readBody(request); if(!b) return json({error:"Données invalides"},400,origin);
      const fullName=clean(b.full_name || b.name,160), business=clean(b.business_name,160), phone=clean(b.phone,50), email=clean(b.email,180),
        category=clean(b.category,100), specialty=clean(b.specialty || b.trade,160), city=clean(b.city,100), district=clean(b.district || b.zone,200), description=clean(b.description || b.experience,2000);
      if(!fullName||!phone||!category||!specialty||!city) return json({error:"Nom, téléphone, catégorie, spécialité et commune sont obligatoires."},400,origin);
      const applicationId=uid();
      await env.DB.prepare(`INSERT INTO provider_applications
        (id,full_name,business_name,phone,email,category,specialty,city,district,description,status)
        VALUES(?,?,?,?,?,?,?,?,?,?,'pending')`).bind(applicationId,fullName,business||null,phone,email||null,category,specialty,city,district||null,description||null).run();
      const mail=await sendMail(env,`Nouvelle candidature partenaire — ${business||fullName}`,
        `<h2>Nouvelle candidature XWELIO SERVICES</h2><p><b>Nom :</b> ${esc(fullName)}</p><p><b>Entreprise :</b> ${esc(business||"Non renseignée")}</p><p><b>Téléphone :</b> ${esc(phone)}</p><p><b>E-mail :</b> ${esc(email||"Non renseigné")}</p><p><b>Catégorie :</b> ${esc(category)}</p><p><b>Spécialité :</b> ${esc(specialty)}</p><p><b>Commune :</b> ${esc(city)}</p><p><b>Quartiers :</b> ${esc(district||"Non renseignés")}</p><p><b>Présentation :</b><br>${esc(description)}</p><p><b>Référence :</b> ${esc(applicationId)}</p>`);
      return json({success:true,id:applicationId,application_id:applicationId,email_sent:mail.sent,message:mail.sent?"Candidature enregistrée et notification envoyée.":"Candidature enregistrée. Notification e-mail non configurée."},201,origin);
    }

    // Réservation V48 : la demande est conservée même si aucun prestataire n'est encore inscrit.
    if ((path === "/api/bookings" || path === "/api/requests") && request.method === "POST") {
      const b=await readBody(request); if(!b) return json({error:"Données invalides"},400,origin);
      // Compatibilité avec les deux formats envoyés par les anciennes et nouvelles pages.
      const customer=clean(b.name || b.customer_name,160), phone=clean(b.phone,50), category=clean(b.service || b.category,100), detail=clean(b.serviceDetail || b.specialty,160), cityInput=clean(b.city,100), areaInput=clean(b.area || b.district,200), details=clean(b.details || b.description,2500), when=clean(b.when,100);
      let city=cityInput, area=areaInput;
      const chosenId=clean(b.provider,100);
      const submittedProviderKind=clean(b.providerKind,40).toLowerCase();
      const submittedProviderName=clean(b.providerName||b.provider_name,180);
      const publicReferenceChoice=submittedProviderKind==="public_reference"||(!chosenId&&!!submittedProviderName);
      if(chosenId&&(!city||!area)&&!publicReferenceChoice){
        // Établissement déjà choisi : la commune/le quartier sont ceux de la fiche.
        const place=await env.DB.prepare("SELECT city,district FROM providers WHERE id=? AND status='approved'").bind(chosenId).first()
          || await env.DB.prepare("SELECT city,district FROM directory_listings WHERE id=? AND is_published=1").bind(chosenId).first()
          || await env.DB.prepare("SELECT city,NULL AS district FROM accommodations WHERE id=? AND is_published=1").bind(chosenId).first().catch(()=>null);
        if(place){city=city||clean(place.city,100);area=area||clean(place.district,200)||"Adresse de l’établissement choisi";}
      }
      if(publicReferenceChoice&&!area)area="À confirmer";
      if(publicReferenceChoice&&!submittedProviderName)return json({error:"Le nom de l’établissement choisi est manquant."},400,origin);
      if(!customer||!phone||!category||!city||!area||!details) return json({error:"Veuillez remplir tous les champs obligatoires."},400,origin);
      const requestedDate=clean(b.requestedDate||b.requested_date||b.restaurantDate||b.eventDate||b.checkIn,40),requestedTime=clean(b.requestedTime||b.requested_time||b.restaurantTime||b.eventTime,20);
      if(!validSchedule(requestedDate,requestedTime))return json({error:"La date ou l’heure souhaitée est invalide."},400,origin);
      const requestId=uid(), ref="XW-"+crypto.randomUUID().slice(0,8).toUpperCase(), paymentAccessToken=[...crypto.getRandomValues(new Uint8Array(32))].map(x=>x.toString(16).padStart(2,"0")).join("");
      let providerId=clean(b.provider,100)||null, assignedName="", assignedListing="", requestedDirectoryName="", requestedDirectoryId="";
      let requestedProviderId=providerId,requestedProviderKind="",requestedProviderName="";
      if(publicReferenceChoice){
        requestedProviderKind="public_reference";
        requestedProviderName=submittedProviderName;
        requestedDirectoryName=submittedProviderName;
        providerId=null;
      }
      const extra=[when?`Moment souhaité : ${when}`:"",b.eventDate?`Date : ${clean(b.eventDate,40)}`:"",b.eventTime?`Heure : ${clean(b.eventTime,20)}`:"",b.guestCount?`Nombre de personnes : ${clean(b.guestCount,8)}`:"",b.bookingMode?`Mode : ${clean(b.bookingMode,40)}`:""].filter(Boolean).join("\n");
      let fullDescription=[details,extra].filter(Boolean).join("\n\n").slice(0,2500);
      if(!publicReferenceChoice&&providerId && norm(category)!==norm("Appartements meublés")){
        const p=await env.DB.prepare("SELECT id,business_name,full_name,category,city,provider_type,is_available_for_delivery FROM providers WHERE id=? AND status='approved'").bind(providerId).first();
        if(p){
          if(!directoryCategoryMatch(p,category) || !directoryZoneMatch(p,city)) return json({error:"Le prestataire sélectionné ne correspond pas au service ou à la commune demandée."},409,origin);
          if(delivery(category) && p.provider_type==="courier" && !p.is_available_for_delivery) return json({error:"Ce livreur est actuellement indisponible. Choisissez un autre prestataire."},409,origin);
          assignedName=p.business_name||p.full_name||"";
          requestedProviderKind="partner";
          requestedProviderName=assignedName;
        } else {
          const listing=await env.DB.prepare("SELECT id,business_name,category,specialty,city,district,coverage_areas,availability_status FROM directory_listings WHERE id=? AND is_published=1").bind(providerId).first();
          if(!listing) return json({error:"Cette fiche professionnelle n'est plus publiée. Actualisez la liste."},409,origin);
          if(!directoryCategoryMatch(listing,category) || !directoryZoneMatch(listing,city)) return json({error:"Cette fiche ne correspond pas au service ou à la zone demandée."},409,origin);
          assignedName=listing.business_name;
          requestedProviderKind="directory";
          requestedProviderName=listing.business_name;
          requestedDirectoryName=listing.business_name;
          requestedDirectoryId=listing.id;
          providerId=null; // une fiche publique n'est pas un partenaire affecté
        }
      } else if(!publicReferenceChoice&&providerId && norm(category)===norm("Appartements meublés")) {
        const accommodation=await env.DB.prepare("SELECT id,title,city FROM accommodations WHERE id=? AND is_published=1 AND is_available=1").bind(providerId).first();
        if(accommodation){
          assignedListing=accommodation.title||"Logement sélectionné";
          requestedProviderKind="accommodation";
          requestedProviderName=assignedListing;
          providerId=null;
          fullDescription=(fullDescription+"\n\nLogement demandé : "+assignedListing+". Disponibilité à confirmer par XWELIO SERVICES.").slice(0,2500);
        } else {
          const directoryListing=await env.DB.prepare("SELECT id,business_name,city FROM directory_listings WHERE id=? AND is_published=1 AND lower(category)=lower('Appartements meublés')").bind(providerId).first();
          if(!directoryListing) return json({error:"Ce logement n'est plus référencé. Actualisez la liste."},409,origin);
          requestedDirectoryName=directoryListing.business_name;
          requestedDirectoryId=directoryListing.id;
          requestedProviderKind="directory";
          requestedProviderName=directoryListing.business_name;
          providerId=null;
        }
      }
      if(requestedDirectoryName){
        fullDescription=(fullDescription+"\n\nProfessionnel référencé demandé : "+requestedDirectoryName+". Disponibilité à confirmer par XWELIO SERVICES.").slice(0,2500);
      }
      const clientToken=(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
      const clientTokenHash=clientToken?await sha(clientToken):null;
      let clientSession=clientTokenHash?await env.DB.prepare("SELECT c.id,c.email FROM customer_sessions s JOIN customer_accounts c ON c.id=s.customer_id WHERE s.token_hash=? AND s.expires_at>CURRENT_TIMESTAMP AND c.is_active=1 LIMIT 1").bind(clientTokenHash).first():null;
      if(!clientSession&&clientTokenHash)clientSession=await env.DB.prepare("SELECT c.id,c.email FROM client_sessions s JOIN client_accounts c ON c.id=s.client_id WHERE s.token_hash=? AND s.expires_at>CURRENT_TIMESTAMP AND NOT EXISTS(SELECT 1 FROM customer_accounts m WHERE m.id=c.id AND m.is_active<>1) LIMIT 1").bind(clientTokenHash).first();
      if(clientToken&&!clientSession)return json({error:"Votre session a expiré. Reconnectez-vous avant d’envoyer cette demande."},401,origin);
      const amountRaw=b.amount_xof ?? b.amount_fcfa ?? b.amount ?? b.budget_fcfa;
      const amountText=String(amountRaw ?? "").trim();
      const amountXof=amountText ? Number(amountText) : null;
      if(amountText && (!/^\d+$/.test(amountText)||!Number.isSafeInteger(amountXof)||amountXof<1||amountXof>1000000000)) return json({error:"Le montant proposé doit être un nombre entier positif en FCFA."},400,origin);
      const commissionXof=amountXof===null ? null : Math.round(amountXof*0.15);
      await env.DB.prepare(`INSERT INTO service_requests
        (id,reference,customer_id,customer_email,customer_name,phone,category,specialty,description,city,district,provider_id,requested_provider_id,requested_provider_kind,requested_provider_name,status,partner_status,payment_status,amount_xof,commission_xof,payment_access_token_hash,requested_date,requested_time,updated_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, 'pending','unpaid',?,?,?,?,?,CURRENT_TIMESTAMP)`).bind(requestId,ref,clientSession?.id||null,(clientSession?.email||clean(b.email,180))||null,customer,phone,category,detail||null,fullDescription,city,area,providerId,requestedProviderId,requestedProviderKind||null,requestedProviderName||null,providerId?"assigned":"pending",amountXof,commissionXof,await sha(paymentAccessToken),requestedDate||null,requestedTime||null).run();
      if((clientSession?.email||clean(b.email,180)) && env.RESEND_API_KEY && env.RESEND_FROM){
        try{
          const secureLink="https://xwelio.bj/paiement.html?request_id="+encodeURIComponent(requestId)+"&access_token="+encodeURIComponent(paymentAccessToken);
          const customerHtml=brandSystemEmail("<h2>Votre demande XWELIO SERVICES est enregistrée</h2><p>Bonjour "+esc(customer)+",</p><p>Votre demande <strong>"+esc(ref)+"</strong> a bien été enregistrée.</p><p>Vous pourrez consulter le statut et payer lorsque le tarif définitif sera confirmé par XWELIO SERVICES.</p><p><a href=\""+secureLink+"\">Consulter ma demande et son paiement sécurisé</a></p><p>Conservez ce lien personnel et ne le partagez pas.</p>");
          await sendTransactionalEmail(env,clientSession?.email||clean(b.email,180),"Votre demande XWELIO SERVICES "+ref,customerHtml);
        }catch(error){console.error("Booking access notification failed",error);}
      }
      const quotesSent=requestedProviderKind==="directory"&&requestedDirectoryId?await autoSendQuotes(env,quoteHelpers,requestId,requestedDirectoryId):0;
      let adminLoginLink="";
      if(env.ADMIN_TOKEN&&env.RESEND_API_KEY&&env.RESEND_FROM){
        try{adminLoginLink=await createAdminMagicLink(env,requestId);}
        catch{console.error("Admin email login link unavailable");}
      }
      const adminAccess=adminLoginLink
        ? `<p><a href="${adminLoginLink}">Ouvrir l’espace administrateur XWELIO SERVICES</a></p><p>Ce lien personnel ne fonctionne qu’une fois et expire dans 15 minutes. Une confirmation sera demandée après son ouverture.</p>`
        : `<p><a href="https://xwelio.bj/admin.html">Ouvrir l’espace administrateur XWELIO SERVICES</a> (connexion requise).</p>`;
      const quoteNote=requestedProviderKind==="directory"&&quotesSent?`<p><b>Demande de tarif envoyée à l’établissement choisi par le client.</b></p>`:requestedProviderName?"":quotesSent?`<p><b>Demande de tarif envoyée automatiquement à ${quotesSent} prestataire(s).</b> Les réponses apparaîtront dans l’espace administrateur.</p>`:`<p><b>Aucun prestataire avec courriel n’a été contacté automatiquement.</b> La demande reste en attente de traitement.</p>`;
      const mail=await sendMail(env,`Nouvelle demande client ${ref}`,
         `<h2>Nouvelle demande XWELIO SERVICES</h2><p><b>Référence :</b> ${esc(ref)}</p><p><b>Client :</b> ${esc(customer)}</p><p><b>Téléphone :</b> ${esc(phone)}</p><p><b>Service :</b> ${esc(category)}</p><p><b>Montant proposé :</b> ${amountXof===null?"À convenir":amountXof.toLocaleString("fr-FR")+" FCFA"}</p><p><b>Commission XWELIO SERVICES (15 %) :</b> ${commissionXof===null?"À calculer après confirmation du montant":commissionXof.toLocaleString("fr-FR")+" FCFA, due après prestation terminée"}</p><p><b>Prestation :</b> ${esc(detail)}</p><p><b>Commune :</b> ${esc(city)}</p><p><b>Quartier :</b> ${esc(area)}</p><p><b>Détails :</b><br>${esc(fullDescription)}</p><p><b>Établissement choisi par le client :</b> ${esc(requestedProviderName||assignedName||assignedListing||"Aucun établissement choisi")}</p><p><b>Statut :</b> ${esc(requestedProviderName?"Choisi par le client — disponibilité à confirmer":"Demande à traiter")}</p>${quoteNote}${adminAccess}`);
      return json({success:true,id:requestId,reference:ref,payment_access_token:paymentAccessToken,assignedProvider:requestedProviderName||assignedName||assignedListing||"Aucun établissement choisi",assignedListing,requestedProvider:requestedProviderName||"",requestedProviderKind:requestedProviderKind||"",assignmentStatus:requestedProviderName?"selected":providerId?"assigned":(assignedName?"confirmation_required":"pending"),email_sent:mail.sent,message:"Demande enregistrée. XWELIO SERVICES confirmera la disponibilité du professionnel."},201,origin);
    }

    if(path==="/api/payments/create" && request.method==="POST"){
      const b=await readBody(request),requestId=clean(b?.request_id,100);
      if(!requestId) return json({error:"Référence de demande manquante."},400,origin);
      const authToken=(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
      const authHash=authToken?await sha(authToken):"";
      const row=await env.DB.prepare("SELECT * FROM service_requests WHERE id=?").bind(requestId).first();
      if(!row) return json({error:"Demande introuvable."},404,origin);
      let authorized=Boolean(authHash && ((row.payment_access_token_hash && authHash===row.payment_access_token_hash)||(row.payment_link_token_hash && authHash===row.payment_link_token_hash)));
      if(!authorized && authHash){
        const client=await env.DB.prepare("SELECT c.id,c.email FROM customer_sessions s JOIN customer_accounts c ON c.id=s.customer_id WHERE s.token_hash=? AND s.expires_at>CURRENT_TIMESTAMP AND c.is_active=1 LIMIT 1").bind(authHash).first()
          || await env.DB.prepare("SELECT c.id,c.email FROM client_sessions s JOIN client_accounts c ON c.id=s.client_id WHERE s.token_hash=? AND s.expires_at>CURRENT_TIMESTAMP AND NOT EXISTS(SELECT 1 FROM customer_accounts m WHERE m.id=c.id AND m.is_active<>1) LIMIT 1").bind(authHash).first();
        authorized=Boolean(client && row.customer_id && client.id===row.customer_id);
      }
      if(!authorized)return json({error:"Accès refusé. Ouvrez le lien de paiement depuis votre confirmation de demande."},401,origin);
      if(row.payment_status==="paid"){
        if(row.payment_confirmation_email_status==="failed")await sendCustomerPaymentConfirmation(env,requestId);
        return json({error:"Cette demande est déjà réglée."},409,origin);
      }
      const submittedMode=clean(b?.mode,20);
      const requestedMode=submittedMode==="mtn_open"?"mtn":submittedMode;
      if(!["mtn","moov","celtiis"].includes(requestedMode))return json({error:"Choisissez MTN MoMo, Moov Money ou Celtiis Cash."},400,origin);
      // FedaPay mode codes: MTN Benin=mtn_open, Moov=moov, Celtiis Cash=sbin.
      const fedapayMode=requestedMode==="mtn"?"mtn_open":requestedMode==="moov"?"moov":"sbin";
      let payPhone=String(b?.phone||"").replace(/[^0-9+]/g,"");
      if(payPhone.startsWith("00229"))payPhone="+"+payPhone.slice(5);
      else if(payPhone.startsWith("229"))payPhone="+"+payPhone.slice(3);
      else if(!payPhone.startsWith("+"))payPhone="+229"+payPhone;
      if(!/^\+22901\d{8}$/.test(payPhone))return json({error:"Saisissez le numéro béninois associé à l’opérateur choisi : 01 suivi de 8 chiffres."},400,origin);
      if(!env.FEDAPAY_SECRET_KEY) return json({error:"Le paiement en ligne n'est pas encore configuré."},503,origin);
      if(env.FEDAPAY_ENV && !["sandbox","live"].includes(env.FEDAPAY_ENV))return json({error:"Environnement FedaPay invalide."},503,origin);
      const fedapayBase=env.FEDAPAY_ENV==="sandbox"?"https://sandbox-api.fedapay.com/v1":"https://api.fedapay.com/v1";
      const amount=Number(row.final_payment_amount_xof);
      if(!Number.isSafeInteger(amount)||amount<1) return json({error:"Le tarif définitif n'a pas encore été confirmé par XWELIO SERVICES."},409,origin);
      const headers={"Authorization":"Bearer "+env.FEDAPAY_SECRET_KEY,"Content-Type":"application/json"};
      const latestAttempt=await env.DB.prepare("SELECT transaction_id,amount_xof,payment_method,provider_status FROM payment_attempts WHERE service_request_id=? ORDER BY rowid DESC LIMIT 1").bind(requestId).first();
      let supersededTransactionId=null;
      let transactionId=latestAttempt?(latestAttempt.provider_status==="superseded"?null:latestAttempt.transaction_id):row.fedapay_transaction_id;
      const terminalStatuses=["declined","canceled","cancelled","refunded","failed","expired"];
      if(transactionId){
        const checked=await fetch(fedapayBase+"/transactions/"+encodeURIComponent(transactionId),{headers:{"Authorization":"Bearer "+env.FEDAPAY_SECRET_KEY}});
        if(checked.status===404){
          supersededTransactionId=transactionId;
          transactionId=null;
        }else{
        const checkedData=await checked.json().catch(()=>({}));
        if(!checked.ok)return json({error:"Vérification du paiement précédent impossible. Réessayez plus tard sans relancer une nouvelle transaction."},502,origin);
        const previous=checkedData["v1/transaction"]||checkedData.transaction||checkedData;
        const previousStatus=String(previous.status||"").toLowerCase();
        const previousCurrencyMatches=fedaPayCurrencyMatchesXof(previous);
        if(String(previous.id)!==String(transactionId)||Number(previous.amount)!==amount||Number(latestAttempt?.amount_xof??amount)!==amount||!previousCurrencyMatches){
          return json({error:"Le paiement précédent ne correspond pas au tarif confirmé. Ne relancez pas le paiement ; contactez XWELIO SERVICES pour vérification.",code:"PAYMENT_REVIEW_REQUIRED",reference:row.reference,final_amount_xof:amount},409,origin);
        }
        if(previousStatus==="approved"){
          const actualMethod=fedaPayPaymentMethod(previous.mode)||latestAttempt?.payment_method||row.payment_method||requestedMode;
          await env.DB.prepare("UPDATE payment_attempts SET provider_status='paid',payment_method=COALESCE(?,payment_method),updated_at=CURRENT_TIMESTAMP WHERE transaction_id=?").bind(actualMethod,transactionId).run();
          const changed=await env.DB.prepare("UPDATE service_requests SET payment_status='paid',payment_method=COALESCE(?,payment_method),commission_xof=COALESCE(commission_xof,CAST(ROUND(final_payment_amount_xof*0.15) AS INTEGER)),updated_at=CURRENT_TIMESTAMP WHERE id=? AND payment_status<>'paid'").bind(actualMethod,requestId).run();
          if(changed.meta?.changes){
           await notifyAdmins(env,"Paiement reçu — "+(row.reference||""),amount.toLocaleString("fr-FR")+" FCFA payés. Attribuez la prestation.");
           await sendCustomerPaymentConfirmation(env,requestId);
          }
          return json({error:"Cette demande est déjà réglée.",code:"PAYMENT_ALREADY_PAID"},409,origin);
        }
          if(terminalStatuses.includes(previousStatus)){
          await env.DB.prepare("UPDATE payment_attempts SET provider_status=?,updated_at=CURRENT_TIMESTAMP WHERE transaction_id=?").bind(previousStatus,transactionId).run();
          await env.DB.prepare("UPDATE service_requests SET payment_status=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND payment_status<>'paid'").bind(previousStatus,requestId).run();
          transactionId=null;
        }else{
            const previousMethod=previousStatus==="pending"?requestedMode:fedaPayPaymentMethod(previous.mode)||fedaPayPaymentMethod(latestAttempt?.payment_method)||latestAttempt?.payment_method||row.payment_method||null;
            if(previousMethod&&previousMethod!==requestedMode){
              let canceled;
              try{
                canceled=await fetch(fedapayBase+"/transactions/"+encodeURIComponent(transactionId),{method:"DELETE",headers});
              }catch{
                return json({error:"Impossible de demander l’annulation de la tentative précédente. Aucun nouveau paiement n’a été lancé ; actualisez son statut avant de réessayer.",code:"PAYMENT_METHOD_CHANGE_PENDING",reference:row.reference},502,origin);
              }
              if(!canceled.ok&&canceled.status!==404)return json({error:"FedaPay n’a pas confirmé l’annulation de la tentative précédente. Aucun nouveau paiement n’a été lancé.",code:"PAYMENT_METHOD_CHANGE_PENDING",reference:row.reference},409,origin);
              if(canceled.ok){
                await env.DB.prepare("UPDATE payment_attempts SET provider_status='canceled',updated_at=CURRENT_TIMESTAMP WHERE transaction_id=?").bind(transactionId).run();
                await env.DB.prepare("UPDATE service_requests SET payment_status='canceled',updated_at=CURRENT_TIMESTAMP WHERE id=? AND payment_status<>'paid'").bind(requestId).run();
                transactionId=null;
              }else{
                let afterCancel,afterData,afterTx,afterStatus;
                try{
                  afterCancel=await fetch(fedapayBase+"/transactions/"+encodeURIComponent(transactionId),{headers:{"Authorization":"Bearer "+env.FEDAPAY_SECRET_KEY}});
                  afterData=await afterCancel.json().catch(()=>({}));
                  afterTx=afterData["v1/transaction"]||afterData.transaction||afterData;
                  afterStatus=String(afterTx.status||"").toLowerCase();
                }catch{
                  return json({error:"L’annulation n’a pas été confirmée. Aucun nouveau paiement n’a été lancé ; actualisez le statut avant de réessayer.",code:"PAYMENT_METHOD_CHANGE_PENDING",reference:row.reference},502,origin);
                }
                if(afterCancel.ok&&(String(afterTx.id)!==String(transactionId)||Number(afterTx.amount)!==amount||!fedaPayCurrencyMatchesXof(afterTx))){
                  return json({error:"Le statut après annulation ne correspond pas au tarif confirmé. Ne relancez pas le paiement ; contactez XWELIO SERVICES.",code:"PAYMENT_REVIEW_REQUIRED",reference:row.reference,final_amount_xof:amount},409,origin);
                }
                if(afterCancel.ok&&afterStatus==="approved"){
                  const actualMethod=fedaPayPaymentMethod(afterTx.mode)||latestAttempt?.payment_method||row.payment_method||null;
                  await env.DB.prepare("UPDATE payment_attempts SET provider_status='paid',payment_method=COALESCE(?,payment_method),updated_at=CURRENT_TIMESTAMP WHERE transaction_id=?").bind(actualMethod,transactionId).run();
                  const changed=await env.DB.prepare("UPDATE service_requests SET payment_status='paid',payment_method=COALESCE(?,payment_method),commission_xof=COALESCE(commission_xof,CAST(ROUND(final_payment_amount_xof*0.15) AS INTEGER)),updated_at=CURRENT_TIMESTAMP WHERE id=? AND payment_status<>'paid'").bind(actualMethod,requestId).run();
                  if(changed.meta?.changes){
                    await notifyAdmins(env,"Paiement reçu — "+(row.reference||""),amount.toLocaleString("fr-FR")+" FCFA payés. Attribuez la prestation.");
                    await sendCustomerPaymentConfirmation(env,requestId);
                  }
                  return json({error:"Cette demande est déjà réglée.",code:"PAYMENT_ALREADY_PAID"},409,origin);
                }
                const canceledStatus=!afterCancel.ok&&afterCancel.status===404?"canceled":afterStatus;
                if(!terminalStatuses.includes(canceledStatus))return json({error:"FedaPay n’a pas confirmé l’annulation de la tentative précédente. Aucun nouveau paiement n’a été lancé ; actualisez le statut avant de réessayer.",code:"PAYMENT_METHOD_CHANGE_PENDING",reference:row.reference},409,origin);
                await env.DB.prepare("UPDATE payment_attempts SET provider_status=?,updated_at=CURRENT_TIMESTAMP WHERE transaction_id=?").bind(canceledStatus,transactionId).run();
                await env.DB.prepare("UPDATE service_requests SET payment_status=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND payment_status<>'paid'").bind(canceledStatus,requestId).run();
                transactionId=null;
              }
            }else{
              supersededTransactionId=transactionId;
              transactionId=null;
            }
        }
        }
      }else if(row.payment_status==="creating"){
        const unlocked=await env.DB.prepare("UPDATE service_requests SET payment_status='ready',updated_at=CURRENT_TIMESTAMP WHERE id=? AND payment_status='creating' AND updated_at<=datetime('now','-30 seconds')").bind(requestId).run();
        if(!unlocked.meta?.changes)return json({error:"Une transaction est encore en préparation. Réessayez dans quelques secondes ; les opérateurs restent disponibles après actualisation."},409,origin);
      }
      if(!transactionId){
        const parts=String(row.customer_name||"Client").trim().split(/\s+/),firstname=parts.shift()||"Client",lastname=parts.join(" ")||"XWELIO SERVICES";
        const payload={description:"XWELIO SERVICES "+row.reference+" — prestation confirmée",amount,currency:{iso:"XOF"},callback_url:"https://xwelio.bj/paiement.html?request_id="+encodeURIComponent(requestId),customer:{firstname,lastname,phone_number:{number:payPhone.replace(/^\+229/,""),country:"BJ"}},mode:fedapayMode};
        const lock=await env.DB.prepare("UPDATE service_requests SET payment_status='creating',updated_at=CURRENT_TIMESTAMP WHERE id=? AND payment_status IN ('ready','pending','declined','canceled','cancelled','refunded','failed','expired')").bind(requestId).run();
        if(!lock.meta?.changes)return json({error:"Une transaction peut encore être en cours. Actualisez son statut avant de réessayer."},409,origin);
        let created;
        try{
          created=await fetch(fedapayBase+"/transactions",{method:"POST",headers,body:JSON.stringify(payload)});
        }catch{
          await env.DB.prepare("UPDATE service_requests SET payment_status='ready',updated_at=CURRENT_TIMESTAMP WHERE id=? AND payment_status='creating'").bind(requestId).run();
          return json({error:"FedaPay est momentanément indisponible. Votre demande n’est pas bloquée ; vous pouvez relancer avec le numéro de votre choix."},502,origin);
        }
        const createdData=await created.json().catch(()=>({}));
        if(!created.ok){
          await env.DB.prepare("UPDATE service_requests SET payment_status='ready',updated_at=CURRENT_TIMESTAMP WHERE id=? AND payment_status='creating'").bind(requestId).run();
           const amountIssues=createdData?.errors?.amount;
           const messageParts=[
             typeof amountIssues==="string"?amountIssues:Array.isArray(amountIssues)?amountIssues.filter(x=>typeof x==="string").join(" · "):"",
             typeof createdData?.message==="string"?createdData.message:"",
             typeof createdData?.error==="string"?createdData.error:""
           ].map(value=>clean(value,240).replace(/[\u0000-\u001f<>]/g," ").replace(/\s+/g," ").trim()).filter(Boolean);
           const providerReason=[...new Set(messageParts)].join(" · ").slice(0,420);
           const error=providerReason
             ?"FedaPay a refusé la création de la transaction : "+providerReason
             :"FedaPay n'a pas pu créer la transaction. Vérifiez son statut avant de réessayer.";
           console.error("FedaPay create failed",created.status,providerReason?"provider detail returned":"no provider detail");
           return json({error},502,origin);
        }
        const tx=createdData["v1/transaction"]||createdData.transaction||createdData;
        transactionId=String(tx.id||"");
        if(!transactionId){
          await env.DB.prepare("UPDATE service_requests SET payment_status='ready',updated_at=CURRENT_TIMESTAMP WHERE id=? AND payment_status='creating'").bind(requestId).run();
          return json({error:"FedaPay n'a pas retourné d'identifiant de transaction. Vous pouvez relancer le paiement."},502,origin);
        }
        if(supersededTransactionId)await env.DB.prepare("UPDATE payment_attempts SET provider_status='superseded',updated_at=CURRENT_TIMESTAMP WHERE transaction_id=? AND provider_status='pending'").bind(supersededTransactionId).run();
          await env.DB.prepare("INSERT INTO payment_attempts(id,service_request_id,transaction_id,amount_xof,payment_method,provider_status) VALUES(?,?,?,?,?,'pending')").bind(uid(),requestId,transactionId,amount,requestedMode).run();
          await env.DB.prepare("UPDATE service_requests SET fedapay_transaction_id=?,payment_status='pending',payment_method=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(transactionId,requestedMode,requestId).run();
      }
      const tokenResponse=await fetch(fedapayBase+"/transactions/"+encodeURIComponent(transactionId)+"/token",{method:"POST",headers});
      const tokenData=await tokenResponse.json().catch(()=>({}));
      if(!tokenResponse.ok){console.error("FedaPay token",tokenResponse.status,tokenData);return json({error:tokenData?.message||"Impossible de préparer le lien de paiement."},502,origin);}
      const token=tokenData["v1/token"]||(typeof tokenData.token==="object"?tokenData.token:tokenData);
      const paymentUrl=token.url||token.payment_url;
       const mobileMode=fedapayMode;
       if(mobileMode){
        // Paiement sans redirection : FedaPay envoie la demande de validation
        // Mobile Money sur le téléphone du client, qui reste sur xwelio.bj.
        if(!["mtn_open","moov","sbin"].includes(mobileMode))return json({error:"Moyen de paiement non pris en charge."},400,origin);
        const tokenValue=token.token||tokenData.token;
        if(!tokenValue)return json({error:"FedaPay n'a pas retourné de jeton de paiement."},502,origin);
        const push=await fetch(fedapayBase+"/"+mobileMode,{method:"POST",headers,body:JSON.stringify({token:tokenValue,phone_number:{number:payPhone.replace(/^\+229/,""),country:"BJ"}})});
        const pushData=await push.json().catch(()=>({}));
        if(!push.ok){console.error("FedaPay mobile push",push.status);return json({error:pushData?.message||"L’opérateur n’a pas pu envoyer la demande de paiement. Vérifiez le numéro et réessayez."},502,origin);}
        await env.DB.prepare("UPDATE payment_attempts SET payment_method=?,updated_at=CURRENT_TIMESTAMP WHERE transaction_id=?").bind(requestedMode,transactionId).run();
        await env.DB.prepare("UPDATE service_requests SET payment_method=?,payment_status='pending',updated_at=CURRENT_TIMESTAMP WHERE id=? AND payment_status<>'paid'").bind(requestedMode,requestId).run();
        return json({success:true,mode:"mobile_push",transaction_id:transactionId,amount_xof:amount,message:"Validez le paiement sur votre téléphone ("+payPhone.slice(0,7)+"••••"+payPhone.slice(-2)+")."},200,origin);
      }
       return json({error:"Moyen de paiement non pris en charge."},400,origin);
    }
    if(path==="/api/payments/status" && request.method==="GET"){
      const requestId=clean(url.searchParams.get("request_id"),100);
      const authToken=(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
      const authHash=authToken?await sha(authToken):"";
      const row=await env.DB.prepare("SELECT * FROM service_requests WHERE id=?").bind(requestId).first();
      if(!row) return json({error:"Demande introuvable."},404,origin);
      let authorized=Boolean(authHash && ((row.payment_access_token_hash && authHash===row.payment_access_token_hash)||(row.payment_link_token_hash && authHash===row.payment_link_token_hash)));
      if(!authorized && authHash){
        const client=await env.DB.prepare("SELECT c.id,c.email FROM customer_sessions s JOIN customer_accounts c ON c.id=s.customer_id WHERE s.token_hash=? AND s.expires_at>CURRENT_TIMESTAMP AND c.is_active=1 LIMIT 1").bind(authHash).first()
          || await env.DB.prepare("SELECT c.id,c.email FROM client_sessions s JOIN client_accounts c ON c.id=s.client_id WHERE s.token_hash=? AND s.expires_at>CURRENT_TIMESTAMP AND NOT EXISTS(SELECT 1 FROM customer_accounts m WHERE m.id=c.id AND m.is_active<>1) LIMIT 1").bind(authHash).first();
        authorized=Boolean(client && row.customer_id && client.id===row.customer_id);
      }
      if(!authorized)return json({error:"Accès refusé. Ouvrez le lien de paiement depuis votre confirmation de demande."},401,origin);
        const summary={reference:row.reference,final_amount_xof:row.final_payment_amount_xof,payment_method:fedaPayPaymentMethod(row.payment_method)||row.payment_method||null,payment_configured:Boolean(env.FEDAPAY_SECRET_KEY)};
       if(row.payment_status==="paid"){
        if(row.payment_confirmation_email_status==="failed")await sendCustomerPaymentConfirmation(env,row.id);
        return json({success:true,...summary,payment_status:"paid"},200,origin);
       }
       const verified=await reconcileFedaPayPayment(env,row);
       if(!verified.ok)return json({error:verified.error,code:verified.code,reference:row.reference,final_amount_xof:row.final_payment_amount_xof,payment_status:row.payment_status},verified.status,origin);
       return json({success:true,...summary,payment_status:verified.payment_status},200,origin);
    }

    if (path === "/api/delivery/providers" && request.method === "GET") {
      const city=clean(url.searchParams.get("city"),100); if(!city)return json({error:"La commune est obligatoire"},400,origin);
      const r=await env.DB.prepare(`SELECT id,full_name,business_name,city,district,availability FROM providers
        WHERE status='approved' AND provider_type='courier' AND is_available_for_delivery=1 AND lower(city)=lower(?) LIMIT 50`).bind(city).all();
      return json({couriers:r.results||[]},200,origin);
    }

    if(path==="/api/admin/passkeys/status"&&request.method==="GET"){
      try{
        const count=await env.DB.prepare("SELECT COUNT(*) AS count FROM admin_passkeys").first();
        return json({available:Number(count?.count||0)>0},200,origin);
      }catch{return json({available:false},200,origin);}
    }
    if(path==="/api/admin/passkeys/login/options"&&request.method==="POST"){
      try{
        const credentials=await env.DB.prepare("SELECT credential_id FROM admin_passkeys ORDER BY created_at").all();
        if(!(credentials.results||[]).length)return json({error:"Aucune clé d’accès n’est encore enregistrée."},404,origin);
        const challenge=newWebAuthnChallenge(),expiresAt=sqliteUtc(Date.now()+5*60*1000);
        await env.DB.prepare("DELETE FROM admin_webauthn_challenges WHERE expires_at<=CURRENT_TIMESTAMP OR used_at IS NOT NULL").run();
        await env.DB.prepare("INSERT INTO admin_webauthn_challenges(id,challenge,challenge_type,expires_at) VALUES(?,?,'login',?)").bind(uid(),challenge,expiresAt).run();
        return json({publicKey:{challenge,timeout:60000,rpId:adminWebAuthnRpId,userVerification:"required",allowCredentials:(credentials.results||[]).map(x=>({type:"public-key",id:x.credential_id,transports:["internal"]}))}},200,origin);
      }catch{return json({error:"La connexion par clé d’accès est temporairement indisponible."},503,origin);}
    }
    if(path==="/api/admin/passkeys/login/verify"&&request.method==="POST"){
      try{
        const body=await readBody(request),credential=body?.credential,response=credential?.response;
        if(!credential||credential.type!=="public-key"||!response?.clientDataJSON||!response?.authenticatorData||!response?.signature)return json({error:"Connexion par clé d’accès invalide."},400,origin);
        const credentialId=clean(credential.rawId||credential.id,500),challenge=webAuthnChallengeFromClientData(response.clientDataJSON);
        if(!credentialId||credential.id!==credentialId||!challenge)return json({error:"Connexion par clé d’accès invalide."},401,origin);
        const pending=await env.DB.prepare("SELECT id FROM admin_webauthn_challenges WHERE challenge=? AND challenge_type='login' AND used_at IS NULL AND expires_at>CURRENT_TIMESTAMP LIMIT 1").bind(challenge).first();
        if(!pending)return json({error:"La demande de connexion a expiré. Recommencez."},401,origin);
        const consumed=await env.DB.prepare("UPDATE admin_webauthn_challenges SET used_at=CURRENT_TIMESTAMP WHERE id=? AND used_at IS NULL AND expires_at>CURRENT_TIMESTAMP").bind(pending.id).run();
        if(!consumed.meta?.changes)return json({error:"La demande de connexion a déjà été utilisée. Recommencez."},401,origin);
        const saved=await env.DB.prepare("SELECT id,public_key_json,sign_count FROM admin_passkeys WHERE credential_id=? LIMIT 1").bind(credentialId).first();
        if(!saved)return json({error:"Cette clé d’accès n’est pas enregistrée."},401,origin);
        const publicKeyJwk=JSON.parse(saved.public_key_json);
        const verified=await verifyAssertion({clientDataJSON:response.clientDataJSON,authenticatorData:response.authenticatorData,signature:response.signature,challenge,origin:adminWebAuthnOrigin,rpId:adminWebAuthnRpId,publicKeyJwk,previousSignCount:Number(saved.sign_count)||0});
        await env.DB.prepare("UPDATE admin_passkeys SET sign_count=?,last_used_at=CURRENT_TIMESTAMP WHERE id=?").bind(verified.signCount,saved.id).run();
        const sessionToken=randomHex(32),expiresAt=sqliteUtc(Date.now()+4*60*60*1000);
        await env.DB.prepare("INSERT INTO admin_sessions(id,token_hash,expires_at) VALUES(?,?,?)").bind(uid(),await sha(sessionToken),expiresAt).run();
        return json({success:true,token:sessionToken,expires_at:new Date(Date.now()+4*60*60*1000).toISOString()},200,origin);
      }catch{
        return json({error:"La vérification Face ID / clé d’accès a échoué. Utilisez votre accès administrateur ou recommencez."},401,origin);
      }
    }
    if(path==="/api/admin/magic-login" && request.method==="POST"){
      if(!env.ADMIN_TOKEN)return json({error:"La connexion administrateur par e-mail n’est pas configurée."},503,origin);
      const body=await readBody(request),magicToken=clean(body?.token,100);
      if(!/^[a-f0-9]{64}$/.test(magicToken))return json({error:"Lien de connexion invalide ou expiré."},401,origin);
      try{
        const link=await env.DB.prepare("SELECT id FROM admin_magic_links WHERE token_hash=? AND used_at IS NULL AND expires_at>CURRENT_TIMESTAMP LIMIT 1").bind(await sha(magicToken)).first();
        if(!link)return json({error:"Ce lien a expiré ou a déjà été utilisé. Demandez un nouveau courriel de commande."},401,origin);
        const sessionToken=randomHex(32),sessionId=uid(),expiresAt=sqliteUtc(Date.now()+4*60*60*1000);
        await env.DB.prepare("INSERT INTO admin_sessions(id,token_hash,expires_at) VALUES(?,?,?)").bind(sessionId,await sha(sessionToken),expiresAt).run();
        const consumed=await env.DB.prepare("UPDATE admin_magic_links SET used_at=CURRENT_TIMESTAMP WHERE id=? AND used_at IS NULL AND expires_at>CURRENT_TIMESTAMP").bind(link.id).run();
        if(!consumed.meta?.changes){
          await env.DB.prepare("DELETE FROM admin_sessions WHERE id=?").bind(sessionId).run();
          return json({error:"Ce lien a déjà été utilisé. Demandez un nouveau courriel de commande."},401,origin);
        }
        await env.DB.prepare("DELETE FROM admin_magic_links WHERE expires_at<=CURRENT_TIMESTAMP OR used_at IS NOT NULL").run();
        await env.DB.prepare("DELETE FROM admin_sessions WHERE expires_at<=CURRENT_TIMESTAMP OR revoked_at IS NOT NULL").run();
        return json({success:true,token:sessionToken,expires_at:new Date(Date.now()+4*60*60*1000).toISOString()},200,origin);
      }catch{
        console.error("Admin email login unavailable");
        return json({error:"La connexion par e-mail n’est pas encore disponible. Utilisez la connexion administrateur habituelle."},503,origin);
      }
    }

    if (path.startsWith("/api/admin/")) {
      if(!await hasAdminAccess(request,env)) return json({error:"Accès refusé"},401,origin);
      if(path==="/api/admin/session/logout" && request.method==="POST"){
        const token=(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
        if(token&&token!==env.ADMIN_TOKEN)await env.DB.prepare("UPDATE admin_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE token_hash=? AND revoked_at IS NULL").bind(await sha(token)).run();
        return json({success:true},200,origin);
      }
      if(path==="/api/admin/device" && request.method==="POST"){
        // Mémorise cet appareil : session longue (1 an), révocable à tout moment.
        // Le jeton administrateur principal n'est jamais enregistré sur l'appareil.
        const sessionToken=randomHex(32),days=365;
        await env.DB.prepare("INSERT INTO admin_sessions(id,token_hash,expires_at) VALUES(?,?,?)").bind(uid(),await sha(sessionToken),sqliteUtc(Date.now()+days*864e5)).run();
        const current=(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
        if(current&&current!==env.ADMIN_TOKEN)await env.DB.prepare("UPDATE admin_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE token_hash=? AND revoked_at IS NULL").bind(await sha(current)).run();
        return json({success:true,token:sessionToken,expires_at:new Date(Date.now()+days*864e5).toISOString()},200,origin);
      }
      if(path==="/api/admin/passkeys"&&request.method==="GET"){
        const result=await env.DB.prepare("SELECT id,label,created_at,last_used_at FROM admin_passkeys ORDER BY created_at DESC").all();
        return json({passkeys:result.results||[]},200,origin);
      }
      if(path==="/api/admin/passkeys/register/options"&&request.method==="POST"){
        const current=(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
        const credentials=await env.DB.prepare("SELECT credential_id FROM admin_passkeys ORDER BY created_at").all();
        const challenge=newWebAuthnChallenge(),expiresAt=sqliteUtc(Date.now()+5*60*1000);
        await env.DB.prepare("DELETE FROM admin_webauthn_challenges WHERE expires_at<=CURRENT_TIMESTAMP OR used_at IS NOT NULL").run();
        await env.DB.prepare("INSERT INTO admin_webauthn_challenges(id,challenge,challenge_type,session_token_hash,expires_at) VALUES(?,?,'register',?,?)").bind(uid(),challenge,await sha(current),expiresAt).run();
        return json({publicKey:{challenge,timeout:60000,rp:{id:adminWebAuthnRpId,name:"XWELIO SERVICES"},user:{id:bytesToBase64Url(new TextEncoder().encode("xwelio-admin")),name:"admin@xwelio.bj",displayName:"Administrateur XWELIO SERVICES"},pubKeyCredParams:[{type:"public-key",alg:-7}],attestation:"none",authenticatorSelection:{authenticatorAttachment:"platform",residentKey:"preferred",userVerification:"required"},excludeCredentials:(credentials.results||[]).map(x=>({type:"public-key",id:x.credential_id,transports:["internal"]}))}},200,origin);
      }
      if(path==="/api/admin/passkeys/register/verify"&&request.method==="POST"){
        const body=await readBody(request),credential=body?.credential,response=credential?.response;
        if(!credential||credential.type!=="public-key"||!response?.clientDataJSON||!response?.attestationObject)return json({error:"Enregistrement de clé d’accès invalide."},400,origin);
        const credentialId=clean(credential.rawId||credential.id,500),challenge=webAuthnChallengeFromClientData(response.clientDataJSON);
        if(!credentialId||credential.id!==credentialId||!challenge)return json({error:"Enregistrement de clé d’accès invalide."},400,origin);
        const current=(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
        const pending=await env.DB.prepare("SELECT id FROM admin_webauthn_challenges WHERE challenge=? AND challenge_type='register' AND session_token_hash=? AND used_at IS NULL AND expires_at>CURRENT_TIMESTAMP LIMIT 1").bind(challenge,await sha(current)).first();
        if(!pending)return json({error:"La demande d’enregistrement a expiré. Recommencez."},401,origin);
        const consumed=await env.DB.prepare("UPDATE admin_webauthn_challenges SET used_at=CURRENT_TIMESTAMP WHERE id=? AND used_at IS NULL AND expires_at>CURRENT_TIMESTAMP").bind(pending.id).run();
        if(!consumed.meta?.changes)return json({error:"La demande d’enregistrement a déjà été utilisée. Recommencez."},401,origin);
        try{
          const parsed=await extractRegistrationCredential({clientDataJSON:response.clientDataJSON,attestationObject:response.attestationObject,challenge,origin:adminWebAuthnOrigin,rpId:adminWebAuthnRpId,rawId:credentialId});
          await env.DB.prepare("INSERT INTO admin_passkeys(id,credential_id,public_key_json,sign_count,label) VALUES(?,?,?,?,?)").bind(uid(),parsed.credentialId,JSON.stringify(parsed.publicKeyJwk),parsed.signCount,clean(body?.label,80)||"Appareil").run();
          return json({success:true,message:"Clé d’accès enregistrée sur cet appareil."},201,origin);
        }catch{
          return json({error:"Cette clé n’a pas pu être enregistrée. Utilisez Safari sur votre iPhone et réessayez."},400,origin);
        }
      }
      const passkeyDelete=path.match(/^\/api\/admin\/passkeys\/([^/]+)$/);
      if(passkeyDelete&&request.method==="DELETE"){
        const removed=await env.DB.prepare("DELETE FROM admin_passkeys WHERE id=?").bind(decodeURIComponent(passkeyDelete[1])).run();
        return removed.meta?.changes?json({success:true},200,origin):json({error:"Clé d’accès introuvable."},404,origin);
      }
      if(path==="/api/admin/push/key" && request.method==="GET"){
        try{return json({public_key:await pushPublicKey(env)},200,origin);}
        catch{return json({error:"Les notifications ne sont pas encore activées sur le serveur."},503,origin);}
      }
      if(path==="/api/admin/push/subscribe" && request.method==="POST"){
        const body=await readBody(request);
        try{await saveSubscription(env,body?.subscription,clean(body?.label,80));}
        catch(error){return json({error:error.message||"Abonnement impossible."},400,origin);}
        return json({success:true},200,origin);
      }
      if(path==="/api/admin/push/unsubscribe" && request.method==="POST"){
        const body=await readBody(request),endpoint=clean(body?.endpoint,1000);
        if(!endpoint)return json({error:"Abonnement introuvable sur cet appareil."},400,origin);
        const removed=await env.DB.prepare("DELETE FROM admin_push_subscriptions WHERE endpoint=?").bind(endpoint).run();
        return json({success:true,removed:removed.meta?.changes||0},200,origin);
      }
      if(path==="/api/admin/push/test" && request.method==="POST"){
        const body=await readBody(request),endpoint=clean(body?.endpoint,1000);
        const sub=endpoint&&await env.DB.prepare("SELECT endpoint,p256dh,auth FROM admin_push_subscriptions WHERE endpoint=?").bind(endpoint).first();
        if(!sub)return json({error:"Cet appareil n’est pas abonné aux notifications."},404,origin);
        const status=await sendPushToSubscription(env,sub,{title:"Notifications activées",body:"Vous recevrez ici chaque nouvelle demande, candidature et paiement.",url:"/admin.html"});
        if(status<200||status>=300)return json({error:"Le service de notification a refusé l’envoi (HTTP "+status+")."},502,origin);
        return json({success:true},200,origin);
      }
      if(path==="/api/admin/test-email" && request.method==="POST"){
        const body=await readBody(request);
        if(body?.confirm!==true)return json({error:"Confirmez explicitement l’envoi d’un e-mail de test."},400,origin);
        const result=await sendMail(env,"[TEST] XWELIO SERVICES — vérification de l’envoi",`<h2>Test d’envoi XWELIO SERVICES</h2><p>Ce message confirme que le Worker a transmis un e-mail de test au service d’envoi.</p><p>Aucune demande client ni donnée D1 n’a été créée ou modifiée.</p>`);
        if(!result.sent)return json({error:"L’envoi du test a échoué. Vérifiez la configuration Resend du Worker."},502,origin);
        return json({success:true,accepted:true,message:"Le service d’envoi a accepté le message. Vérifiez la boîte de réception et les courriers indésirables."},200,origin);
      }
      const paymentCheckMatch=path.match(/^\/api\/admin\/requests\/([^/]+)\/check-payment$/);
      if(paymentCheckMatch&&request.method==="POST"){
        const row=await env.DB.prepare("SELECT * FROM service_requests WHERE id=?").bind(decodeURIComponent(paymentCheckMatch[1])).first();
        if(!row)return json({error:"Demande introuvable."},404,origin);
        const verified=await reconcileFedaPayPayment(env,row);
        if(!verified.ok)return json({error:verified.error,code:verified.code,reference:row.reference,final_amount_xof:row.final_payment_amount_xof,provider_amount_xof:verified.provider_amount_xof,provider_currency_id:verified.provider_currency_id,provider_status:verified.provider_status},verified.status,origin);
        return json({success:true,reference:row.reference,final_amount_xof:row.final_payment_amount_xof,payment_status:verified.payment_status,provider_status:verified.provider_status||verified.payment_status},200,origin);
      }
      const fulfillmentMatch=path.match(/^\/api\/admin\/requests\/([^/]+)\/fulfillment$/);
      if(fulfillmentMatch&&request.method==="POST"){
        const requestId=decodeURIComponent(fulfillmentMatch[1]),body=await readBody(request),nextStatus=clean(body?.status,40);
        const row=await env.DB.prepare(`SELECT s.id,s.reference,s.payment_status,s.status,s.fulfillment_status,s.provider_id,s.requested_provider_name,
          s.customer_email,s.customer_name,s.category,s.specialty,s.city,s.district,s.requested_date,s.requested_time,s.amount_xof,s.final_payment_amount_xof,
          COALESCE(p.business_name,p.full_name) AS provider_name
          FROM service_requests s LEFT JOIN providers p ON p.id=s.provider_id WHERE s.id=?`).bind(requestId).first();
        if(!row)return json({error:"Commande introuvable."},404,origin);
        if(row.payment_status!=="paid")return json({error:"Le suivi du prestataire est disponible uniquement après confirmation du paiement."},409,origin);
        if(["cancelled","rejected"].includes(row.status))return json({error:"Cette commande est clôturée et ne peut plus avancer dans le suivi."},409,origin);
        const next={
          awaiting_provider:{status:"sent_to_provider",column:"fulfillment_sent_at",orderStatus:"assigned",partnerStatus:"pending"},
          sent_to_provider:{status:"accepted_by_provider",column:"fulfillment_accepted_at",orderStatus:"accepted",partnerStatus:"accepted"},
          accepted_by_provider:{status:"in_progress",column:"fulfillment_processing_at",orderStatus:"in_progress",partnerStatus:"in_progress"},
          in_progress:{status:"confirmed_by_provider",column:"fulfillment_confirmed_at",orderStatus:"completed",partnerStatus:"completed"}
        }[row.fulfillment_status||"awaiting_provider"];
        if(body?.resend===true&&nextStatus===row.fulfillment_status){
          const email=await sendFulfillmentUpdateEmail(env,row,nextStatus);
          return json({success:true,reference:row.reference,fulfillment_status:nextStatus,idempotent:true,customer_email_sent:email.sent,admin_email_sent:email.admin_sent,email_reason:email.reason||null},200,origin);
        }
        if(!next)return json({error:"La prestation est déjà finalisée et enregistrée."},409,origin);
        if(nextStatus===row.fulfillment_status)return json({success:true,fulfillment_status:row.fulfillment_status,idempotent:true,customer_email_sent:false},200,origin);
        if(nextStatus!==next.status)return json({error:"Respectez l’ordre des étapes : transmettre, prise en charge, traitement, puis finalisation."},409,origin);
        if(nextStatus==="sent_to_provider"&&!row.provider_id&&!row.requested_provider_name)return json({error:"Choisissez ou attribuez un prestataire avant de transmettre cette commande."},409,origin);
        const completedAt=nextStatus==="confirmed_by_provider"?",completed_at=COALESCE(completed_at,CURRENT_TIMESTAMP)":"";
        const changed=await env.DB.prepare(`UPDATE service_requests SET status=?,partner_status=?,fulfillment_status=?,${next.column}=COALESCE(${next.column},CURRENT_TIMESTAMP),fulfillment_updated_at=CURRENT_TIMESTAMP${completedAt},updated_at=CURRENT_TIMESTAMP WHERE id=? AND payment_status='paid' AND COALESCE(fulfillment_status,'awaiting_provider')=?`).bind(next.orderStatus,next.partnerStatus,nextStatus,requestId,row.fulfillment_status||"awaiting_provider").run();
        if(!changed.meta?.changes)return json({error:"Le suivi vient d’être modifié. Actualisez la commande."},409,origin);
        const email=await sendFulfillmentUpdateEmail(env,row,nextStatus);
        return json({success:true,reference:row.reference,fulfillment_status:nextStatus,customer_email_sent:email.sent,admin_email_sent:email.admin_sent,email_reason:email.reason||null},200,origin);
      }
      const priceMatch=path.match(/^\/api\/admin\/requests\/([^/]+)\/confirm-price$/);
      if(priceMatch && request.method==="PATCH"){
        const b=await readBody(request), amount=Number(b?.amount_xof);
        if(!Number.isSafeInteger(amount)||amount<1||amount>1000000000) return json({error:"Indiquez un tarif final valide en FCFA."},400,origin);
        const row=await env.DB.prepare("SELECT id,reference,status,fedapay_transaction_id,payment_status,customer_email,customer_name FROM service_requests WHERE id=?").bind(priceMatch[1]).first();
        if(!row) return json({error:"Demande introuvable."},404,origin);
        if(row.fedapay_transaction_id||["creating","paid"].includes(row.payment_status)||["completed","cancelled","rejected"].includes(row.status)) return json({error:"Le tarif est verrouillé : paiement engagé ou prestation clôturée."},409,origin);
        const changed=await env.DB.prepare("UPDATE service_requests SET final_payment_amount_xof=?,commission_xof=?,payment_status='ready',updated_at=CURRENT_TIMESTAMP WHERE id=? AND fedapay_transaction_id IS NULL AND payment_status NOT IN ('creating','paid')").bind(amount,Math.round(amount*0.15),priceMatch[1]).run();
        if(!changed.meta?.changes)return json({error:"Un paiement vient d'être engagé. Actualisez la demande."},409,origin);
        let customerEmailSent=false;
        if(row.customer_email && env.RESEND_API_KEY && env.RESEND_FROM){
          try{
            const payLink=await createPaymentLink(env,priceMatch[1]);
            const html=brandSystemEmail(paymentReadyEmail(row.customer_name,row.reference||priceMatch[1],amount,payLink));
            const emailResult=await sendTransactionalEmail(env,row.customer_email,"Votre tarif XWELIO SERVICES est confirmé — "+(row.reference||priceMatch[1]),html);
            customerEmailSent=emailResult.sent;
          }catch(error){console.error("Customer price notification failed",error);}
        }
        return json({success:true,payment_status:"ready",final_amount_xof:amount,customer_email_sent:customerEmailSent},200,origin);
      }
      const assignMatch=path.startsWith("/api/admin/requests/") && path.endsWith("/assign") ? path.slice("/api/admin/requests/".length,-"/assign".length) : "";
      if(assignMatch && request.method==="POST"){
        const b=await readBody(request), providerId=clean(b?.provider_id,100);
        if(!providerId) return json({error:"Choisissez un prestataire."},400,origin);
        const provider=await env.DB.prepare("SELECT id,business_name,full_name,email,status FROM providers WHERE id=? AND status='approved'").bind(providerId).first();
        if(!provider) return json({error:"Prestataire introuvable ou non approuvé."},404,origin);
        const reqRow=await env.DB.prepare("SELECT id,status,provider_id FROM service_requests WHERE id=?").bind(assignMatch).first();
        if(!reqRow) return json({error:"Demande introuvable."},404,origin);
        if(!["pending","assigned"].includes(reqRow.status))return json({error:"Cette demande ne peut plus être réattribuée."},409,origin);
        await env.DB.prepare("UPDATE service_requests SET provider_id=?,status='assigned',partner_status='pending',updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(providerId,assignMatch).run();
        return json({success:true,status:"assigned",provider_id:providerId},200,origin);
      }
      if(path==="/api/admin/providers" && request.method==="GET"){
        const [partners,applications,listings,accommodations]=await Promise.all([
          env.DB.prepare(`SELECT p.id,p.full_name,p.business_name,p.phone,p.email,p.category,p.specialty,p.description,p.city,p.district,
            p.photo_url,p.price_info,p.availability,p.provider_type,p.is_available_for_delivery,p.status,p.created_at,
            'partner' AS record_type,pa.application_id,pa.is_active AS account_active,
            app.status AS application_status,app.business_address,app.rccm,app.ifu,app.media_json
            FROM providers p
            LEFT JOIN partner_accounts pa ON pa.provider_id=p.id
            LEFT JOIN provider_applications app ON app.id=pa.application_id
            ORDER BY p.created_at DESC`).all(),
          env.DB.prepare(`SELECT a.id,a.full_name,a.business_name,a.phone,a.email,a.category,a.specialty,a.description,a.city,a.district,
            a.status,a.created_at,'application' AS record_type,NULL AS provider_type,0 AS is_available_for_delivery,
            a.business_address,a.rccm,a.ifu,a.media_json
            FROM provider_applications a
            WHERE a.status<>'approved'
            ORDER BY a.created_at DESC`).all(),
          env.DB.prepare(`SELECT d.id,d.business_name AS full_name,d.business_name,d.phone,d.email,d.category,d.specialty,d.description,d.city,d.district,
            d.photo_url,d.availability_status AS availability,'directory' AS provider_type,0 AS is_available_for_delivery,
            CASE WHEN d.is_published=1 THEN 'published' ELSE 'unpublished' END AS status,d.created_at,
            'directory' AS record_type,d.is_published,d.verification_status,d.is_xwelio_partner,d.source_url,d.website,d.coverage_areas
            FROM directory_listings d ORDER BY d.created_at DESC`).all(),
          env.DB.prepare(`SELECT a.id,a.title,a.title AS full_name,a.title AS business_name,a.contact_phone AS phone,NULL AS email,
            'Appartements meublés' AS category,'' AS specialty,a.description,a.city,a.district,a.photo_url,
            a.price_amount,a.price_period,a.is_available,a.is_published,
            'accommodation' AS provider_type,0 AS is_available_for_delivery,
            CASE WHEN a.is_published=1 AND a.is_available=1 THEN 'available' WHEN a.is_published=1 THEN 'unavailable' ELSE 'unpublished' END AS status,
            a.created_at,'accommodation' AS record_type
            FROM accommodations a ORDER BY a.created_at DESC`).all()
        ]);
        const combined=[
          ...(partners.results||[]),
          ...(applications.results||[]),
          ...(listings.results||[]),
          ...(accommodations.results||[])
        ];
        return json({providers:combined,count:combined.length,counts:{
          partners:(partners.results||[]).length,
          applications:(applications.results||[]).length,
          directory:(listings.results||[]).length,
          accommodations:(accommodations.results||[]).length
        }},200,origin);
      }
      const providerEditMatch=path.match(/^\/api\/admin\/providers\/([^/]+)$/);
      if(providerEditMatch && request.method==="PATCH"){
        const body=await readBody(request),id=decodeURIComponent(providerEditMatch[1]),sets=[],args=[];
        const fields={full_name:160,business_name:160,phone:50,email:180,category:120,specialty:160,description:4000,city:100,district:200,price_info:200,availability:100};
        for(const [key,max] of Object.entries(fields)){
          if(body?.[key]===undefined)continue;
          const value=clean(body[key],max);
          if(["full_name","phone","category","specialty","city"].includes(key)&&!value)return json({error:"Le nom, le téléphone, la catégorie, la spécialité et la ville sont obligatoires."},400,origin);
          if(key==="email"&&value&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))return json({error:"Adresse e-mail invalide."},400,origin);
          sets.push(key+"=?");args.push(value||null);
        }
        if(body?.provider_type!==undefined){
          if(!["professional","courier"].includes(body.provider_type))return json({error:"Type de prestataire invalide."},400,origin);
          sets.push("provider_type=?");args.push(body.provider_type);
        }
        if(body?.is_available_for_delivery!==undefined){
          if(typeof body.is_available_for_delivery!=="boolean")return json({error:"La disponibilité livraison doit être un booléen."},400,origin);
          sets.push("is_available_for_delivery=?");args.push(body.is_available_for_delivery?1:0);
        }
        if(!sets.length)return json({error:"Aucune modification."},400,origin);
        const changed=await env.DB.prepare("UPDATE providers SET "+sets.join(",")+" WHERE id=?").bind(...args,id).run();
        if(!changed.meta?.changes)return json({error:"Prestataire introuvable."},404,origin);
        return json({success:true,changes:changed.meta.changes},200,origin);
      }
      const accommodationMatch=path.match(/^\/api\/admin\/accommodations\/([^/]+)$/);
      if(accommodationMatch && request.method==="PATCH"){
        const body=await readBody(request),id=decodeURIComponent(accommodationMatch[1]),sets=[],args=[];
        for(const [key,max] of Object.entries({title:180,city:100,district:200,description:4000,contact_phone:50})){
          if(body?.[key]===undefined)continue;
          const value=clean(body[key],max);
          if(["title","city"].includes(key)&&!value)return json({error:"Le nom et la ville sont obligatoires."},400,origin);
          sets.push(key+"=?");args.push(value||null);
        }
        if(body?.price_amount!==undefined){
          const amount=body.price_amount===""||body.price_amount===null?null:Number(body.price_amount);
          if(amount!==null&&(!Number.isSafeInteger(amount)||amount<1||amount>1000000000))return json({error:"Indiquez un tarif valide."},400,origin);
          sets.push("price_amount=?");args.push(amount);
        }
        if(body?.price_period!==undefined){
          if(!["day","week","month"].includes(body.price_period))return json({error:"Période de tarif invalide."},400,origin);
          sets.push("price_period=?");args.push(body.price_period);
        }
        for(const key of ["is_available","is_published"]){
          if(body?.[key]===undefined)continue;
          if(typeof body[key]!=="boolean")return json({error:"Les indicateurs de disponibilité doivent être des booléens."},400,origin);
          sets.push(key+"=?");args.push(body[key]?1:0);
        }
        if(!sets.length)return json({error:"Aucune modification."},400,origin);
        const changed=await env.DB.prepare("UPDATE accommodations SET "+sets.join(",")+" WHERE id=?").bind(...args,id).run();
        if(!changed.meta?.changes)return json({error:"Logement introuvable."},404,origin);
        return json({success:true,changes:changed.meta.changes},200,origin);
      }
      if(path==="/api/admin/applications" && request.method==="GET"){
        const r=await env.DB.prepare("SELECT * FROM provider_applications ORDER BY created_at DESC LIMIT 300").all(); return json({applications:r.results||[]},200,origin);
      }
      if(path==="/api/admin/requests" && request.method==="GET"){
        const r=await env.DB.prepare("SELECT * FROM service_requests ORDER BY created_at DESC LIMIT 300").all(); return json({requests:r.results||[]},200,origin);
      }
      if(path==="/api/admin/commissions" && request.method==="GET"){
        const r=await env.DB.prepare(`SELECT c.*,
          c.service_request_id AS request_id,
          c.gross_amount_fcfa AS amount_xof,
          c.commission_amount_fcfa AS commission_xof,
          c.provider_net_amount_fcfa AS provider_amount_xof,
          c.commission_status AS status,
          p.business_name,p.full_name,p.phone,s.reference,s.customer_name
          FROM provider_commissions c
          LEFT JOIN providers p ON p.id=c.provider_id
          LEFT JOIN service_requests s ON s.id=c.service_request_id
          ORDER BY c.created_at DESC LIMIT 500`).all();
        return json({commissions:r.results||[]},200,origin);
      }
      const paidMatch=path.match(/^\/api\/admin\/commissions\/([^/]+)\/paid$/);
      if(paidMatch && request.method==="PATCH"){
        const r=await env.DB.prepare("UPDATE provider_commissions SET commission_status='paid',payment_status='paid',paid_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=? AND commission_status='due'").bind(paidMatch[1]).run();
        if(!r.meta?.changes)return json({error:"Commission introuvable ou déjà réglée."},404,origin);
        return json({success:true,status:"paid"},200,origin);
      }
      const courierMatch=path.match(/^\/api\/admin\/providers\/([^/]+)\/delivery-availability$/);
      if(courierMatch && request.method==="PATCH"){
        const b=await readBody(request); if(typeof b?.is_available_for_delivery!=="boolean") return json({error:"is_available_for_delivery doit être un booléen."},400,origin);
        const r=await env.DB.prepare("UPDATE providers SET provider_type='courier',is_available_for_delivery=? WHERE id=?").bind(b.is_available_for_delivery?1:0,courierMatch[1]).run();
        return json({success:true,changes:r.meta?.changes||0},200,origin);
      }
      const match=path.match(/^\/api\/admin\/applications\/([^/]+)\/(approve|reject)$/);
      if(match && request.method==="POST"){
        const applicationId=match[1], action=match[2];
        const application=await env.DB.prepare("SELECT * FROM provider_applications WHERE id=?").bind(applicationId).first();
        if(!application) return json({error:"Candidature introuvable."},404,origin);
        if(action==="reject"){
          await env.DB.prepare("UPDATE provider_applications SET status='rejected' WHERE id=?").bind(applicationId).run();
          return json({success:true,status:"rejected"},200,origin);
        }
        if(application.status==="approved") return json({success:true,status:"approved",message:"Cette candidature est déjà validée."},200,origin);
        const providerId=uid(), courier=delivery(application.category)||delivery(application.specialty);
        await env.DB.prepare(`INSERT INTO providers
          (id,full_name,business_name,phone,email,category,specialty,description,city,district,status,provider_type,is_available_for_delivery)
          VALUES(?,?,?,?,?,?,?,?,?,?,'approved',?,0)`)
          .bind(providerId,application.full_name,application.business_name,application.phone,application.email,application.category,application.specialty,application.description,application.city,application.district,courier?"courier":"professional").run();
        await env.DB.prepare("UPDATE provider_applications SET status='approved' WHERE id=?").bind(applicationId).run();
        return json({success:true,status:"approved",provider_id:providerId,provider_type:courier?"courier":"professional"},200,origin);
      }
    }
    return json({error:"Route introuvable",path,method:request.method},404,origin);
  } catch(e) {
    console.error("XWELIO SERVICES API",e);
    return json({error:"Erreur interne du serveur. Contactez XWELIO SERVICES si le problème persiste."},500,origin);
  }
 }
};