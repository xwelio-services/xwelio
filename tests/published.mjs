import {chromium} from "playwright";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import vm from "node:vm";
import assert from "node:assert/strict";
import worker from "../worker.js";
import {database} from "./database.mjs";

const root=path.resolve(".wrangler/site");
const files=fs.readdirSync(root,{recursive:true}).filter(f=>fs.statSync(path.join(root,f)).isFile());
const htmlFiles=files.filter(f=>f.endsWith(".html"));
const broken=[];
const privatePages=new Set(["admin.html","espace-partenaire.html","activation-partenaire.html","candidature-partenaire.html","paiement.html"]);
const originalPage=file=>{
 const privatePath=path.resolve(file),publicPath=path.resolve("site-public",file);
 if(privatePages.has(file)&&fs.existsSync(privatePath))return privatePath;
 if(fs.existsSync(publicPath))return publicPath;
 return fs.existsSync(privatePath)?privatePath:null;
};
const section=(html,tag)=>html.match(new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}>`,"i"))?.[0]||"";
for(const file of htmlFiles){
 const text=fs.readFileSync(path.join(root,file),"utf8");
  const sourcePath=originalPage(file);
  if(sourcePath&&file!=="demande-service.html"){
   const original=fs.readFileSync(sourcePath,"utf8");
   for(const tag of ["header","footer"])assert.equal(section(text,tag),section(original,tag),file+" must preserve its original "+tag+" and logo");
  }
 for(const match of text.matchAll(/(?:src|href)=["']([^"']+)["']/g)){
  const href=match[1].replaceAll("&amp;","&");
  if(/^(?:https?:|\/\/|tel:|mailto:|data:|javascript:|#)/.test(href)||href.includes("${"))continue;
   if(href.startsWith("/cdn-cgi/"))continue;
  const target=new URL(href,"http://test/"+file).pathname;
  if(!fs.existsSync(path.join(root,target==="/"?"index.html":decodeURIComponent(target.slice(1)))))broken.push(file+": "+href);
 }
 for(const m of text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
  if(/application\/ld\+json/.test(m[1])){JSON.parse(m[2]);continue;}
  new vm.Script(m[2],{filename:file});
 }
}
for(const file of files.filter(f=>f.endsWith(".js")))new vm.Script(fs.readFileSync(path.join(root,file),"utf8"),{filename:file});
for(const file of files.filter(f=>/\.(?:js|html)$/.test(f))){
 const text=fs.readFileSync(path.join(root,file),"utf8");
 for(const m of text.matchAll(/["'`](\/?[a-zA-Z0-9_-]+\.html)(?:[?"'`])/g)){
  if(!fs.existsSync(path.join(root,m[1].replace(/^\//,""))))broken.push(file+": "+m[1]);
 }
}
assert.deepEqual(broken,[],"Published local navigation/assets must not disappear");
assert.ok(!files.some(f=>/worker\.js|schema\.sql|\.dev\.vars|wrangler\.toml|deployed-schema/.test(f)),"Never publish backend/config/schema files");
const adminDirectoryRows=JSON.parse(fs.readFileSync(path.join(root,"assets/annuaire-complet.json"),"utf8"));
assert.ok(adminDirectoryRows.length>=5489&&adminDirectoryRows.some(row=>row.id==="public-cotonou-1")&&adminDirectoryRows.some(row=>row.id==="hotel-azalai-cotonou")&&adminDirectoryRows.some(row=>row.business_name==="STALIDOR PRESTIGE"&&row.category==="Appartements meublés"&&row.city==="Cotonou"),"The published admin directory must include the complete public catalogue, curated listings and STALIDOR PRESTIGE in Cotonou apartments.");
assert.ok(fs.readFileSync(path.join(root,"admin.html"),"utf8").includes("assets/annuaire-complet.json"),"The admin directory must load the full published catalogue.");
assert.equal(fs.readFileSync(path.join(root,"styles.css"),"utf8"),fs.readFileSync("site-public/styles.css","utf8"));
const homeHtml=fs.readFileSync(path.join(root,"index.html"),"utf8");
assert.ok(homeHtml.includes("heritage-slideshow"),"Keep the actual published homepage");
assert.doesNotMatch(homeHtml,/slides-credits-link|>Crédits photos</,"Photo credits must not appear beside the homepage slideshow");
assert.match(homeHtml,/<div class="footer-bottom">[\s\S]*?<a href="credits-photos\.html">Sources des images<\/a>/,"Keep required photo attribution accessible from the footer");
console.log(`PASS published site: ${htmlFiles.length} pages, local links/assets, scripts, original styles and public-only output`);
if(process.argv.includes("--static-only"))process.exit(0);

// The recorded schema contains CREATE TABLE metadata only. All rows below are
// synthetic, in memory. Production API requests and third-party traffic are blocked.
const {db,sql}=database({snapshot:"tests/fixtures/deployed-schema.json"});
sql.exec(fs.readFileSync("migrations/0008_admin_email_login.sql","utf8"));
sql.exec(fs.readFileSync("migrations/0009_directory_quotes_media.sql","utf8"));
sql.exec(fs.readFileSync("migrations/0010_payment_link_token.sql","utf8"));
sql.exec(fs.readFileSync("migrations/0011_admin_devices_push.sql","utf8"));
sql.exec(fs.readFileSync("migrations/0012_requested_providers.sql","utf8"));
sql.exec(fs.readFileSync("migrations/0013_payment_attempts.sql","utf8"));
sql.exec(fs.readFileSync("migrations/0014_admin_passkeys.sql","utf8"));
sql.exec(fs.readFileSync("migrations/0015_payment_confirmation_email.sql","utf8"));
sql.exec(fs.readFileSync("migrations/0016_order_fulfillment_tracking.sql","utf8"));
sql.exec(fs.readFileSync("migrations/0017_provider_processing_step.sql","utf8"));
const env={DB:db,ADMIN_TOKEN:"published-browser-test-only"};
const outboundEmails=[];
let adminPushCalls=0;
let fedapayCreates=0,fedapayMode="",fedapayPhone="",fedapayPushPhone="",providerPaymentStatus="pending";
let adminPaymentStatus="pending";
globalThis.fetch=async(url,options={})=>{
 if(String(url)==="https://api.resend.com/emails"){
  outboundEmails.push(JSON.parse(options.body));
  return Response.json({id:"synthetic-email"});
 }
 if(String(url).startsWith("https://push.example.test/")){
  adminPushCalls++;return new Response(null,{status:201});
 }
 if(String(url).startsWith("https://sandbox-api.fedapay.com/v1/transactions")){
  if(String(url).endsWith("/token"))return Response.json({token:{url:"https://sandbox-checkout.fedapay.com/test"}});
  if(String(url).endsWith("/transactions")&&options.method==="POST"){
    fedapayCreates++;const payload=JSON.parse(options.body);fedapayMode=payload.mode;fedapayPhone=payload.customer.phone_number.number;
     return Response.json({"v1/transaction":{id:777+fedapayCreates}});
  }
  if(/\/transactions\/\d+$/.test(String(url))){
    const id=Number(String(url).split("/").at(-1));
    return Response.json({"v1/transaction":{id,amount:18000,currency_id:17,status:providerPaymentStatus}});
   }
   if(String(url).endsWith("/transactions/admin-check-transaction")){
    return Response.json({"v1/transaction":{id:"admin-check-transaction",amount:18000,currency_id:17,status:adminPaymentStatus}});
  }
 }
 if(String(url).startsWith("https://sandbox-api.fedapay.com/v1/")&&["/mtn_open","/moov","/sbin"].some(path=>String(url).endsWith(path))){
  fedapayPushPhone=JSON.parse(options.body).phone_number.number;
  return Response.json({message:"Payment requested"});
 }
 throw Error("Unexpected external request in the isolated browser test: "+url);
};
const media=new Map();
env.MEDIA_BUCKET={
 async put(key,value){media.set(key,value);},
 async delete(key){media.delete(key);},
 async get(key){return media.has(key)?{body:media.get(key)}:null;}
};
const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg"};
const server=http.createServer((req,res)=>{
 const pathname=decodeURIComponent(new URL(req.url,"http://test").pathname);
 const file=path.resolve(root,"."+(pathname==="/" ? "/index.html" : pathname));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 res.writeHead(200,{"Content-Type":types[path.extname(file)]||"application/octet-stream"});fs.createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.XWELIO_CHROMIUM_PATH?{executablePath:process.env.XWELIO_CHROMIUM_PATH}:{}),args:["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"]});
const errors=[];
let adminTestMailCalls=0;
const adminLogoutResponses=[];
async function context(viewport){
 const ctx=await browser.newContext({viewport});ctx.setDefaultTimeout(20000);ctx.setDefaultNavigationTimeout(60000);
 await ctx.route("**/*",async route=>{
  const r=route.request(),url=new URL(r.url());
  if(url.hostname==="xwelio-api.xwelio-services.workers.dev"){
    if(url.pathname==="/api/admin/test-email")adminTestMailCalls++;
   if(url.pathname==="/api/providers"&&url.searchParams.get("category")==="Livraison"){
    await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({providers:[{id:"delivery-test-1",business_name:"Coursier Test",category:"Livraison",specialty:"Livraison de colis",city:"Cotonou",record_type:"directory"}]})});return;
   }
    if(url.pathname==="/api/providers"&&url.searchParams.get("category")==="Nettoyage"&&url.searchParams.get("city")==="Cotonou"){
     await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({providers:[{id:"client-selected-test",business_name:"Prestataire Démo",category:"Nettoyage",specialty:"Nettoyage à domicile",city:"Cotonou",district:"Fidjrossè",availability:"Disponible",record_type:"partner"}]})});return;
    }
    const response=await worker.fetch(new Request(r.url(),{method:r.method(),headers:r.headers(),body:r.postDataBuffer()||undefined}),env);
    if(url.pathname==="/api/admin/session/logout")adminLogoutResponses.push({status:response.status,primaryToken:r.headers()["authorization"]==="Bearer "+env.ADMIN_TOKEN});
   await route.fulfill({status:response.status,headers:{...Object.fromEntries(response.headers),"Access-Control-Allow-Origin":base},body:Buffer.from(await response.arrayBuffer())});return;
  }
   if(url.hostname==="sandbox-checkout.fedapay.com"){
    await route.fulfill({status:200,contentType:"text/html",body:"<!doctype html><title>FedaPay sandbox test</title><p>Sandbox checkout stub</p>"});return;
   }
    if(url.hostname==="cdn.fedapay.com"&&url.pathname==="/checkout.js"){
      await route.fulfill({status:200,contentType:"application/javascript",body:"window.FedaPay={init:function(o){window.__xwelioCheckout={publicKey:o.public_key,environment:o.environment,mode:o.mode,transaction:o.transaction,container:o.container};document.querySelector(o.container).innerHTML='<div data-fedapay-widget=\"ready\">Checkout sécurisé de test</div>';}};"});return;
    }
  if(url.origin!==base){await route.abort();return;}
  await route.continue();
 });
 ctx.on("page",p=>p.on("pageerror",e=>errors.push(new URL(p.url()).pathname+": "+e.message)));
 return ctx;
}
async function confirmPrice(id){
 const r=await worker.fetch(new Request("https://test.invalid/api/admin/requests/"+id+"/confirm-price",{method:"PATCH",headers:{"Content-Type":"application/json",Authorization:"Bearer "+env.ADMIN_TOKEN},body:JSON.stringify({amount_xof:18000})}),env);
 assert.equal(r.status,200);
}
try{
 const ctx=await context({width:1365,height:900}),page=await ctx.newPage();
 await page.goto(base+"/connexion.html?espace=client&action=register");
 const form=page.locator("#registerForm");
 for(const [name,value] of Object.entries({full_name:"Client Public",email:"public@example.invalid",phone:"0197340000",password:"Public-browser-password-42",password_confirm:"Public-browser-password-42"}))await form.locator(`[name="${name}"]`).fill(value);
 await form.locator('button[type="submit"]').click();
 await page.locator("#customerDashboard:not([hidden])").waitFor();
  assert.equal(await page.evaluate(()=>localStorage.getItem("xwelio_customer_token")),null,"Customer auth is never persisted in localStorage");
  assert.ok(await page.evaluate(()=>sessionStorage.getItem("xwelio_customer_token")),"Customer auth stays in the current tab session");
  await page.reload();await page.locator("#customerDashboard:not([hidden])").waitFor();
  const freshContext=await context({width:1365,height:900}),freshPage=await freshContext.newPage();
  await freshPage.goto(base+"/connexion.html?espace=client");
  await freshPage.locator("#loginForm").waitFor();
  assert.equal(await freshPage.locator("#customerDashboard").isVisible(),false,"A new browser context must authenticate again");
  await freshContext.close();
 await page.goto(base+"/connexion.html?espace=client#client/profile");
 await page.locator("#profileAddress").fill("Adresse navigateur");
 await page.locator("#profilePhone").fill("0197340000");
 await page.locator('#customerProfileForm button[type="submit"]').click();
 await page.waitForFunction(()=>document.querySelector("#profileFormMessage")?.textContent.includes("mises à jour"));
 assert.equal(sql.prepare("SELECT address FROM customer_accounts WHERE email='public@example.invalid'").get().address,"Adresse navigateur");
 console.log("PASS published browser: existing account UI, registration, persistent login and profile editing");
   await page.goto(base+"/espace-client.html");await page.locator("#customerDashboard:not([hidden])").waitFor();
    await page.locator('[data-client-page="requests"]').click();await page.waitForURL("**/connexion.html?espace=client&page=requests");await page.locator("#clientPageRequests:not([hidden])").waitFor();
   assert.match(await page.locator("#clientRequestsTitle").innerText(),/Mes demandes/);
   console.log("PASS published browser: existing client session is restored from the client-space entry point");
 await page.goto(base+"/nouvelle-demande.html");
 await page.waitForFunction(()=>Boolean(document.querySelector("#clientNewRequestForm")?.dataset.name));
 await page.locator("#clientRequestCategory").selectOption("Nettoyage");
 await page.locator("#clientRequestSpecialty").selectOption({label:"Nettoyage à domicile"});
 await page.locator("#clientRequestCity").fill("Cotonou");
 await page.locator("#clientRequestDistrict").fill("Test");
  await page.waitForFunction(()=>Boolean(document.querySelector('#clientRequestProviders input[name="clientProviderChoice"]')));
  await page.locator('#clientRequestProviders input[name="clientProviderChoice"]').first().check();
  await page.locator("#clientSelectedProvider:not([hidden])").waitFor();
  assert.equal(await page.locator("#clientRequestLocation").isVisible(),false,"Commune and district hide after provider selection");
  assert.match(await page.locator("#clientSelectedProvider").innerText(),/Prestataire Démo/);
  assert.doesNotMatch(await page.locator("#clientSelectedProvider").innerText(),/Fiche d’annuaire public|Partenaire XWELIO SERVICES/);
  await page.locator("#changeClientProvider").click();
  assert.equal(await page.locator("#clientRequestLocation").isVisible(),true,"Changing the provider restores commune and district");
 await page.locator("#clientRequestDescription").fill("Demande publiée isolée.");
 await page.locator("#clientRequestDate").fill("2030-01-10");
 await page.locator("#clientRequestTime").selectOption("09:30");
 await page.locator('#clientNewRequestForm button[type="submit"]').click();
 await page.waitForURL("**/recapitulatif.html");
 const request=sql.prepare("SELECT id,requested_date,requested_time FROM service_requests ORDER BY rowid DESC LIMIT 1").get();
 assert.equal(request.requested_date,"2030-01-10");assert.equal(request.requested_time,"09:30");
 await page.goto(base+"/demande-client.html?id="+request.id);
 await page.locator('#editRequestForm textarea[name="description"]').fill("Description corrigée.");
 await Promise.all([page.waitForResponse(r=>r.url().endsWith("/update")&&r.status()===200),page.locator('#editRequestForm button[type="submit"]').click()]);
 assert.equal(sql.prepare("SELECT description FROM service_requests WHERE id=?").get(request.id).description,"Description corrigée.");
  await confirmPrice(request.id);
  await page.goto(base+"/demande-client.html?id="+request.id);
  await page.locator("#requestPay").waitFor();
  await page.locator("#cancelRequest").waitFor();
  await page.locator("#contactSupportDetail").waitFor();
  assert.match(await page.locator("#requestDetailContent").innerText(),/18\s?000 FCFA/);
  await page.locator("#requestPay").click();await page.waitForURL("**/paiement.html?request_id="+request.id+"*");
  await page.goto(base+"/demande-client.html?id="+request.id);
  await page.locator("#contactSupportDetail").click();
  await page.locator("#requestSupportView:not([hidden])").waitFor();
  await page.locator("#requestBack").click();
  await page.locator("#cancelRequest").click();await page.locator("#confirmCancelRequest").click();
 await page.locator("#requestCancelledView:not([hidden])").waitFor();
 assert.equal(sql.prepare("SELECT status FROM service_requests WHERE id=?").get(request.id).status,"cancelled");
  console.log("PASS published browser: request detail shows secure payment, cancel and support options");
   const trackedCustomer=sql.prepare("SELECT id FROM customer_accounts WHERE email='public@example.invalid'").get();
   const trackingId="published-track-order";
   sql.prepare("INSERT INTO service_requests(id,reference,customer_name,phone,category,specialty,description,city,district,status,customer_id,requested_provider_name,requested_provider_kind,final_payment_amount_xof,commission_xof,payment_status,payment_method) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run(trackingId,"XW-TRACK-TEST-01","Client Public","0197340000","Livraison","Livraison de colis","Commande de test payée","Cotonou","Test","assigned",trackedCustomer.id,"INOVA EXPRESS","directory",10000,1500,"paid","mtn");
   await page.goto(base+"/espace-client.html");await page.locator("#customerDashboard:not([hidden])").waitFor();
   await page.locator('[data-client-page="requests"]').click();
   const trackedCard=page.locator("#customerOrders .customer-order").filter({hasText:"XW-TRACK-TEST-01"});
   await trackedCard.waitFor();
   assert.match(await trackedCard.innerText(),/Suivi de la commande[\s\S]*À transmettre au prestataire/i);
   assert.match(await trackedCard.locator(".customer-order-open").innerText(),/Suivre ma commande/);
   await trackedCard.locator(".customer-order-open").click();
   await page.locator(".fulfillment-tracking").waitFor();
    assert.match(await page.locator(".fulfillment-tracking").innerText(),/Paiement confirmé[\s\S]*Transmise au prestataire[\s\S]*Prise en charge[\s\S]*En cours de traitement[\s\S]*Finalisée et enregistrée/);
   await page.locator("#refreshOrderTracking").click();
   await page.waitForFunction(()=>document.querySelector("#requestDetailMessage")?.textContent.includes("suivi de votre commande est à jour"));
   console.log("PASS published browser: paid client orders expose a follow-up button and refreshable provider timeline");
  await page.goto(base+"/nouvelle-demande.html");
  await page.locator("#clientRequestCategory").selectOption("Appartements meublés");
  await page.locator("#clientRequestCity").fill("Cotonou");
  await page.locator("#clientRequestProviderSearch").fill("STALIDOR PRESTIGE");
  const stalidorChoice=page.locator('#clientRequestProviders input[name="clientProviderChoice"][value="public-reference-stalidor-prestige-cotonou"]');
  await stalidorChoice.waitFor();
  await stalidorChoice.check();
  assert.match(await page.locator("#clientSelectedProvider").innerText(),/STALIDOR PRESTIGE/);
  assert.match(await page.locator("#clientSelectedProvider").innerText(),/Cotonou/);
  await page.goto(base+"/recherche.html?service=appartements-meubles&detail=appartements-meubles");
  const publicStalidor=page.locator("#categoryProviderDirectory .directory-provider-card").filter({hasText:"STALIDOR PRESTIGE"});
  await publicStalidor.waitFor();
  assert.match(await publicStalidor.innerText(),/Cotonou/);
  console.log("PASS published browser: full directory search exposes STALIDOR PRESTIGE for Cotonou apartments");
 const mobile=await context({width:390,height:844}),phone=await mobile.newPage();
  await phone.goto(base+"/index.html");
  await phone.waitForFunction(()=>{const img=document.querySelector(".heritage-slideshow .heritage-slide.is-active img");return Boolean(img&&img.complete&&img.naturalWidth>0);});
   const firstSlide=await phone.locator(".heritage-slideshow .heritage-slide.is-active img").getAttribute("src");
   await phone.waitForFunction((previous)=>{const img=document.querySelector(".heritage-slideshow .heritage-slide.is-active img");return Boolean(img&&img.getAttribute("src")!==previous&&img.complete&&img.naturalWidth>0);},firstSlide,{timeout:12000});
   const transitionFrames=await phone.evaluate(async()=>{const slides=[...document.querySelectorAll(".heritage-slideshow .heritage-slide")],states=[];for(let i=0;i<24;i++){await new Promise(requestAnimationFrame);states.push(slides.some(s=>{const img=s.querySelector("img"),style=getComputedStyle(s);return style.visibility==="visible"&&Number(style.opacity)>0&&img?.naturalWidth>0;}));}return states;});
   assert.ok(transitionFrames.every(Boolean),"At every sampled frame, a loaded slideshow image remains visible during transition");
  const slideshow=await phone.evaluate(()=>({background:getComputedStyle(document.querySelector(".heritage-slideshow")).backgroundColor,width:document.querySelector(".heritage-slideshow .heritage-slide.is-active img").naturalWidth}));
  assert.equal(slideshow.background,"rgb(233, 237, 239)","The slideshow must use the neutral loading background even when a more specific legacy rule exists");
  assert.ok(slideshow.width>0,"The active slideshow photo is loaded");
  await phone.locator(".menu-toggle").click();
  assert.equal(await phone.locator(".menu-toggle").getAttribute("aria-expanded"),"true");
  await phone.locator('.main-nav a[href="partenaires.html"]').click();
  await phone.waitForURL("**/partenaires.html");
  await phone.goto(base+"/demande-service.html?service=nettoyage");
  await phone.waitForURL("**/reservation.html?service=nettoyage");
  await phone.goto(base+"/reservation.html?service=nettoyage&provider=client-selected-test&providerName=Prestataire%20D%C3%A9mo&providerCity=Cotonou&providerDistrict=Fidjross%C3%A8");
  await phone.waitForFunction(()=>document.querySelector("#prefilledProviderLabel")?.textContent.includes("Prestataire Démo"));
  assert.equal(await phone.locator(".xwelio-request-location").isVisible(),false,"A chosen public-directory provider hides manual location fields");
  assert.match(await phone.locator("#prefilledProviderLabel").innerText(),/Cotonou.*Fidjrossè|Fidjrossè.*Cotonou/);
  console.log("PASS published browser: original menu remains intact and legacy request URL reaches the current booking flow");
 await phone.goto(base+"/reservation.html?service=nettoyage");
 await phone.waitForFunction(()=>document.querySelector("#serviceSelect")?.value==="Nettoyage");
 for(const [name,value] of Object.entries({name:"Invité Public",phone:"0197340000",email:"guest@example.invalid"}))await phone.locator(`#bookingForm [name="${name}"]`).fill(value);
 await phone.locator("#requestCity").fill("Cotonou");await phone.locator("#requestArea").fill("Test");
 await phone.locator("#requestedDate").fill("2030-01-11");await phone.locator("#requestedTime").selectOption("10:00");
 await phone.locator("#bookingDetails").fill("Réservation mobile isolée.");
 const before=sql.prepare("SELECT COUNT(*) AS n FROM service_requests").get().n;
  await phone.locator('#bookingForm button[type="submit"]').click();await phone.waitForURL("**/recapitulatif.html");
  await phone.locator(".recap-summary-section h2").first().waitFor();
  assert.match(await phone.locator("#bookingSummary").innerText(),/Service|Nettoyage/);
  assert.equal(await phone.locator("#confirmBookingRequest").innerText(),"Confirmer ma demande");
  const recapLayout=await phone.evaluate(()=>{
    const rect=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:r.height};};
    return {card:rect("#bookingSummary"),actions:rect(".recap-actions"),footer:rect(".footer"),scrollHeight:document.documentElement.scrollHeight,viewport:window.innerHeight};
  });
  assert.ok(recapLayout.card.height>160,"The full request summary remains visible");
  assert.ok(recapLayout.card.bottom<=recapLayout.actions.top+1,"Confirmation buttons do not cover the summary");
  assert.ok(recapLayout.actions.bottom<=recapLayout.footer.top+1,"The footer follows the confirmation actions");
  assert.ok(recapLayout.scrollHeight>recapLayout.viewport,"The long mobile recap remains scrollable");
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM service_requests").get().n,before);
 await phone.locator("#confirmBookingRequest").click();await phone.waitForURL("**/demande-confirmee.html");
 const guest=sql.prepare("SELECT id FROM service_requests ORDER BY rowid DESC LIMIT 1").get();
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM service_requests").get().n,before+1);
  env.FEDAPAY_SECRET_KEY="synthetic-sandbox-only";env.FEDAPAY_ENV="sandbox";
 await confirmPrice(guest.id);await phone.reload();
 await phone.locator("#openPayment:not([hidden])").click();
 await phone.waitForURL("**/paiement.html?**");
  await phone.waitForFunction(()=>document.querySelector("#payAmount")?.textContent.includes("18"));
 assert.ok(!phone.url().includes("access_token"));
   assert.equal(await phone.locator("#methodCard").count(),0,"Card payment is removed");
   assert.equal(await phone.locator("#phoneField").isVisible(),false,"The phone field stays hidden until an operator is selected");
   assert.equal(await phone.locator("#payPhone").inputValue(),"","The request contact number is never prefilled for payment");
   await phone.locator('label[for="methodCeltiis"]').click();
   assert.equal(await phone.locator("#phoneField").isVisible(),true,"Selecting an operator reveals its phone field");
   assert.equal(await phone.evaluate(()=>document.activeElement?.id),"payPhone","Selecting an operator opens the phone input");
   await phone.locator("#payPhone").fill("0197340001");
   await phone.locator("#payButton").click();
   await phone.waitForFunction(()=>document.querySelector("#payPhone")?.value==="");
   assert.equal(await phone.locator("#payButton").innerText(),"Procéder au paiement");
   assert.equal(fedapayCreates,1,"The local payment starts one FedaPay transaction");
   assert.equal(fedapayMode,"sbin","Celtiis Cash uses FedaPay's Celtiis mode");
   assert.equal(fedapayPhone,"0197340001");assert.equal(fedapayPushPhone,"0197340001");
   assert.equal(await phone.locator("#fedapayEmbed").count(),0,"No FedaPay checkout interface is shown to the customer");
   await phone.reload();
   await phone.waitForFunction(()=>document.querySelector("#payForm")?.hidden===false);
   assert.equal(await phone.locator("#methodCeltiis").isChecked(),true,"The last operator remains selected after refresh");
   assert.equal(await phone.locator("#payButton").innerText(),"Procéder au paiement","The retry action keeps the requested label after refresh");
   assert.equal(await phone.locator("#payPhone").inputValue(),"","The payment number is not restored after refresh");
   await phone.locator('label[for="methodMoov"]').click();
   assert.equal(await phone.evaluate(()=>document.activeElement?.id),"payPhone");
   await phone.locator("#payPhone").fill("0197340002");
   await phone.locator("#payButton").click();
   await phone.waitForFunction(()=>document.querySelector("#payPhone")?.value==="");
   assert.equal(fedapayCreates,2,"A pending payment can be replaced after refresh");
   assert.equal(fedapayMode,"moov");assert.equal(fedapayPhone,"0197340002");assert.equal(fedapayPushPhone,"0197340002");
   providerPaymentStatus="approved";
   await phone.locator("#checkButton").click();
  await phone.waitForFunction(()=>document.querySelector("#paymentStatus strong")?.textContent==="Paiement confirmé");
   console.log("PASS published browser: operator-first Celtiis payment, manual number entry, no card checkout, verified status");
 await phone.goto(base+"/devenir-partenaire.html");
 const partnerForm=phone.locator("#partnerFormElement");
 for(const [name,value] of Object.entries({business_name:"Entreprise Navigateur",full_name:"Partenaire Public",email:"partner-public@example.invalid",phone:"0197340000",business_address:"Adresse test",city:"Cotonou",district:"Test",rccm:"RCCM-TEST",ifu:"IFU-TEST"}))await partnerForm.locator(`[name="${name}"]`).fill(value);
 await phone.locator("#partnerCategories").selectOption("Nettoyage");
 for(const name of ["services_offered","operating_details","rates","description"])await partnerForm.locator(`[name="${name}"]`).fill("Présentation complète de test pour cette candidature isolée.");
 await phone.locator("#partnerMedia").setInputFiles({name:"document-test.pdf",mimeType:"application/pdf",buffer:Buffer.from("%PDF-1.4 synthetic isolated test")});
 const pushClient=await crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"},true,["deriveBits"]);
 const pushPublic=Buffer.from(await crypto.subtle.exportKey("raw",pushClient.publicKey)).toString("base64url");
 const pushAuth=Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64url");
 sql.prepare("INSERT INTO admin_push_subscriptions(id,endpoint,p256dh,auth,device_label) VALUES(?,?,?,?,?)")
  .run("synthetic-push","https://push.example.test/subscription",pushPublic,pushAuth,"test");
 const pushCountBeforeApplication=adminPushCalls;
 await partnerForm.locator('button[type="submit"]').click();
 await phone.waitForURL("**/candidature-confirmee.html?**");
 assert.equal(sql.prepare("SELECT status FROM provider_applications WHERE email='partner-public@example.invalid'").get().status,"pending");
 assert.equal(media.size,1);
 assert.ok(adminPushCalls>pushCountBeforeApplication,"A new multipart partner application triggers an admin push notification");
 console.log("PASS published browser: actual partner application form, attachment storage and confirmation page");
  const adminDetails=["Mode de location * : 24h","Date d'arrivée : 2026-12-10","Date de départ * : 2026-12-27","Nombre de personnes * : 3","Petite description (facultatif) : Trois chambres salon.","","Établissement demandé : STALIDOR PRESTIGE","Adresse de l’établissement : Cotonou","","Moment souhaité : 2026-12-10","Mode : 24h","","Professionnel référencé demandé : STALIDOR PRESTIGE. Disponibilité à confirmer par XWELIO SERVICES."].join("\n");
  sql.prepare("UPDATE service_requests SET category='Appartements meublés',specialty='Appartements Meublés',city='Cotonou',district='Cotonou',description=?,requested_provider_name='STALIDOR PRESTIGE',status='pending',payment_status='pending',final_payment_amount_xof=18000,fedapay_transaction_id='admin-check-transaction',payment_method='mtn' WHERE id=?").run(adminDetails,request.id);
  sql.prepare("INSERT INTO payment_attempts(id,service_request_id,transaction_id,amount_xof,payment_method,provider_status) VALUES(?,?,?,?,?,'pending')").run("admin-payment-attempt",request.id,"admin-check-transaction",18000,"mtn");
  await phone.goto(base+"/admin.html");
  assert.equal(await phone.locator("header .main-nav").count(),0,"The admin has no public-site navigation");
  assert.equal(await phone.locator("footer").count(),0,"The admin has no public-site footer");
 await phone.locator("#token").fill(env.ADMIN_TOKEN);await phone.locator("#connect").click();
   await phone.locator("#installApp").waitFor({state:"hidden"});
  assert.equal(await phone.locator("#admTitle").innerText(),"Espace administrateur");
   await phone.locator('#adminHomeGrid [data-go="tabRequests"]').first().click();await phone.waitForURL("**/admin.html?view=requests");
   assert.equal((await phone.locator("#tabRequests th").nth(5).innerText()).trim(),"Établissement choisi");
   assert.equal(await phone.locator("#requests .assign").count(),0,"The admin cannot manually assign a different provider.");
   assert.equal(await phone.locator("#requests .show-quotes").count(),0,"The request list only shows the establishment chosen by the customer.");
    const adminRequestRow=phone.locator(`#requests tr[data-request-id="${request.id}"]`);
    await adminRequestRow.waitFor();
    assert.equal((await adminRequestRow.locator("td").nth(1).innerText()).trim(),"Appartements meublés","Equivalent category and specialty titles are not repeated");
    assert.equal((await adminRequestRow.locator("td").nth(2).innerText()).trim(),"Cotonou","The same city/district is shown once");
    const cleanDetails=await adminRequestRow.locator("td").nth(3).innerText();
    assert.equal((cleanDetails.match(/24h/g)||[]).length,1,"Duplicate field values are shown once");
    assert.equal((cleanDetails.match(/2026-12-10/g)||[]).length,1,"Duplicate dates are shown once");
    assert.doesNotMatch(cleanDetails,/Établissement demandé|Professionnel référencé demandé/,"System-generated provider instructions are not repeated in customer details");
    assert.equal((await adminRequestRow.locator("td").nth(5).innerText()).match(/STALIDOR PRESTIGE/g)?.length,1,"The customer-selected establishment is shown once");
    await adminRequestRow.locator(".verify-payment").click();
    await phone.waitForFunction(()=>document.querySelector("#message")?.textContent.includes("toujours en attente"));
    assert.equal(sql.prepare("SELECT payment_status FROM service_requests WHERE id=?").get(request.id).payment_status,"pending","An unapproved payment is never marked paid");
    adminPaymentStatus="approved";
    await adminRequestRow.locator(".verify-payment").click();
    await phone.waitForFunction(()=>document.querySelector("#message")?.textContent.includes("Paiement confirmé par FedaPay"));
    await phone.locator("#adminBack").click();await phone.waitForURL("**/admin.html");await phone.locator("#adminHomeGrid").waitFor({state:"visible"});
     await phone.locator('#adminHomeGrid [data-go="tabRequests"]').first().click();await phone.waitForURL("**/admin.html?view=requests");
     const paidRequestRow=phone.locator(`#requests tr[data-request-id="${request.id}"]`);
     await paidRequestRow.waitFor();
     assert.match(await paidRequestRow.locator("td").nth(4).innerText(),/Payé — à transmettre/);
     assert.doesNotMatch(await paidRequestRow.locator("td").nth(4).innerText(),/En attente/);
     await phone.locator("#adminBack").click();await phone.waitForURL("**/admin.html");await phone.locator("#adminHomeGrid").waitFor({state:"visible"});
    await phone.locator('#adminHomeGrid [data-go="tabPayments"]').click();await phone.waitForURL("**/admin.html?view=payments");await phone.waitForFunction(()=>document.querySelector("#admTitle")?.textContent==="Paiements reçus");
    assert.equal(await phone.locator("#admTitle").innerText(),"Paiements reçus");
    assert.equal(await phone.locator("#tabPayments").isVisible(),true);
    assert.ok(await phone.locator(`#paymentsReceived tr[data-payment-request-id="${request.id}"]`).count()===1,"Confirmed payments appear in the dedicated received-payments view");
    const paymentRows=phone.locator("#paymentsReceived tr[data-payment-request-id]");
    assert.equal(await paymentRows.count(),sql.prepare("SELECT COUNT(*) AS n FROM service_requests WHERE payment_status='paid'").get().n,"Only confirmed paid requests appear in the received-payments view");
    const paidAdminRow=phone.locator(`#paymentsReceived tr[data-payment-request-id="${request.id}"]`);
    assert.match(await paidAdminRow.innerText(),/2\s*700\s*FCFA/,"The 15% commission is visible as soon as payment is confirmed");
    for(const expected of ["Transmise au prestataire","Prise en charge","En cours de traitement","Finalisée et enregistrée"]){
     const fulfillmentResponse=phone.waitForResponse(response=>new URL(response.url()).pathname.endsWith(`/api/admin/requests/${request.id}/fulfillment`));
     await paidAdminRow.locator(".fulfillment-step").click();
     const response=await fulfillmentResponse;
     assert.equal(response.status(),200,await response.text());
     await phone.waitForFunction(({id,label})=>document.querySelector(`#paymentsReceived tr[data-payment-request-id="${id}"]`)?.innerText.toLowerCase().includes(label.toLowerCase()),{id:request.id,label:expected});
    }
    assert.equal(sql.prepare("SELECT fulfillment_status FROM service_requests WHERE id=?").get(request.id).fulfillment_status,"confirmed_by_provider");
    assert.equal(sql.prepare("SELECT status FROM service_requests WHERE id=?").get(request.id).status,"completed");
    await page.goto(base+"/connexion.html?espace=client&page=history");
    await page.locator("#customerDashboard:not([hidden])").waitFor();
    const finishedClientOrder=page.locator("#customerHistory .customer-order").filter({hasText:request.reference});
    await finishedClientOrder.waitFor();
    assert.match(await finishedClientOrder.innerText(),/Finalisée et enregistrée/,"The client history shows the same final status as admin");
    await ctx.close();
    await phone.locator("#adminBack").click();await phone.waitForURL("**/admin.html");await phone.locator("#adminHomeGrid").waitFor({state:"visible"});
    assert.equal(sql.prepare("SELECT payment_status FROM service_requests WHERE id=?").get(request.id).payment_status,"paid","A verified approved payment updates the admin request");
    assert.equal(await adminRequestRow.locator(".verify-payment").count(),0,"The payment verification action disappears after confirmed settlement");
  await phone.locator('[data-go="tabSettings"]').click();await phone.waitForURL("**/admin.html?view=settings");await phone.locator("#adminEmailTestTitle").waitFor();
  assert.equal(await phone.locator("#admTitle").innerText(),"Réglages");
    assert.equal(await phone.locator("#admSubtitle").count(),0,"Admin routes have no redundant subtitle");
  assert.equal(await phone.locator("#tabSettings").isVisible(),true);
  assert.equal(await phone.locator("#tabRequests").isVisible(),false,"A dedicated admin route must not show other tool pages");
   assert.equal(await phone.locator("#adminHomeGrid").isVisible(),false,"A function page must not repeat the home dashboard shortcuts");
   assert.equal(await phone.locator(".adm-bar").isVisible(),false,"Function pages show only the function content and return control");
   assert.equal(await phone.locator("#adminBack").isVisible(),true,"The previous-page arrow is shown under the logo on function pages");
   assert.equal(await phone.locator("#adminBack").innerText(),"←");
   assert.equal(await phone.locator("#passkeyPanel").isVisible(),true,"The Face ID/passkey control is available in settings");
   assert.equal(await phone.locator("#installHelp").count(),0,"The signed-in admin does not show app-install instructions");
  assert.equal(adminTestMailCalls,0,"The protected email-test panel must not send on page load");
  await phone.locator("#adminBack").click();await phone.waitForURL("**/admin.html");await phone.locator("#adminHomeGrid").waitFor({state:"visible"});
  assert.equal(await phone.locator("#adminHomeGrid").isVisible(),true,"The back arrow returns to the previous admin page");
  assert.equal(await phone.locator("#adminHomeGrid small").count(),0,"Dashboard cards have no unnecessary descriptions");
  await phone.locator('#adminHomeGrid [data-go="tabProviders"]').click();await phone.waitForURL("**/admin.html?view=providers");
   assert.equal(await phone.locator("#admTitle").innerText(),"Partenaires XWELIO SERVICES");
   assert.equal(await phone.locator("#tabProviders h2").count(),0,"The partner title is not repeated inside the page");
   assert.equal(await phone.locator("#providers tr[data-record-type]:not([data-record-type='partner'])").count(),0,"The partner tab excludes applications, directory entries and accommodations");
  await phone.locator("#adminBack").click();await phone.waitForURL("**/admin.html");await phone.locator("#adminHomeGrid").waitFor({state:"visible"});
    const accommodationShortcut=phone.locator('#adminHomeGrid [data-go="tabAccommodations"]');
    if(await accommodationShortcut.isVisible()){
     await accommodationShortcut.click();await phone.waitForURL("**/admin.html?view=accommodations");
     assert.equal(await phone.locator("#admTitle").innerText(),"Logements");
     assert.equal(await phone.locator("#accommodations tr[data-record-type]:not([data-record-type='accommodation'])").count(),0,"The accommodations page contains lodging records only");
     assert.equal(await phone.locator("#tabProviders").isVisible(),false,"A dedicated admin page hides unrelated panels");
     await phone.locator("#adminBack").click();await phone.waitForURL("**/admin.html");await phone.locator("#adminHomeGrid").waitFor({state:"visible"});
    }else assert.equal(await accommodationShortcut.isVisible(),false,"An empty lodging section is not offered as a dashboard function");
  await phone.locator('#adminHomeGrid [data-go="tabDirectory"]').click();await phone.waitForURL("**/admin.html?view=directory");
  await phone.waitForFunction(()=>Number(document.querySelector("#directoryCatalogCount")?.textContent.match(/^\s*([\d\s]+)/)?.[1]?.replace(/\s/g,""))>=5489);
  assert.ok(await phone.locator("#directoryGroups .directory-category-group").count()>0,"The admin directory is grouped by non-empty categories");
  const firstDirectoryGroup=phone.locator("#directoryGroups .directory-category-group").first();
  await firstDirectoryGroup.locator("summary").click();
  await firstDirectoryGroup.locator(".directory-catalog-table").waitFor({state:"attached"});
  assert.ok(await phone.locator("#directoryGroups .directory-catalog-table tbody tr").count()>0,"Opening an admin category shows its provider records");
  await phone.locator("#adminBack").click();await phone.waitForURL("**/admin.html");await phone.locator("#adminHomeGrid").waitFor({state:"visible"});
 await phone.locator('#adminHomeGrid [data-go="tabApplications"]').click();await phone.waitForURL("**/admin.html?view=applications");
 await phone.locator("#applications .approve").first().click();
 await phone.waitForFunction(()=>document.querySelector("#message")?.textContent.includes("n’a pas pu être envoyé"));
 assert.equal(sql.prepare("SELECT is_active FROM partner_accounts").get().is_active,0);
 console.log("PASS published browser: admin approval creates an inactive partner and reports an unavailable activation email honestly");
  env.RESEND_API_KEY="synthetic-resend-only";env.RESEND_FROM="XWELIO <test@example.invalid>";
  const emailOrderResponse=await worker.fetch(new Request("https://test.invalid/api/bookings",{method:"POST",headers:{"Origin":"https://xwelio.bj","Content-Type":"application/json"},body:JSON.stringify({name:"Commande email admin",phone:"0197340000",email:"magic-client@example.invalid",service:"Nettoyage",city:"Cotonou",area:"Test",details:"Commande de test pour la connexion administrateur"})}),env);
  const emailOrder=await emailOrderResponse.json();
  assert.equal(emailOrderResponse.status,201,JSON.stringify(emailOrder));
  const adminEmail=outboundEmails.findLast(message=>message.subject===`Nouvelle demande client ${emailOrder.reference}`);
  assert.ok(adminEmail,"The new-order email is sent to the administrator");
  assert.doesNotMatch(outboundEmails.findLast(message=>message.subject===`Votre demande XWELIO SERVICES ${emailOrder.reference}`).html,/admin-login=/,"The customer must not receive the administrator login link");
  const magicToken=adminEmail.html.match(/admin\.html#admin-login=([a-f0-9]{64})/)?.[1];
  assert.ok(magicToken,"The administrator email contains a one-time access link");
  const magicPage=await mobile.newPage();magicPage.on("dialog",d=>d.dismiss());
  await magicPage.goto(base+"/admin.html#admin-login="+magicToken);
  await magicPage.locator("#adminMagicConfirm").click();
  await magicPage.locator("#adminEmailTestTitle").waitFor({state:"attached"});await magicPage.locator("#dashboard").waitFor();
  assert.ok(!magicPage.url().includes("admin-login="),"The one-time token is removed from the visible URL");
   assert.equal(await magicPage.evaluate(()=>localStorage.getItem("xwelio_admin_device")),null,"Admin sign-in is not persisted on the device");
  assert.equal(await magicPage.locator("header .main-nav").count(),0,"The admin only shows its logo in the header");
  await magicPage.locator("#installApp").waitFor({state:"hidden"});
  const logoutResponse=magicPage.waitForResponse(response=>new URL(response.url()).pathname==="/api/admin/session/logout");
  await magicPage.locator("#logout").click();
  await logoutResponse;
  await magicPage.locator("#dashboard").waitFor({state:"hidden"});
   assert.ok(adminLogoutResponses.some(result=>result.status===200&&!result.primaryToken),"Admin email-session logout reaches the authenticated revoke endpoint");
   assert.ok(sql.prepare("SELECT revoked_at FROM admin_sessions ORDER BY rowid DESC LIMIT 1").get()?.revoked_at,"Admin logout revokes the newest email session in D1");
   await magicPage.reload();
   await magicPage.locator("#tokenLogin").waitFor({state:"visible"});
   assert.equal(await magicPage.locator("#dashboard").isVisible(),false,"Reloading the admin requires a fresh authentication");
   await magicPage.locator("#token").fill(env.ADMIN_TOKEN);await magicPage.locator("#connect").click();await magicPage.locator("#dashboard").waitFor();
   await magicPage.locator("#lock").click();await magicPage.locator("#tokenLogin").waitFor({state:"visible"});
   assert.equal(await magicPage.locator("#dashboard").isVisible(),false,"Locking the app returns to the passkey sign-in screen");
  await magicPage.close();
   console.log("PASS published browser: admin routes hide dashboard controls, return to the previous page and require sign-in after reload");
  await phone.goto(base+"/services.html");
  await phone.waitForFunction(()=>document.querySelector(".service-grid")?.classList.contains("catalog-ready"));
  const visibleCategories=await phone.locator(".service-card[data-service]:not([hidden])").evaluateAll(cards=>cards.map(card=>Number(card.dataset.providerCount||0)));
  assert.ok(visibleCategories.length>0&&visibleCategories.every(count=>count>0),"The services catalogue must hide every category with no matching provider.");
  await phone.goto(base+"/recherche.html?service=nettoyage&detail=nettoyage");
  await phone.locator("#categoryProviderDirectory .directory-provider-card").first().waitFor();
  const serviceCard=phone.locator("#categoryProviderDirectory .directory-provider-card").first();
  assert.equal((await serviceCard.locator(".directory-booking-button").innerText()).trim(),"Faire une demande");
  assert.doesNotMatch(await serviceCard.locator(".directory-trade").innerText(),/ · /,"Provider specialty is not repeated with its category");
  assert.doesNotMatch(await serviceCard.innerText(),/non partenaire|Référenc/i,"Directory cards stay plain, without reference labels");
  const serviceImage=serviceCard.locator("img.directory-provider-photo");
  await serviceImage.waitFor();
  assert.match(await serviceImage.getAttribute("src"),/^data:image\/svg\+xml;charset=UTF-8,/,"Listings without official photos receive a category-specific illustration rather than a repeated stock photo");
  await phone.waitForFunction(()=>{const img=document.querySelector("#categoryProviderDirectory .directory-provider-card img.directory-provider-photo");return Boolean(img&&img.complete&&img.naturalWidth>0);});
  assert.doesNotMatch(await serviceCard.innerText(),/photo|illustration/i,"Directory cards show no visible photo captions or labels");
  assert.equal(await serviceCard.locator(".directory-photo-status").count(),0,"No photo status caption is rendered");
  assert.doesNotMatch(await serviceCard.innerText(),/0197340000/,"Provider cards must not expose phone numbers");
  await phone.goto(base+"/recherche.html?service=hotels&detail=hotels");
  await phone.locator("#categoryProviderDirectory .directory-provider-card").first().waitFor();
  assert.equal((await phone.locator("#categoryProviderDirectory .directory-provider-card .directory-booking-button").first().innerText()).trim(),"Réserver");
  await phone.goto(base+"/recherche.html?service=livraison&detail=livraison");
  await phone.locator("#categoryProviderDirectory .directory-provider-card").first().waitFor();
  const deliveryCard=phone.locator("#categoryProviderDirectory .directory-provider-card").first();
  assert.match(await deliveryCard.innerText(),/Coursier Test|INOVA EXPRESS/);
  assert.doesNotMatch(await deliveryCard.innerText(),/non partenaire|Référenc/i,"Public cards stay plain without partner or source labels");
  await phone.goto(base+"/recherche.html?service=courses&detail=courses");
  await phone.locator("#categoryProviderDirectory .directory-empty-message a").waitFor();
  assert.equal((await phone.locator("#categoryProviderDirectory .directory-empty-message a").innerText()).trim(),"Demander cette prestation");
  console.log("PASS published browser: provider cards hide phone numbers, delivery listings stay plain, and empty services remain requestable");
  for(const file of htmlFiles){
  await phone.goto(base+"/"+file);await phone.waitForLoadState("networkidle");
 }
 assert.deepEqual(errors,[]);await mobile.close();
 console.log("PASS published browser: restored public/private pages start with zero uncaught JavaScript errors");
}finally{if(errors.length)console.error("Browser page errors:",errors);await browser.close();await new Promise(r=>server.close(r));}
