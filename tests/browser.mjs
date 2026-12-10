import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import worker from "../worker.js";
import { database } from "./database.mjs";

// Real browser, real application JS, real Worker + SQLite; external mail/payment
// providers are isolated. No request is sent to the live XWELIO API.
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const publicRoot=path.join(root,"site-public");
const {db,sql}=database();
const env={DB:db,ADMIN_TOKEN:"browser-test-only"};
const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png"};
const server=http.createServer((req,res)=>{
  let name=decodeURIComponent(new URL(req.url,"http://test").pathname);
  if(name==="/")name="/index.html";
  let file=path.resolve(root,"."+name);
  const referrer=req.headers.referer||"";
  if(referrer){try{const refPath=decodeURIComponent(new URL(referrer).pathname),publicRef=path.resolve(publicRoot,"."+refPath),rootRef=path.resolve(root,"."+refPath);if(publicRef.startsWith(publicRoot+path.sep)&&fs.existsSync(publicRef)&&(!fs.existsSync(rootRef)||!fs.statSync(rootRef).isFile())){const publicFile=path.resolve(publicRoot,"."+name);if(publicFile.startsWith(publicRoot+path.sep)&&fs.existsSync(publicFile)&&fs.statSync(publicFile).isFile())file=publicFile;}}catch{}}
  if(file.startsWith(root+path.sep)&&(!fs.existsSync(file)||!fs.statSync(file).isFile())){
    const fallback=path.resolve(publicRoot,"."+name);
    if(fallback.startsWith(publicRoot+path.sep))file=fallback;
  }
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  res.writeHead(200,{"Content-Type":types[path.extname(file)]||"application/octet-stream"});fs.createReadStream(file).pipe(res);
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const base="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.XWELIO_CHROMIUM_PATH?{executablePath:process.env.XWELIO_CHROMIUM_PATH}:{}),args:["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"]});
const errors=[];
async function context(viewport){
  const ctx=await browser.newContext({viewport});
  ctx.setDefaultTimeout(15000);ctx.setDefaultNavigationTimeout(15000);
  await ctx.route("**/*",async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.hostname==="xwelio-api.xwelio-services.workers.dev"){
      const response=await worker.fetch(new Request(req.url(),{method:req.method(),headers:req.headers(),body:req.postDataBuffer()||undefined}),env);
      // Only the harness uses localhost; production CORS remains unchanged.
      await route.fulfill({status:response.status,headers:{...Object.fromEntries(response.headers),"Access-Control-Allow-Origin":base},body:Buffer.from(await response.arrayBuffer())});return;
    }
    if(url.origin!==base){await route.abort();return;}
    await route.continue();
  });
  ctx.on("page",page=>page.on("pageerror",e=>errors.push(e.message)));
  return ctx;
}
try{
  const ctx=await context({width:1365,height:900}),page=await ctx.newPage();
  await page.goto(base+"/connexion.html?espace=client");
  // Use the actual registration form rather than injecting a session.
  await page.locator("#showRegister, #registerTab, [data-tab=register]").first().click().catch(async()=>{
    const buttons=page.getByRole("button",{name:/créer|inscri/i});await buttons.first().click();
  });
  await page.locator("#fullName").fill("Client Navigateur");
  await page.locator("#email").fill("browser@example.invalid");
  await page.locator("#phone").fill("0197340000");
  await page.locator("#password").fill("Browser-password-test-42");
  await page.locator("#confirm").fill("Browser-password-test-42");
  await page.locator("#registerButton").click();
  await page.waitForURL("**/espace-client.html");
  await page.locator("#clientMain:not(.hidden)").waitFor();
  await page.locator("#quickNewOrder").click();
  await page.locator("#service").selectOption({label:"Nettoyage"});
  await page.locator("#serviceDetail").selectOption({label:"Nettoyage de maison"});
  await page.locator("#city").fill("Cotonou");
  await page.locator("#area").fill("Test");
  await page.locator("#amount_xof").fill("10000");
  await page.locator("#details").fill("Demande navigateur isolée.");
  await page.locator("#send").click();
  await page.locator("#success.show").waitFor();
  assert.match(await page.locator("#reference").innerText(),/^XW-/);
  console.log("PASS browser: registration, client dashboard, booking and history");
  const booking=sql.prepare("SELECT id FROM service_requests ORDER BY created_at DESC LIMIT 1").get();
  await page.goto(base+"/admin.html");
  await page.locator("#token").fill(env.ADMIN_TOKEN);await page.locator("#connect").click();
  await page.locator("#dashboard:not(.hidden)").waitFor();
  await page.getByRole("button",{name:/Demandes à traiter/}).click();await page.waitForURL("**/admin.html?view=requests");
  await page.locator(".final-price").fill("15000");
  await page.locator(".confirm-price").click();
  await page.waitForFunction(()=>document.querySelector("#requests")?.textContent.includes("Prêt au paiement"));
  await page.goto(base+"/paiement.html?request_id="+booking.id);
  await page.waitForFunction(()=>document.querySelector("#payAmount")?.textContent.includes("15")).catch(async error=>{
    console.log("PAYMENT PAGE DEBUG",JSON.stringify(await page.evaluate(id=>({url:location.href,hasRequestToken:Boolean(sessionStorage.getItem("xwelioPayment:"+id)),hasCustomerToken:Boolean(sessionStorage.getItem("xwelio_customer_token")),hasDraft:Boolean(sessionStorage.getItem("xwelioBookingDraft")),amount:document.querySelector("#payAmount")?.textContent,status:document.querySelector("#paymentStatus")?.innerText}),booking.id)));
    throw error;
  });
  assert.match(await page.locator("#payAmount").innerText(),/15.000 FCFA/);
  console.log("PASS browser: admin login, final price confirmation and client payment summary");
  // Seed only an unactivated account, then exercise activation and login in the UI.
  sql.exec(`INSERT INTO provider_applications(id,full_name,business_name,phone,email,category,specialty,city,status)
    VALUES('browser-app','Partenaire Navigateur','Test partenaire','0197340000','partner-browser@example.invalid','Nettoyage','Maison','Cotonou','approved');
    INSERT INTO providers(id,full_name,business_name,phone,category,specialty,city,status)
    VALUES('browser-provider','Partenaire Navigateur','Test partenaire','0197340000','Nettoyage','Maison','Cotonou','approved');
    INSERT INTO partner_accounts(id,application_id,provider_id,email)
    VALUES('browser-partner','browser-app','browser-provider','partner-browser@example.invalid');`);
  const activation="browser-test-activation-only";
  const hash=Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(activation))).toString("hex");
  sql.prepare("INSERT INTO partner_activation_tokens(id,partner_id,token_hash,expires_at) VALUES('browser-activation','browser-partner',?,datetime('now','+1 day'))").run(hash);
  sql.prepare("UPDATE service_requests SET provider_id='browser-provider',status='assigned' WHERE id=?").run(booking.id);
  sql.prepare("UPDATE service_requests SET payment_status='paid',commission_xof=2250 WHERE id=?").run(booking.id);
  await page.goto(base+"/activation-partenaire.html?token="+activation);
  await page.locator("#password").fill("Partner-browser-password-42");
  await page.locator("#confirm").fill("Partner-browser-password-42");
  await page.locator("#submit").click();await page.waitForURL("**/espace-partenaire.html");
  await page.locator("#email").fill("partner-browser@example.invalid");
  await page.locator("#password").fill("Partner-browser-password-42");
  await page.locator("#loginButton").click();await page.locator("#dashboard:not(.hidden)").waitFor();
  await page.getByRole("button",{name:"Accepter",exact:true}).click();
  await page.getByRole("button",{name:"Commencer",exact:true}).click();
  await page.getByRole("button",{name:"Terminer",exact:true}).click();
  await page.waitForFunction(()=>document.querySelector("#requests")?.textContent.includes("completed"));
  assert.equal(sql.prepare("SELECT commission_amount_fcfa FROM provider_commissions WHERE service_request_id=?").get(booking.id).commission_amount_fcfa,2250);
  console.log("PASS browser: partner activation, login, accept/start/complete and commission");
  sql.exec(`INSERT INTO provider_applications(id,full_name,business_name,phone,email,category,specialty,city,status)
    VALUES('browser-pending-app','Contact Candidat','Candidat Démo','0197340021','candidate@example.invalid','Livraison','Livraison de colis','Cotonou','pending');
    INSERT INTO directory_listings(id,business_name,category,specialty,city,is_published)
    VALUES('browser-directory','Fiche Annuaire Démo','Livraison','Course','Cotonou',0);
    INSERT INTO accommodations(id,title,city,is_available,is_published)
    VALUES('browser-accommodation','Logement Démo','Cotonou',1,0);`);
  await page.goto(base+"/admin.html?view=providers",{waitUntil:"domcontentloaded"});
  await page.locator("#dashboard:not(.hidden)").waitFor();
  await page.locator('#providers tr[data-id="browser-provider"]').waitFor();
  for(const id of ["browser-pending-app","browser-directory","browser-accommodation"])
    assert.equal(await page.locator(`#providers tr[data-id="${id}"]`).count(),0,"The partner view excludes "+id);
  await page.locator("#adminBack").click();await page.waitForURL("**/admin.html");
  await page.locator('#adminHomeGrid [data-go="tabApplications"]').click();await page.waitForURL("**/admin.html?view=applications");
  await page.locator("#applications tr[data-id='browser-pending-app']").waitFor();
  assert.equal(await page.locator("#providers tr[data-id='browser-pending-app']").count(),0,"Applications stay in their dedicated tab");
  await page.locator("#adminBack").click();await page.waitForURL("**/admin.html");
  await page.locator('#adminHomeGrid [data-go="tabAccommodations"]').click();await page.waitForURL("**/admin.html?view=accommodations");
  await page.locator("#accommodations tr[data-id='browser-accommodation']").waitFor();
  assert.equal(await page.locator("#providers tr[data-id='browser-accommodation']").count(),0,"Lodging stays in its dedicated tab");
  await page.locator("#adminBack").click();await page.waitForURL("**/admin.html");
  await page.locator('#adminHomeGrid [data-go="tabProviders"]').click();await page.waitForURL("**/admin.html?view=providers");
  await page.locator("#providers tr[data-id='browser-provider']").waitFor();
  await page.locator("#providers tr[data-id='browser-provider'] .edit-provider").click();
  await page.waitForURL("**/admin.html?view=provider-edit*");
  await page.locator("#tabProviderEditor:not([hidden])").waitFor();
  await page.locator("#providerEditorFields input[name='business_name']").fill("Partenaire Modifié");
  await page.locator("#providerEditForm button[type='submit']").click();
  await page.waitForURL("**/admin.html?view=providers");
  await page.locator("#providers tr[data-id='browser-provider']").getByText("Partenaire Modifié").waitFor();
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,"Provider directory fits the iPhone viewport");
  await page.goto(base+"/admin.html?view=settings",{waitUntil:"domcontentloaded"});
  await page.locator("#dashboard:not(.hidden)").waitFor();
  await page.locator("#exportProviders").waitFor();
  const [providerExport]=await Promise.all([page.waitForEvent("download"),page.locator("#exportProviders").click()]);
  assert.equal(providerExport.suggestedFilename(),"xwelio-services-annuaire-prestataires.csv");
   console.log("PASS browser: separate admin tabs, partner edit page, mobile layout and settings export");
  await ctx.close();
  const mobile=await context({width:390,height:844}),phone=await mobile.newPage();
  await phone.goto(base+"/reservation.html?service=beaute-bien-etre");
  console.log("Browser: mobile reservation opened");
  assert.equal(await phone.locator("#service").inputValue(),"Beauté & bien-être");
  await phone.locator("#name").fill("Invité Test");
  await phone.locator("#phone").fill("0197340000");
  await phone.locator("#detail").selectOption({label:"Coiffure"});
  await phone.locator("#city").fill("Cotonou");
  await phone.locator("#district").fill("Test");
  await phone.locator("#amount_xof").fill("5000");
  await phone.locator("#details").fill("Réservation invitée sur mobile.");
  await phone.locator("#submitBooking").click();await phone.waitForURL("**/recapitulatif.html");
  console.log("Browser: mobile recap opened");
   await phone.getByRole("link",{name:"Suivre ma demande"}).click();
   await phone.waitForURL("**/demande-confirmee.html");
    await phone.waitForFunction(()=>{const text=document.querySelector("#paymentAvailability")?.textContent||"";return text&&!text.includes("Vérification de la disponibilité");});
    assert.match(await phone.locator("#paymentAvailability").innerText(),/tarif final|paiement en ligne|déjà réglée/i,"The status page must explain whether payment is available");
  assert.ok(await phone.evaluate(()=>Boolean(sessionStorage.getItem("xwelioBookingDraft"))));
   const mobileOverflow=await phone.evaluate(()=>Array.from(document.querySelectorAll("body *")).filter(el=>{const r=el.getBoundingClientRect();return r.width&&r.right>window.innerWidth+1;}).slice(0,8).map(el=>({tag:el.tagName,id:el.id,className:String(el.className).slice(0,80),right:Math.round(el.getBoundingClientRect().right),width:Math.round(el.getBoundingClientRect().width)})));
   assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),JSON.stringify(mobileOverflow));
  console.log("PASS browser: mobile reservation, recap and request-bound guest payment access");
  await phone.goto(base+"/index.html");
  await phone.locator("#reqName").fill("Invité Accueil");
  await phone.locator("#reqPhone").fill("0197340000");
  await phone.locator("#reqService").selectOption({label:"Nettoyage"});
  await phone.locator("#reqCity").fill("Cotonou");
  await phone.locator("#reqArea").fill("Test");
  await phone.locator("#reqDetails").fill("Demande depuis le formulaire principal.");
  await phone.locator("#submitRequest").click();
  await phone.locator("#requestPaymentLink").waitFor();
   await phone.locator("#requestPaymentLink").click();
   await phone.waitForURL("**/demande-confirmee.html");
    await phone.waitForFunction(()=>{const text=document.querySelector("#paymentAvailability")?.textContent||"";return text&&!text.includes("Vérification de la disponibilité");});
    assert.match(await phone.locator("#paymentAvailability").innerText(),/tarif final|paiement en ligne|déjà réglée/i,"The status page must explain whether payment is available");
   console.log("PASS browser: homepage request opens its independent status page before payment");
  for(const file of ["index.html","espace-partenaire.html","candidature-partenaire.html","activation-partenaire.html"]){
    await phone.goto(base+"/"+file);await phone.waitForLoadState("networkidle");
  }
  assert.deepEqual(errors,[]);
  console.log("PASS browser: public/partner page startup; zero uncaught JavaScript errors");
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
