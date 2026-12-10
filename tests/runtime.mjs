import fs from "node:fs";
import assert from "node:assert/strict";
import vm from "node:vm";
import worker from "../worker.js";
import { database } from "./database.mjs";
import { base64UrlToBytes, bytesToBase64Url } from "../webauthn.js";
let count = 0;
const failures = [];
async function test(name, run) {
  try { await run(); console.log("PASS", name); count++; }
  catch (e) { failures.push(name); console.error("FAIL", name, e.message); }
}
await test("every HTML inline script parses", () => {
  for (const file of fs.readdirSync(new URL("../", import.meta.url)).filter(f => f.endsWith(".html"))) {
    for (const match of fs.readFileSync(new URL("../" + file, import.meta.url), "utf8").matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
      new vm.Script(match[1], { filename: file });
    }
  }
});
const { sql, db } = database();
if (process.env.XWELIO_SCHEMA_FILE) {
  sql.exec(fs.readFileSync(new URL("../migrations/0008_admin_email_login.sql", import.meta.url), "utf8"));
  sql.exec(fs.readFileSync(new URL("../migrations/0009_directory_quotes_media.sql", import.meta.url), "utf8"));
  sql.exec(fs.readFileSync(new URL("../migrations/0010_payment_link_token.sql", import.meta.url), "utf8"));
  sql.exec(fs.readFileSync(new URL("../migrations/0012_requested_providers.sql", import.meta.url), "utf8"));
  sql.exec(fs.readFileSync(new URL("../migrations/0013_payment_attempts.sql", import.meta.url), "utf8"));
  sql.exec(fs.readFileSync(new URL("../migrations/0014_admin_passkeys.sql", import.meta.url), "utf8"));
  sql.exec(fs.readFileSync(new URL("../migrations/0015_payment_confirmation_email.sql", import.meta.url), "utf8"));
  sql.exec(fs.readFileSync(new URL("../migrations/0016_order_fulfillment_tracking.sql", import.meta.url), "utf8"));
  sql.exec(fs.readFileSync(new URL("../migrations/0017_provider_processing_step.sql", import.meta.url), "utf8"));
}
const env = { DB: db, ADMIN_TOKEN: "test-admin-not-a-real-credential" };
async function call(path, { method = "GET", body, token, raw } = {}) {
  const headers = { Origin: "https://xwelio.bj" };
  if (token) headers.Authorization = "Bearer " + token;
  if (body) headers["Content-Type"] = "application/json";
  const r = await worker.fetch(new Request("https://test.invalid" + path, {
    method, headers, body: raw || (body ? JSON.stringify(body) : undefined)
  }), env);
  const data = await r.json();
  return { status: r.status, data, headers: r.headers };
}
function cborHead(major,length){
  if(length<24)return Uint8Array.of((major<<5)|length);
  if(length<256)return Uint8Array.of((major<<5)|24,length);
  if(length<65536)return Uint8Array.of((major<<5)|25,length>>8,length&255);
  throw new Error("Test CBOR value too long");
}
function cborEncode(value){
  if(value instanceof Uint8Array)return concatBytes(cborHead(2,value.length),value);
  if(typeof value==="string"){const bytes=new TextEncoder().encode(value);return concatBytes(cborHead(3,bytes.length),bytes);}
  if(typeof value==="number")return value>=0?cborHead(0,value):cborHead(1,-1-value);
  if(value instanceof Map){const items=[cborHead(5,value.size)];for(const [key,item] of value){items.push(cborEncode(key),cborEncode(item));}return concatBytes(...items);}
  if(Array.isArray(value))return concatBytes(cborHead(4,value.length),...value.map(cborEncode));
  throw new Error("Unsupported test CBOR value");
}
function concatBytes(...parts){const size=parts.reduce((n,p)=>n+p.length,0),out=new Uint8Array(size);let offset=0;for(const part of parts){out.set(part,offset);offset+=part.length;}return out;}
function derEncodeEcdsa(raw){
  const integer=value=>{let bytes=[...value];while(bytes.length>1&&bytes[0]===0&&(bytes[1]&0x80)===0)bytes.shift();if(bytes[0]&0x80)bytes.unshift(0);return[2,bytes.length,...bytes];};
  const body=[...integer(raw.slice(0,32)),...integer(raw.slice(32,64))];return Uint8Array.from([0x30,body.length,...body]);
}
const booking = { name: "Client Test", phone: "0197340000", service: "Nettoyage", city: "Cotonou", area: "Test", details: "Test isolé", amount_xof: 10000 };
let guest, client;
await test("guest booking is persisted and returns payment access", async () => {
  const r = await call("/api/bookings", { method: "POST", body: booking });
  assert.equal(r.status, 201, JSON.stringify(r.data)); guest = r.data;
  assert.ok(guest.payment_access_token);
  assert.equal(guest.assignedProvider,"Aucun établissement choisi");
  assert.equal(guest.assignmentStatus,"pending");
  assert.equal(sql.prepare("SELECT provider_id FROM service_requests WHERE id=?").get(guest.id).provider_id,null,"An order without a client choice must not be auto-assigned.");
});
await test("client registration and login execute against migrated schema", async () => {
  const r = await call("/api/clients/register", { method: "POST", body: { full_name: "Client Test", email: "client@example.invalid", phone: "0197340000", password: "Example-test-password-42" } });
  assert.equal(r.status, 201, JSON.stringify(r.data)); client = r.data;
  const login = await call("/api/clients/login", { method: "POST", body: { email: "client@example.invalid", password: "Example-test-password-42" } });
  assert.equal(login.status, 200); assert.ok(login.data.token);
  assert.equal((await call("/api/clients/me", { token: login.data.token })).status, 200);
  await call("/api/clients/logout", { method: "POST", token: login.data.token });
  assert.equal((await call("/api/clients/me", { token: login.data.token })).status, 401);
});
await test("filtered directory uses category and coverage", async () => {
  sql.exec(`INSERT INTO directory_listings(id,business_name,category,city,coverage_areas,is_published) VALUES
   ('directory-1','Test Nettoyage','Nettoyage','Porto-Novo','Cotonou, Abomey-Calavi',1),
   ('directory-2','Restaurant avec bar','Restaurants','Cotonou',NULL,1);`);
  const r = await call("/api/providers?category=Nettoyage&city=Cotonou");
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.providers.length, 1);
   assert.equal(Object.hasOwn(r.data.providers[0],"phone"),false);
   assert.equal(Object.hasOwn(r.data.providers[0],"whatsapp"),false);
  assert.equal((await call("/api/providers?category=Bars%20%26%20lounges")).data.providers.length, 0);
});
await test("client-selected providers persist on the request and admin can confirm the final price",async()=>{
  sql.exec(`INSERT INTO providers(id,full_name,business_name,phone,category,specialty,city,district,status)
    VALUES('chosen-partner','Pro Test','Prestataire choisi','0197340001','Autres services','Jardinage','Cotonou','Fidjrossè','approved');`);
  const selected=await call("/api/bookings",{method:"POST",token:client.token,body:{...booking,category:"Autres services",service:"Autres services",serviceDetail:"Jardinage",provider:"chosen-partner",providerName:"Prestataire choisi"}});
  assert.equal(selected.status,201,JSON.stringify(selected.data));
  const saved=sql.prepare("SELECT provider_id,requested_provider_id,requested_provider_kind,requested_provider_name,status FROM service_requests WHERE id=?").get(selected.data.id);
  assert.equal(saved.provider_id,"chosen-partner");
  assert.equal(saved.requested_provider_id,"chosen-partner");
  assert.equal(saved.requested_provider_kind,"partner");
  assert.equal(saved.requested_provider_name,"Prestataire choisi");
  assert.equal(saved.status,"assigned");
  const confirmed=await call(`/api/admin/requests/${selected.data.id}/confirm-price`,{method:"PATCH",token:env.ADMIN_TOKEN,body:{amount_xof:15000}});
  assert.equal(confirmed.status,200,JSON.stringify(confirmed.data));
  assert.equal(sql.prepare("SELECT final_payment_amount_xof,payment_status FROM service_requests WHERE id=?").get(selected.data.id).final_payment_amount_xof,15000);
  assert.equal(sql.prepare("SELECT payment_status FROM service_requests WHERE id=?").get(selected.data.id).payment_status,"ready");
  const clientRequests=await call("/api/clients/requests",{token:client.token});
  const clientOrder=clientRequests.data.requests.find(x=>x.id===selected.data.id);
  assert.equal(clientOrder.requested_provider_name,"Prestataire choisi");
  assert.equal(clientOrder.requested_provider_kind,"partner");
  assert.equal(clientOrder.final_payment_amount_xof,15000);

  const directory=await call("/api/bookings",{method:"POST",token:client.token,body:{...booking,provider:"directory-1",providerName:"Test Nettoyage",city:"Cotonou",area:"Fidjrossè"}});
  assert.equal(directory.status,201,JSON.stringify(directory.data));
  const publicChoice=sql.prepare("SELECT provider_id,requested_provider_id,requested_provider_kind,requested_provider_name,status FROM service_requests WHERE id=?").get(directory.data.id);
  assert.equal(publicChoice.provider_id,null,"A public directory listing is not treated as a logged-in partner");
  assert.equal(publicChoice.requested_provider_id,"directory-1");
  assert.equal(publicChoice.requested_provider_kind,"directory");
  assert.equal(publicChoice.requested_provider_name,"Test Nettoyage");
  assert.equal(publicChoice.status,"pending");
  const adminList=await call("/api/admin/requests",{token:env.ADMIN_TOKEN});
  assert.equal(adminList.data.requests.find(x=>x.id===directory.data.id).requested_provider_name,"Test Nettoyage");
  const staticChoice=await call("/api/bookings",{method:"POST",token:client.token,body:{...booking,service:"Appartements meublés",category:"Appartements meublés",serviceDetail:"Appartement meublé",provider:"public-reference-stalidor-prestige-cotonou",providerKind:"public_reference",providerName:"STALIDOR PRESTIGE",city:"Cotonou",area:""}});
  assert.equal(staticChoice.status,201,JSON.stringify(staticChoice.data));
  const savedStaticChoice=sql.prepare("SELECT provider_id,requested_provider_id,requested_provider_kind,requested_provider_name,status,district FROM service_requests WHERE id=?").get(staticChoice.data.id);
  assert.equal(savedStaticChoice.provider_id,null,"A public reference must not be treated as a partner account.");
  assert.equal(savedStaticChoice.requested_provider_id,"public-reference-stalidor-prestige-cotonou");
  assert.equal(savedStaticChoice.requested_provider_kind,"public_reference");
  assert.equal(savedStaticChoice.requested_provider_name,"STALIDOR PRESTIGE");
  assert.equal(savedStaticChoice.status,"pending");
  assert.equal(savedStaticChoice.district,"À confirmer");
  assert.equal(staticChoice.data.assignedProvider,"STALIDOR PRESTIGE");
  assert.equal(staticChoice.data.assignmentStatus,"selected");
  sql.exec("INSERT INTO providers(id,full_name,business_name,phone,category,specialty,city,status) VALUES('auto-match-target','Pro Test','Ne pas affecter automatiquement','0197340002','Nettoyage','Nettoyage à domicile','Cotonou','approved')");
  const unchosen=await call("/api/bookings",{method:"POST",body:{...booking,provider:"",providerName:""}});
  assert.equal(unchosen.status,201,JSON.stringify(unchosen.data));
  assert.equal(sql.prepare("SELECT provider_id FROM service_requests WHERE id=?").get(unchosen.data.id).provider_id,null,"An available provider must not replace the customer's choice.");
});
await test("authenticated booking belongs to the client", async () => {
  assert.ok(client);
  const r = await call("/api/bookings", { method: "POST", body: booking, token: client.token });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const list = await call("/api/clients/requests", { token: client.token });
  assert.equal(list.status, 200);
  const visible=list.data.requests.find(x => x.id === r.data.id);
  assert.ok(visible);
  assert.equal(visible.payment_started,0);
});
await test("admin API refuses unauthenticated access", async () => {
  assert.equal((await call("/api/admin/requests")).status, 401);
});
await test("admin passkeys enforce origin, user verification, one-use challenges and sessions",async()=>{
  const generated=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
  const jwk=await crypto.subtle.exportKey("jwk",generated.publicKey),credentialId=bytesToBase64Url(Uint8Array.from([14,25,36,47,58,69,70,81,92,103,114,125]));
  const registration=await call("/api/admin/passkeys/register/options",{method:"POST",token:env.ADMIN_TOKEN,body:{}});
  assert.equal(registration.status,200,JSON.stringify(registration.data));
  const rpHash=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode("xwelio.bj")));
  const cose=new Map([[1,2],[3,-7],[-1,1],[-2,base64UrlToBytes(jwk.x)],[-3,base64UrlToBytes(jwk.y)]]);
  const coseBytes=cborEncode(cose),credentialBytes=base64UrlToBytes(credentialId),attAuthData=concatBytes(rpHash,Uint8Array.of(0x45,0,0,0,0),new Uint8Array(16),Uint8Array.of(credentialBytes.length>>8,credentialBytes.length&255),credentialBytes,coseBytes);
  const regClient=bytesToBase64Url(new TextEncoder().encode(JSON.stringify({type:"webauthn.create",challenge:registration.data.publicKey.challenge,origin:"https://xwelio.bj",crossOrigin:false})));
  const attestationObject=bytesToBase64Url(cborEncode(new Map([["fmt","none"],["authData",attAuthData],["attStmt",new Map()]])));
  const saved=await call("/api/admin/passkeys/register/verify",{method:"POST",token:env.ADMIN_TOKEN,body:{label:"iPhone — Face ID",credential:{id:credentialId,rawId:credentialId,type:"public-key",response:{clientDataJSON:regClient,attestationObject}}}});
  assert.equal(saved.status,201,JSON.stringify(saved.data));
  const passkeyAvailability=await call("/api/admin/passkeys/status");
  assert.equal(passkeyAvailability.data.available,true,JSON.stringify(passkeyAvailability));

  async function makeAssertion(challenge,origin="https://xwelio.bj"){
    const authData=concatBytes(rpHash,Uint8Array.of(0x05,0,0,0,1));
    const clientData=new TextEncoder().encode(JSON.stringify({type:"webauthn.get",challenge,origin,crossOrigin:false}));
    const clientHash=new Uint8Array(await crypto.subtle.digest("SHA-256",clientData)),signed=concatBytes(authData,clientHash);
    const signature=new Uint8Array(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},generated.privateKey,signed));
    return{clientDataJSON:bytesToBase64Url(clientData),authenticatorData:bytesToBase64Url(authData),signature:bytesToBase64Url(derEncodeEcdsa(signature))};
  }
  const invalidOptions=await call("/api/admin/passkeys/login/options",{method:"POST",body:{}});
  const invalidAssertion=await makeAssertion(invalidOptions.data.publicKey.challenge,"https://attacker.invalid");
  const invalid=await call("/api/admin/passkeys/login/verify",{method:"POST",body:{credential:{id:credentialId,rawId:credentialId,type:"public-key",response:invalidAssertion}}});
  assert.equal(invalid.status,401,"A credential assertion from another origin is rejected");
  const loginOptions=await call("/api/admin/passkeys/login/options",{method:"POST",body:{}});
  const assertion=await makeAssertion(loginOptions.data.publicKey.challenge);
  const login=await call("/api/admin/passkeys/login/verify",{method:"POST",body:{credential:{id:credentialId,rawId:credentialId,type:"public-key",response:assertion}}});
  assert.equal(login.status,200,JSON.stringify(login.data));
  assert.equal((await call("/api/admin/providers",{token:login.data.token})).status,200,"The passkey-created session opens the administration");
  const repeated=await call("/api/admin/passkeys/login/verify",{method:"POST",body:{credential:{id:credentialId,rawId:credentialId,type:"public-key",response:assertion}}});
  assert.equal(repeated.status,401,"A WebAuthn challenge cannot be reused");
  const listed=await call("/api/admin/passkeys",{token:env.ADMIN_TOKEN});
  assert.equal(listed.data.passkeys.length,1);
  assert.equal((await call("/api/admin/passkeys/"+listed.data.passkeys[0].id,{method:"DELETE"})).status,401);
  assert.equal((await call("/api/admin/passkeys/"+listed.data.passkeys[0].id,{method:"DELETE",token:env.ADMIN_TOKEN})).status,200);
});
await test("invalid amounts cannot become a different amount", async () => {
  for (const amount of ["-100", "100.50", "abc100"]) {
    const r = await call("/api/bookings", { method: "POST", body: { ...booking, amount_xof: amount } });
    assert.equal(r.status, 400, amount);
  }
});
await test("price confirmation and payment authorization", async () => {
  assert.ok(guest);
  const price = await call("/api/admin/requests/" + guest.id + "/confirm-price", { method: "PATCH", token: env.ADMIN_TOKEN, body: { amount_xof: 12000 } });
  assert.equal(price.status, 200);
  assert.equal((await call("/api/payments/status?request_id=" + guest.id)).status, 401);
  const status = await call("/api/payments/status?request_id=" + guest.id, { token: guest.payment_access_token });
  assert.equal(status.status, 200);
  assert.equal(status.data.final_amount_xof, 12000);
});
await test("guest email alone never grants account access to a booking", async () => {
  assert.ok(client);
  const r=await call("/api/bookings",{method:"POST",body:{...booking,email:"client@example.invalid"}});
  assert.equal(r.status,201);
  const list=await call("/api/clients/requests",{token:client.token});
  assert.ok(!list.data.requests.some(x=>x.id===r.data.id));
  assert.equal((await call("/api/payments/status?request_id="+r.data.id,{token:client.token})).status,401);
});
const realFetch=globalThis.fetch;
const messages=[];
env.RESEND_API_KEY="test-only-not-valid";env.RESEND_FROM="XWELIO <test@example.invalid>";
globalThis.fetch=async (url,options={})=>{
  if(String(url)!=="https://api.resend.com/emails")throw Error("Unexpected external request: "+url);
  messages.push(JSON.parse(options.body));
  return Response.json({id:"email-test"});
};
const emailFetch=globalThis.fetch;
await test("admin email test is authorized, explicit and does not write D1",async()=>{
  const beforeMessages=messages.length;
  const beforeChanges=sql.prepare("SELECT total_changes() AS n").get().n;
  assert.equal((await call("/api/admin/test-email",{method:"POST",body:{confirm:true}})).status,401);
  assert.equal((await call("/api/admin/test-email",{method:"POST",token:env.ADMIN_TOKEN,body:{confirm:false}})).status,400);
  assert.equal(messages.length,beforeMessages);
  const sent=await call("/api/admin/test-email",{method:"POST",token:env.ADMIN_TOKEN,body:{confirm:true}});
  assert.equal(sent.status,200,JSON.stringify(sent.data));
  assert.equal(sent.data.accepted,true);
  assert.equal(messages.length,beforeMessages+1);
  assert.equal(messages.at(-1).subject,"[TEST] XWELIO SERVICES — vérification de l’envoi");
  assert.equal(sql.prepare("SELECT total_changes() AS n").get().n,beforeChanges);
});
await test("official directory import, private provider quote, photo review and admin validation",async()=>{
 const stored=new Map();
 env.MEDIA_BUCKET={async put(k,v,o){stored.set(k,{body:v,type:o?.httpMetadata?.contentType});},async get(k){const o=stored.get(k);return o?{body:o.body}:null;},async delete(k){stored.delete(k);}};
 const csv="nom;categorie;specialite;ville;quartier;email;telephone;registre;source\nHôtel Test Officiel;Nettoyage;Nettoyage de maison;Cotonou;Akpakpa;hotel-test@example.invalid;0190000000;Ministère du Tourisme;https://example.invalid/liste\nSans Ville;Nettoyage;;;;;;;";
 assert.equal((await call("/api/admin/directory/import",{method:"POST",body:{csv}})).status,401);
 const imp=await call("/api/admin/directory/import",{method:"POST",token:env.ADMIN_TOKEN,body:{csv}});
 assert.equal(imp.status,200,JSON.stringify(imp.data));assert.equal(imp.data.added,1);assert.equal(imp.data.skipped,1);
 assert.equal((await call("/api/admin/directory/import",{method:"POST",token:env.ADMIN_TOKEN,body:{csv}})).data.added,0,"Import is idempotent");
 const listing=sql.prepare("SELECT * FROM directory_listings WHERE business_name='Hôtel Test Officiel'").get();
 assert.match(listing.verification_status,/Ministère du Tourisme/);
 const pub=await call("/api/providers?category=Nettoyage&city=Cotonou");
 const card=pub.data.providers.find(p=>p.id===listing.id);
 assert.ok(card,"Imported listing appears automatically in its category");
 assert.ok(!("phone" in card)&&!("email" in card),"Phone and e-mail stay private");
  const beforeUnchosen=messages.length;
  const unchosen=await call("/api/bookings",{method:"POST",body:{...booking,email:"client-quote@example.invalid"}});
  assert.equal(unchosen.status,201,JSON.stringify(unchosen.data));
  assert.equal(messages.slice(beforeUnchosen).some(message=>message.to?.includes("hotel-test@example.invalid")),false,"An order without a client choice must not contact unrelated directory entries.");
 const before=messages.length;
 const order=await call("/api/bookings",{method:"POST",body:{...booking,provider:listing.id,email:"client-quote@example.invalid"}});
 assert.equal(order.status,201,JSON.stringify(order.data));
 const invite=messages.slice(before).find(m=>m.to[0]==="hotel-test@example.invalid");
 assert.ok(invite,"The platform sends the request to the chosen establishment");
 assert.doesNotMatch(invite.html,/0197340000|Client Test/,"Client identity is not given to the provider before payment");
 const qt=invite.html.match(/proposition-tarif\.html#quote=([a-f0-9]{64})/)[1];

 const opened=await worker.fetch(new Request("https://test.invalid/api/provider-quote?token="+qt,{headers:{Origin:"https://xwelio.bj"}}),env).then(r=>r.json());
 assert.equal(opened.quote.category,"Nettoyage");assert.ok(!JSON.stringify(opened).includes("0197340000"));
 const png=Buffer.concat([Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]),Buffer.alloc(100)]);
 const fd=new FormData();fd.set("token",qt);fd.set("photo",new File([png],"atelier.png",{type:"image/png"}));
 const up=await worker.fetch(new Request("https://test.invalid/api/provider-quote/photo",{method:"POST",body:fd,headers:{Origin:"https://xwelio.bj"}}),env);
 assert.equal(up.status,200);
 assert.equal((await worker.fetch(new Request("https://test.invalid/api/media/directory/"+listing.id),env)).status,404,"Provider photos wait for admin review");
 const fake=new FormData();fake.set("token",qt);fake.set("photo",new File([Buffer.from("<script>")],"x.png",{type:"image/png"}));
 assert.equal((await worker.fetch(new Request("https://test.invalid/api/provider-quote/photo",{method:"POST",body:fake}),env)).status,400);
 const dir=await call("/api/admin/directory",{token:env.ADMIN_TOKEN});
 const pending=dir.data.listings.find(l=>l.id===listing.id).pending_photo_id;assert.ok(pending);
 assert.equal((await call("/api/admin/directory/media/"+pending+"/approve",{method:"POST",token:env.ADMIN_TOKEN,body:{}})).status,200);
 const img=await worker.fetch(new Request("https://test.invalid/api/media/directory/"+listing.id),env);
 assert.equal(img.status,200);assert.equal(img.headers.get("Content-Type"),"image/png");
 assert.match((await call("/api/providers?category=Nettoyage&city=Cotonou")).data.providers.find(p=>p.id===listing.id).photo_url,/\/api\/media\/directory\//);
 assert.equal((await call("/api/provider-quote",{method:"POST",body:{token:qt,amount_xof:"abc"}})).status,400);
 const quoted=await call("/api/provider-quote",{method:"POST",body:{token:qt,amount_xof:20000,message:"Disponible samedi"}});
 assert.equal(quoted.status,200,JSON.stringify(quoted.data));
 assert.equal((await call("/api/provider-quote",{method:"POST",body:{token:qt,amount_xof:1}})).status,409,"A provider answers once");
 const list=await call("/api/admin/requests/"+order.data.id+"/quotes",{token:env.ADMIN_TOKEN});
 const q=list.data.quotes[0];assert.equal(q.quoted_amount_xof,20000);assert.ok(list.data.candidates.some(c=>c.id===listing.id));
 const extra=await call("/api/admin/requests/"+order.data.id+"/quotes",{method:"POST",token:env.ADMIN_TOKEN,body:{listing_id:listing.id}});
 assert.equal(extra.status,201);assert.match(extra.data.link,/proposition-tarif\.html#quote=/);
 const acc=await call("/api/admin/quotes/"+q.id+"/accept",{method:"POST",token:env.ADMIN_TOKEN,body:{final_amount_xof:23000}});
 assert.equal(acc.status,200,JSON.stringify(acc.data));assert.equal(acc.data.customer_email_sent,true);assert.equal(acc.data.provider_email_sent,true);
 const row=sql.prepare("SELECT final_payment_amount_xof,commission_xof,payment_status,description FROM service_requests WHERE id=?").get(order.data.id);
 assert.equal(row.final_payment_amount_xof,23000);assert.equal(row.commission_xof,3450);assert.equal(row.payment_status,"ready");assert.match(row.description,/Hôtel Test Officiel/);
 assert.equal(sql.prepare("SELECT status FROM provider_quote_requests WHERE id=?").get(extra.data.id).status,"closed");
 delete env.MEDIA_BUCKET;
});
await test("order emails issue one-time admin login links and logout revokes the session",async()=>{
  const beforeMessages=messages.length;
  const order=await call("/api/bookings",{method:"POST",body:{...booking,email:"order-client@example.invalid"}});
  assert.equal(order.status,201,JSON.stringify(order.data));
  const adminMessage=messages.findLast(message=>message.subject===`Nouvelle demande client ${order.data.reference}`);
  const customerMessage=messages.findLast(message=>message.subject===`Votre demande XWELIO SERVICES ${order.data.reference}`);
  assert.ok(adminMessage,"The administrator receives the order notification");
  assert.ok(customerMessage,"The customer receives a separate confirmation");
  assert.doesNotMatch(customerMessage.html,/admin-login=/,"The admin access link must never be sent to the customer");
  const match=adminMessage.html.match(/admin\.html#admin-login=([a-f0-9]{64})/);
  assert.ok(match,"Only the admin order email contains the one-time link");
  assert.equal(messages.slice(beforeMessages).filter(m=>!m.subject.startsWith("Demande de tarif")).length,2);
  const login=await call("/api/admin/magic-login",{method:"POST",body:{token:match[1]}});
  assert.equal(login.status,200,JSON.stringify(login.data));
  assert.ok(login.data.expires_at);
  assert.equal((await call("/api/admin/requests",{token:login.data.token})).status,200);
  assert.equal((await call("/api/admin/magic-login",{method:"POST",body:{token:match[1]}})).status,401,"A magic link cannot be reused");
  await call("/api/admin/session/logout",{method:"POST",token:login.data.token,body:{}});
  assert.equal((await call("/api/admin/requests",{token:login.data.token})).status,401,"Logout revokes the session on the server");
});
await test("expired admin email login links are rejected",async()=>{
  const order=await call("/api/bookings",{method:"POST",body:booking});
  assert.equal(order.status,201);
  const adminMessage=messages.findLast(message=>message.subject===`Nouvelle demande client ${order.data.reference}`);
  const match=adminMessage?.html.match(/admin\.html#admin-login=([a-f0-9]{64})/);
  assert.ok(match);
  sql.prepare("UPDATE admin_magic_links SET expires_at=datetime('now','-1 minute') WHERE request_id=?").run(order.data.id);
  assert.equal((await call("/api/admin/magic-login",{method:"POST",body:{token:match[1]}})).status,401);
});
const objects=new Map();
env.MEDIA_BUCKET={
  async put(key,stream){objects.set(key,await new Response(stream).arrayBuffer());},
  async get(key){return objects.has(key)?{body:objects.get(key)}:null;},
  async delete(key){objects.delete(key);}
};
let application,partnerToken,providerId;
await test("multipart partner application persists R2 metadata and private document",async()=>{
  const form=new FormData();
  for(const [key,value] of Object.entries({full_name:"Partenaire Test",business_name:"Test Entreprise",email:"partner@example.invalid",phone:"0197340000",business_address:"Rue Test",city:"Cotonou",district:"Test",rccm:"RCCM-TEST",category:"Nettoyage",specialty:"Nettoyage de maison",description:"Entreprise de test"}))form.set(key,value);
  form.append("files",new Blob(["test PDF"],{type:"application/pdf"}),"Pièce test.pdf");
  const result=await call("/api/partners/apply",{method:"POST",raw:form});
  assert.equal(result.status,201,JSON.stringify(result.data));application=result.data.id;
  const unauthorized=await worker.fetch(new Request(`https://test.invalid/api/admin/applications/${application}/files/0`),env);
  assert.equal(unauthorized.status,401);
  const file=await worker.fetch(new Request(`https://test.invalid/api/admin/applications/${application}/files/0`,{headers:{Authorization:"Bearer "+env.ADMIN_TOKEN}}),env);
  assert.equal(file.status,200);assert.equal(await file.text(),"test PDF");
  assert.match(file.headers.get("Content-Disposition"),/UTF-8/);
});
await test("approval, one-use activation, partner login and profile",async()=>{
  const approved=await call(`/api/admin/applications/${application}/approve`,{method:"POST",token:env.ADMIN_TOKEN,body:{}});
  assert.equal(approved.status,200,JSON.stringify(approved.data));providerId=approved.data.provider_id;
  const message=messages.find(x=>x.subject==="Activez votre espace partenaire XWELIO SERVICES");
  const activationToken=new URL(message.html.match(/href="([^"]*activation-partenaire[^"]*)"/)[1]).searchParams.get("token");
  const body={token:activationToken,password:"Partner-password-test-42"};
  assert.equal((await call("/api/partners/activate",{method:"POST",body})).status,200);
  assert.equal((await call("/api/partners/activate",{method:"POST",body})).status,410);
  const login=await call("/api/partners/login",{method:"POST",body:{email:"partner@example.invalid",password:body.password}});
  assert.equal(login.status,200,JSON.stringify(login.data));partnerToken=login.data.token;
  assert.equal((await call("/api/partners/me",{token:partnerToken})).status,200);
});
await test("admin provider directory aggregates all record types and supports safe edits",async()=>{
  sql.exec(`INSERT INTO provider_applications(id,full_name,business_name,phone,email,category,specialty,city,district,description,status)
    VALUES('admin-pending-app','Contact Annuaire','Candidat Annuaire','0197340011','pending-admin@example.invalid','Livraison','Livraison de colis','Cotonou','Akpakpa','Candidature en attente','pending');
    INSERT INTO directory_listings(id,business_name,category,specialty,description,phone,email,city,district,availability_status,verification_status,is_published,is_xwelio_partner)
    VALUES('admin-directory','Fiche Annuaire','Livraison','Course','Fiche importée','0197340012','listing-admin@example.invalid','Cotonou','Fidjrossè','Disponibilité à confirmer','Source publique — à vérifier',0,0);
    INSERT INTO accommodations(id,title,city,district,description,price_amount,price_period,contact_phone,is_available,is_published)
    VALUES('admin-accommodation','Logement Annuaire','Cotonou','Haie Vive','Logement de test',20000,'night','0197340013',1,0);`);
  assert.equal((await call("/api/admin/providers")).status,401);
  const directory=await call("/api/admin/providers",{token:env.ADMIN_TOKEN});
  assert.equal(directory.status,200,JSON.stringify(directory.data));
  const records=directory.data.providers;
  assert.ok(records.some(x=>x.id===providerId&&x.record_type==="partner"),"Approved partner appears in the unified directory");
  assert.ok(records.some(x=>x.id==="admin-pending-app"&&x.record_type==="application"),"Pending application appears");
  assert.ok(records.some(x=>x.id==="admin-directory"&&x.record_type==="directory"&&x.is_published===0),"Unpublished directory listing remains visible to admins");
  assert.ok(records.some(x=>x.id==="admin-accommodation"&&x.record_type==="accommodation"),"Accommodation appears");
  assert.ok(!records.some(x=>x.id===application&&x.record_type==="application"),"Approved partner application is not duplicated");
  assert.equal(directory.data.count,records.length);
  const providerEdit=await call(`/api/admin/providers/${providerId}`,{method:"PATCH",token:env.ADMIN_TOKEN,body:{business_name:"Entreprise modifiée",availability:"Disponible"}});
  assert.equal(providerEdit.status,200,JSON.stringify(providerEdit.data));
  assert.equal(sql.prepare("SELECT business_name,availability FROM providers WHERE id=?").get(providerId).business_name,"Entreprise modifiée");
  const applicationEdit=await call("/api/admin/applications/admin-pending-app",{method:"PATCH",token:env.ADMIN_TOKEN,body:{phone:"0197340099",description:"Dossier actualisé"}});
  assert.equal(applicationEdit.status,200,JSON.stringify(applicationEdit.data));
  assert.equal(sql.prepare("SELECT phone,description FROM provider_applications WHERE id='admin-pending-app'").get().phone,"0197340099");
  const listingEdit=await call("/api/admin/directory/admin-directory",{method:"PATCH",token:env.ADMIN_TOKEN,body:{business_name:"Fiche publiée",is_published:true,website:"https://annuaire.example.invalid"}});
  assert.equal(listingEdit.status,200,JSON.stringify(listingEdit.data));
  assert.equal(sql.prepare("SELECT is_published,business_name FROM directory_listings WHERE id='admin-directory'").get().is_published,1);
  const lodgingEdit=await call("/api/admin/accommodations/admin-accommodation",{method:"PATCH",token:env.ADMIN_TOKEN,body:{is_published:true,is_available:false,price_amount:25000}});
  assert.equal(lodgingEdit.status,200,JSON.stringify(lodgingEdit.data));
  assert.equal(sql.prepare("SELECT is_published,is_available,price_amount FROM accommodations WHERE id='admin-accommodation'").get().price_amount,25000);
  assert.equal((await call("/api/admin/providers/"+providerId,{method:"PATCH",token:env.ADMIN_TOKEN,body:{email:"invalid"}})).status,400);
});
await test("every transactional email has readable text, working action links and consistent branding",async()=>{
 const registered=await call("/api/clients/register",{method:"POST",body:{full_name:"Client & Courriel",email:"emailpayload@example.invalid",phone:"0197340000",password:"Email-payload-test-42"}});
 assert.equal(registered.status,201);assert.equal(registered.data.welcome_email_sent,true);
  const welcomeMail=messages.findLast(m=>m.subject==="Bienvenue chez XWELIO SERVICES");
  assert.ok(welcomeMail);assert.match(welcomeMail.html,/<h1[^>]*>Votre compte est prêt<\/h1>/);
  assert.match(welcomeMail.html,/<img src="cid:xwelio-logo" alt=""/);
  assert.match(welcomeMail.text,/^Votre compte est prêt\nBonjour /,"The welcome preview no longer repeats the brand name before the greeting");
 const requested=await call("/api/bookings",{method:"POST",body:{...booking,email:"emailpayload@example.invalid"}});
 assert.equal(requested.status,201);
 const price=await call("/api/admin/requests/"+requested.data.id+"/confirm-price",{method:"PATCH",token:env.ADMIN_TOKEN,body:{amount_xof:14500}});
 assert.equal(price.status,200);assert.equal(price.data.customer_email_sent,true);
 const priceMail=messages.findLast(m=>m.subject.startsWith("Votre tarif XWELIO SERVICES est confirmé"));
   const linkToken=priceMail.html.match(/paiement\.html\?request_id=[^&"]+&amp;access_token=([a-f0-9]{64})|paiement\.html\?request_id=[^&"]+&access_token=([a-f0-9]{64})/);
   assert.ok(linkToken,"The confirmed-price email links directly to secure payment");
 const viaLink=await call("/api/payments/status?request_id="+requested.data.id,{token:linkToken[1]||linkToken[2]});
 assert.equal(viaLink.status,200,"The e-mailed payment link opens the payment page without login");
 assert.equal((await call("/api/clients/password-reset/request",{method:"POST",body:{email:"emailpayload@example.invalid"}})).status,200);
 for(const subject of ["Bienvenue chez XWELIO SERVICES","Votre demande XWELIO ","Votre tarif XWELIO SERVICES est confirmé","Réinitialisez votre mot de passe XWELIO SERVICES","Activez votre espace partenaire XWELIO SERVICES","Nouvelle candidature partenaire"]){
  assert.ok(messages.some(m=>m.subject.startsWith(subject)),"Missing message path: "+subject);
 }
 for(const mail of messages){
  assert.equal(mail.from,"XWELIO SERVICES <test@example.invalid>");
  assert.match(mail.html,/<td align="center"[^>]*text-align:center[^>]*><img src="cid:xwelio-logo"[^>]*margin:0 auto/,"The logo is always centred in the header");
  assert.equal(mail.reply_to,"contact@xwelio.bj");
  assert.ok(mail.text?.trim().length>40);
  assert.ok(!/<(?:table|html|style)\b/i.test(mail.text));
  assert.match(mail.html,/XWELIO SERVICES/);
  const logo=mail.attachments.find(a=>a.content_id==="xwelio-logo");
  assert.ok(logo&&!logo.path,"The exact logo is embedded in every email, never fetched at send time");
  assert.equal(Buffer.from(logo.content,"base64").subarray(1,4).toString(),"PNG");
  assert.match(mail.html,/<img src="cid:xwelio-logo"/);
  assert.ok(mail.tags.some(t=>t.name==="stream"&&t.value==="transactional"));
  assert.equal(mail.headers?.["X-Spam-Flag"],undefined,"Never pretend to override a mailbox's classification");
 }
 assert.ok(messages.some(m=>m.text.includes("Client & Courriel")));
 const reset=messages.find(m=>m.subject==="Réinitialisez votre mot de passe XWELIO SERVICES");
 assert.match(reset.text,/https:\/\/xwelio\.bj\/connexion\.html\?espace=client&reset=[a-f0-9]+/);
 assert.ok(!reset.text.includes("&amp;"));
 const access=messages.find(m=>m.subject.startsWith("Votre demande XWELIO SERVICES "));
 assert.match(access.text,/https:\/\/xwelio\.bj\/paiement\.html\?request_id=[^&\s]+&access_token=[a-f0-9]+/);
});
await test("assignment, valid status transitions and 15% commission on confirmed tariff",async()=>{
  const assigned=await call(`/api/admin/requests/${guest.id}/assign`,{method:"POST",token:env.ADMIN_TOKEN,body:{provider_id:providerId}});
  assert.equal(assigned.status,200);
  const patch=status=>call(`/api/partners/requests/${guest.id}`,{method:"PATCH",token:partnerToken,body:{status}});
  assert.equal((await patch("accepted")).status,409,"A provider cannot start fulfillment before payment");
  sql.prepare("UPDATE service_requests SET payment_status='paid',commission_xof=1800 WHERE id=?").run(guest.id);
  assert.equal((await patch("completed")).status,409);
  assert.equal((await patch("accepted")).status,200);
  assert.equal(sql.prepare("SELECT fulfillment_status FROM service_requests WHERE id=?").get(guest.id).fulfillment_status,"accepted_by_provider");
  assert.equal((await patch("in_progress")).status,200);
  assert.equal(sql.prepare("SELECT fulfillment_status FROM service_requests WHERE id=?").get(guest.id).fulfillment_status,"in_progress");
  assert.equal((await patch("completed")).status,200);
  assert.equal(sql.prepare("SELECT fulfillment_status FROM service_requests WHERE id=?").get(guest.id).fulfillment_status,"confirmed_by_provider");
  assert.equal((await patch("completed")).status,200);
  assert.equal((await patch("accepted")).status,409);
  const commissions=await call("/api/admin/commissions",{token:env.ADMIN_TOKEN});
  assert.equal(commissions.status,200);
  assert.equal(commissions.data.commissions.length,1);
  const c=commissions.data.commissions[0];
  assert.equal(c.amount_xof,12000);assert.equal(c.commission_xof,1800);assert.equal(c.provider_amount_xof,10200);
  assert.equal((await call(`/api/admin/commissions/${c.id}/paid`,{method:"PATCH",token:env.ADMIN_TOKEN})).status,200);
  assert.equal((await call(`/api/admin/commissions/${c.id}/paid`,{method:"PATCH",token:env.ADMIN_TOKEN})).status,404);
});
await test("suspension revokes sessions, reactivation cannot revive an old session",async()=>{
  assert.equal((await call(`/api/admin/providers/${providerId}/suspend`,{method:"PATCH",token:env.ADMIN_TOKEN})).status,200);
  assert.equal((await call("/api/partners/me",{token:partnerToken})).status,401);
  assert.equal((await call("/api/partners/login",{method:"POST",body:{email:"partner@example.invalid",password:"Partner-password-test-42"}})).status,401);
  await call(`/api/admin/providers/${providerId}/reactivate`,{method:"PATCH",token:env.ADMIN_TOKEN});
  assert.equal((await call("/api/partners/me",{token:partnerToken})).status,401);
});
await test("notification failure never rolls back an already persisted registration",async()=>{
  globalThis.fetch=async()=>{throw Error("simulated network failure");};
  const result=await call("/api/clients/register",{method:"POST",body:{full_name:"Second Test",email:"second@example.invalid",phone:"0197340000",password:"Test-password-45678"}});
  assert.equal(result.status,201);assert.equal(result.data.welcome_email_sent,false);
});
await test("card is disabled and payment never reuses the request phone",async()=>{
  env.FEDAPAY_SECRET_KEY="not-a-real-test-key";env.FEDAPAY_ENV="sandbox";
  const r=await call("/api/bookings",{method:"POST",body:booking});assert.equal(r.status,201);
  await call(`/api/admin/requests/${r.data.id}/confirm-price`,{method:"PATCH",token:env.ADMIN_TOKEN,body:{amount_xof:12000}});
  let providerCalls=0;globalThis.fetch=async()=>{providerCalls++;throw Error("No provider transaction should be created");};
  const card=await call("/api/payments/create",{method:"POST",token:r.data.payment_access_token,body:{request_id:r.data.id,mode:"card",phone:"0197340001"}});
  assert.equal(card.status,400);assert.match(card.data.error,/MTN MoMo.*Moov Money.*Celtiis Cash/);
  const missingPhone=await call("/api/payments/create",{method:"POST",token:r.data.payment_access_token,body:{request_id:r.data.id,mode:"mtn"}});
  assert.equal(missingPhone.status,400,"The booking contact number is never reused for payment");
  assert.equal(providerCalls,0);
  assert.equal(sql.prepare("SELECT payment_status FROM service_requests WHERE id=?").get(r.data.id).payment_status,"ready");
});
await test("a stale payment-creation lock can be retried after refresh",async()=>{
  env.FEDAPAY_SECRET_KEY="not-a-real-test-key";env.FEDAPAY_ENV="sandbox";
  const r=await call("/api/bookings",{method:"POST",body:booking});assert.equal(r.status,201);
  await call(`/api/admin/requests/${r.data.id}/confirm-price`,{method:"PATCH",token:env.ADMIN_TOKEN,body:{amount_xof:12000}});
  sql.prepare("UPDATE service_requests SET payment_status='creating',updated_at=datetime('now','-2 minutes') WHERE id=?").run(r.data.id);
  let created=false;
  globalThis.fetch=async(url,options={})=>{
    url=String(url);
    if(url.endsWith("/transactions")&&options.method==="POST"){created=true;return Response.json({"v1/transaction":{id:"stale-retry"}});}
    if(url.endsWith("/token"))return Response.json({token:{token:"stale-token"}});
    if(url.endsWith("/moov"))return Response.json({message:"ok"});
    throw Error("Unexpected provider request "+url);
  };
  const result=await call("/api/payments/create",{method:"POST",token:r.data.payment_access_token,body:{request_id:r.data.id,mode:"moov",phone:"0197340001"}});
  assert.equal(result.status,200,JSON.stringify(result.data));assert.ok(created);
  assert.equal(result.data.mode,"mobile_push");
});
await test("Celtiis Cash uses FedaPay sbin and allows a new local operator while pending",async()=>{
  env.FEDAPAY_SECRET_KEY="not-a-real-test-key";env.FEDAPAY_ENV="sandbox";
  const r=await call("/api/bookings",{method:"POST",body:{...booking,email:"client-celtiis@example.invalid"}});assert.equal(r.status,201);
  await call(`/api/admin/requests/${r.data.id}/confirm-price`,{method:"PATCH",token:env.ADMIN_TOKEN,body:{amount_xof:15000}});
  let transactions=0,pushes=0,status="pending",lastMode="",lastPhone="",lastId="";
  globalThis.fetch=async(url,options={})=>{
    url=String(url);
    if(url.endsWith("/token"))return Response.json({token:"local-pay-token-"+transactions});
    if(["/mtn_open","/moov","/sbin"].some(path=>url.endsWith(path))){pushes++;return Response.json({message:"ok"});}
    if(options.method==="POST"&&url.endsWith("/transactions")){
      transactions++;const data=JSON.parse(options.body);assert.equal(data.amount,15000);lastMode=data.mode;
      lastPhone=data.customer.phone_number.number;lastId="local-"+transactions;
      return Response.json({"v1/transaction":{id:lastId}});
    }
    if(url.includes("/transactions/")){const id=url.split("/").at(-1);return Response.json({"v1/transaction":{id,amount:15000,currency_id:17,status}});}
    throw Error("Unexpected FedaPay call "+url);
  };
  const celtiis=await call("/api/payments/create",{method:"POST",token:r.data.payment_access_token,body:{request_id:r.data.id,mode:"celtiis",phone:"+2290197340099"}});
  assert.equal(celtiis.status,200,JSON.stringify(celtiis.data));assert.equal(celtiis.data.mode,"mobile_push");
  assert.equal(lastMode,"sbin");assert.equal(lastPhone,"0197340099");assert.equal(pushes,1);
  const stored=await call(`/api/payments/status?request_id=${r.data.id}`,{token:r.data.payment_access_token});
  assert.equal(stored.data.payment_method,"celtiis");
  const moov=await call("/api/payments/create",{method:"POST",token:r.data.payment_access_token,body:{request_id:r.data.id,mode:"moov",phone:"+2290197340088"}});
  assert.equal(moov.status,200,JSON.stringify(moov.data));assert.equal(lastMode,"moov");assert.equal(lastPhone,"0197340088");
  assert.equal(transactions,2,"A pending Celtiis attempt can be replaced immediately with a fresh Moov attempt");assert.equal(pushes,2);
  assert.equal(sql.prepare("SELECT payment_method FROM service_requests WHERE id=?").get(r.data.id).payment_method,"moov");
  status="approved";
  const statusRes=await call(`/api/payments/status?request_id=${r.data.id}`,{token:r.data.payment_access_token});
  assert.equal(statusRes.status,200);assert.equal(statusRes.data.payment_status,"paid");
});
await test("declined and pending payments can be retried with any method",async()=>{
  env.FEDAPAY_SECRET_KEY="not-a-real-test-key";env.FEDAPAY_ENV="sandbox";
  const r=await call("/api/bookings",{method:"POST",body:booking});assert.equal(r.status,201);
  await call(`/api/admin/requests/${r.data.id}/confirm-price`,{method:"PATCH",token:env.ADMIN_TOKEN,body:{amount_xof:12000}});
  let created=0,pushes=0,invalidCurrency=false;const statuses=new Map(),modes=[],deleted=new Set();
  globalThis.fetch=async(url,options={})=>{
    url=String(url);
    if(url.endsWith("/token"))return Response.json({token:"retry-token-"+created,url:"https://sandbox-checkout.fedapay.com/retry"});
    if(url.endsWith("/mtn_open")||url.endsWith("/moov")||url.endsWith("/sbin")){pushes++;return Response.json({message:"ok"});}
    if(options.method==="POST"&&url.endsWith("/transactions")){created++;modes.push(JSON.parse(options.body).mode);const id="retry-"+created;statuses.set(id,"pending");return Response.json({"v1/transaction":{id}});}
    if((!options.method||options.method==="GET")&&url.includes("/transactions/")){
      const id=url.split("/").at(-1);if(deleted.has(id))return Response.json({message:"transaction deleted"},{status:404});return Response.json({"v1/transaction":{id,amount:12000,currency_id:17,...(invalidCurrency?{currency:{iso:"USD"}}:{}),status:statuses.get(id)||"pending"}});
    }
    throw Error("Unexpected FedaPay call "+url);
  };
  const first=await call("/api/payments/create",{method:"POST",token:r.data.payment_access_token,body:{request_id:r.data.id,mode:"mtn",phone:"0197340001"}});
  assert.equal(first.status,200);assert.equal(created,1);assert.equal(pushes,1);
  statuses.set("retry-1","declined");
  const checked=await call(`/api/payments/status?request_id=${r.data.id}`,{token:r.data.payment_access_token});
  assert.equal(checked.data.payment_status,"declined");
  const second=await call("/api/payments/create",{method:"POST",token:r.data.payment_access_token,body:{request_id:r.data.id,mode:"mtn",phone:"0197340001"}});
  assert.equal(second.status,200,JSON.stringify(second.data));assert.equal(created,2);assert.equal(pushes,2);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM payment_attempts WHERE service_request_id=?").get(r.data.id).n,2);
  const resend=await call("/api/payments/create",{method:"POST",token:r.data.payment_access_token,body:{request_id:r.data.id,mode:"mtn",phone:"0197340001"}});
  assert.equal(resend.status,200);assert.equal(created,3,"A pending attempt is replaced with a fresh transaction");assert.equal(pushes,3);
  assert.equal(sql.prepare("SELECT provider_status FROM payment_attempts WHERE transaction_id='retry-2'").get().provider_status,"superseded");
  deleted.add("retry-3");
  const switched=await call("/api/payments/create",{method:"POST",token:r.data.payment_access_token,body:{request_id:r.data.id,mode:"celtiis",phone:"0197340001"}});
  assert.equal(switched.status,200,JSON.stringify(switched.data));assert.equal(switched.data.mode,"mobile_push");assert.equal(created,4);assert.equal(pushes,4);assert.equal(modes[3],"sbin","Celtiis Cash uses FedaPay's sbin mode");
  assert.equal(sql.prepare("SELECT provider_status FROM payment_attempts WHERE transaction_id='retry-3'").get().provider_status,"superseded");
  const restored=await call(`/api/payments/status?request_id=${r.data.id}`,{token:r.data.payment_access_token});
  assert.equal(restored.data.payment_method,"celtiis","Celtiis remains selected after refresh");
  const switchedMoov=await call("/api/payments/create",{method:"POST",token:r.data.payment_access_token,body:{request_id:r.data.id,mode:"moov",phone:"0197340001"}});
  assert.equal(switchedMoov.status,200,JSON.stringify(switchedMoov.data));assert.equal(switchedMoov.data.mode,"mobile_push");assert.equal(created,5);assert.equal(pushes,5);assert.equal(modes[4],"moov");
  assert.equal(sql.prepare("SELECT provider_status FROM payment_attempts WHERE transaction_id='retry-4'").get().provider_status,"superseded");
  const restoredMoov=await call(`/api/payments/status?request_id=${r.data.id}`,{token:r.data.payment_access_token});
  assert.equal(restoredMoov.data.payment_method,"moov","Moov remains selected after refresh");
  const switchedMtn=await call("/api/payments/create",{method:"POST",token:r.data.payment_access_token,body:{request_id:r.data.id,mode:"mtn",phone:"0197340001"}});
  assert.equal(switchedMtn.status,200,JSON.stringify(switchedMtn.data));assert.equal(switchedMtn.data.mode,"mobile_push");assert.equal(created,6);assert.equal(pushes,6);assert.equal(modes[5],"mtn_open");
  const restoredMtn=await call(`/api/payments/status?request_id=${r.data.id}`,{token:r.data.payment_access_token});
  assert.equal(restoredMtn.data.payment_method,"mtn","MTN selection survives refresh with the XWELIO method key");
  invalidCurrency=true;
  const wrongCurrency=await call("/api/payments/create",{method:"POST",token:r.data.payment_access_token,body:{request_id:r.data.id,mode:"mtn",phone:"0197340001"}});
  assert.equal(wrongCurrency.status,409);assert.equal(wrongCurrency.data.code,"PAYMENT_REVIEW_REQUIRED");assert.equal(created,6);assert.equal(pushes,6);
});
await test("FedaPay creation rejection explains provider reason without leaving a 4xx lock",async()=>{
  env.FEDAPAY_SECRET_KEY="not-a-real-test-key";env.FEDAPAY_ENV="sandbox";
  const r=await call("/api/bookings",{method:"POST",body:booking});assert.equal(r.status,201);
  await call(`/api/admin/requests/${r.data.id}/confirm-price`,{method:"PATCH",token:env.ADMIN_TOKEN,body:{amount_xof:10}});
  let attemptedAmount=0;
  globalThis.fetch=async(_url,options={})=>{
    attemptedAmount=JSON.parse(options.body).amount;
    return Response.json({message:"Synthetic amount policy refusal",errors:{amount:["Amount is below the provider minimum."]}},{status:422});
  };
  const result=await call("/api/payments/create",{method:"POST",token:r.data.payment_access_token,body:{request_id:r.data.id,mode:"mtn",phone:"0197340001"}});
  assert.equal(result.status,502);
  assert.equal(attemptedAmount,10,"The confirmed amount is sent unchanged to FedaPay");
  assert.match(result.data.error,/below the provider minimum/i,"The specific provider response is shown instead of the generic message");
  assert.equal(sql.prepare("SELECT payment_status FROM service_requests WHERE id=?").get(r.data.id).payment_status,"ready","A provider 4xx response does not leave payment permanently locked");
});
await test("Mobile Money payment is requested from the XWELIO SERVICES page without redirection",async()=>{
  env.FEDAPAY_SECRET_KEY="not-a-real-test-key";env.FEDAPAY_ENV="sandbox";
  const r=await call("/api/bookings",{method:"POST",body:booking});assert.equal(r.status,201);
  await call(`/api/admin/requests/${r.data.id}/confirm-price`,{method:"PATCH",token:env.ADMIN_TOKEN,body:{amount_xof:12000}});
  let pushed=null,pushPath="",createdMode="";
  globalThis.fetch=async(url,options={})=>{
    url=String(url);
    if(url.endsWith("/token"))return Response.json({token:"push-token",url:"https://sandbox-checkout.fedapay.com/x"});
    if(url.endsWith("/mtn_open")){pushPath=url;pushed=JSON.parse(options.body);return Response.json({message:"ok"});}
    if(options.method==="POST"){const body=JSON.parse(options.body);createdMode=body.mode;assert.equal(body.mode,"mtn_open");assert.equal(body.customer.phone_number.number,"0197340001");return Response.json({"v1/transaction":{id:777}});}
    return Response.json({"v1/transaction":{id:777,amount:12000,currency_id:17,status:"pending"}});
  };
  const bad=await call("/api/payments/create",{method:"POST",token:r.data.payment_access_token,body:{request_id:r.data.id,mode:"orange",phone:"0197340000"}});
  assert.equal(bad.status,400);
  const res=await call("/api/payments/create",{method:"POST",token:r.data.payment_access_token,body:{request_id:r.data.id,mode:"mtn",phone:"+2290197340001"}});
  assert.equal(res.status,200,JSON.stringify(res.data));assert.equal(res.data.mode,"mobile_push");
  assert.equal(createdMode,"mtn_open");assert.ok(pushPath.endsWith("/mtn_open"));
  assert.ok(!Object.hasOwn(pushed,"mode"));
  assert.equal(pushed.token,"push-token");assert.equal(pushed.phone_number.number,"0197340001");assert.equal(pushed.phone_number.country,"BJ");
  assert.ok(!res.data.payment_url,"No external page is needed for Mobile Money");
});
await test("Moov selection reaches the Moov push endpoint and is stored as Moov",async()=>{
  env.FEDAPAY_SECRET_KEY="not-a-real-test-key";env.FEDAPAY_ENV="sandbox";
  const r=await call("/api/bookings",{method:"POST",body:booking});assert.equal(r.status,201);
  await call(`/api/admin/requests/${r.data.id}/confirm-price`,{method:"PATCH",token:env.ADMIN_TOKEN,body:{amount_xof:12000}});
  let createdMode="",pushEndpoint="",pushBody=null;
  globalThis.fetch=async(url,options={})=>{
    url=String(url);
    if(url.endsWith("/token"))return Response.json({token:"moov-push-token",url:"https://sandbox-checkout.fedapay.com/moov"});
    if(url.endsWith("/moov")){pushEndpoint="/moov";pushBody=JSON.parse(options.body);return Response.json({message:"ok"});}
    if(options.method==="POST"){const body=JSON.parse(options.body);createdMode=body.mode;return Response.json({"v1/transaction":{id:"moov-transaction"}});}
    return Response.json({"v1/transaction":{id:"moov-transaction",amount:12000,currency_id:17,status:"pending"}});
  };
  const result=await call("/api/payments/create",{method:"POST",token:r.data.payment_access_token,body:{request_id:r.data.id,mode:"moov",phone:"+2290197340001"}});
  assert.equal(result.status,200,JSON.stringify(result.data));assert.equal(result.data.mode,"mobile_push");
  assert.equal(createdMode,"moov");assert.equal(pushEndpoint,"/moov");
  assert.ok(!Object.hasOwn(pushBody,"mode"));
  assert.equal(pushBody.phone_number.number,"0197340001");assert.equal(pushBody.phone_number.country,"BJ");
  assert.equal(sql.prepare("SELECT payment_method FROM service_requests WHERE id=?").get(r.data.id).payment_method,"moov");
});
await test("wrong FedaPay amount cannot mark a booking paid",async()=>{
  const r=await call("/api/bookings",{method:"POST",body:booking});
  await call(`/api/admin/requests/${r.data.id}/confirm-price`,{method:"PATCH",token:env.ADMIN_TOKEN,body:{amount_xof:17000}});
  sql.prepare("UPDATE service_requests SET fedapay_transaction_id='test-other',payment_status='pending' WHERE id=?").run(r.data.id);
  globalThis.fetch=async()=>Response.json({"v1/transaction":{id:"test-other",amount:1,currency:{iso:"XOF"},status:"approved"}});
  const mismatch=await call("/api/payments/status?request_id="+r.data.id,{token:r.data.payment_access_token});
  assert.equal(mismatch.status,409);
  assert.equal(mismatch.data.reference,r.data.reference,"A payment mismatch shows the human request reference, not the internal UUID");
  assert.equal(mismatch.data.final_amount_xof,17000);
  assert.equal(sql.prepare("SELECT payment_status FROM service_requests WHERE id=?").get(r.data.id).payment_status,"pending");
});
await test("approved payments send one XWELIO receipt and save the commission",async()=>{
  const r=await call("/api/bookings",{method:"POST",body:{...booking,email:"receipt-client@example.invalid"}});
  assert.equal(r.status,201,JSON.stringify(r.data));
  await call(`/api/admin/requests/${r.data.id}/confirm-price`,{method:"PATCH",token:env.ADMIN_TOKEN,body:{amount_xof:12000}});
  env.FEDAPAY_SECRET_KEY="not-a-real-test-key";env.FEDAPAY_ENV="sandbox";
  env.RESEND_API_KEY="runtime-test-only";env.RESEND_FROM="contact@xwelio.bj";
  let receiptAttempts=0;const accepted=[];
  globalThis.fetch=async(url,options={})=>{
    url=String(url);
    if(url==="https://api.resend.com/emails"){
      const message=JSON.parse(options.body);
      if(String(message.subject||"").startsWith("Paiement XWELIO SERVICES confirmé")){
        receiptAttempts++;
        if(receiptAttempts===1)return Response.json({message:"temporary test failure"},{status:503});
        accepted.push({message,idempotencyKey:options.headers["Idempotency-Key"]});
      }
      return Response.json({id:"synthetic-email"});
    }
    if(url.endsWith("/transactions/receipt-transaction")){
      return Response.json({"v1/transaction":{id:"receipt-transaction",amount:12000,currency:{iso:"XOF"},mode:"mtn_open",status:"approved"}});
    }
    throw Error("Unexpected payment confirmation call "+url);
  };
  sql.prepare("UPDATE service_requests SET fedapay_transaction_id='receipt-transaction',payment_status='pending',payment_method='card',commission_xof=NULL WHERE id=?").run(r.data.id);
  sql.prepare("INSERT INTO payment_attempts(id,service_request_id,transaction_id,amount_xof,payment_method,provider_status) VALUES(?,?,?,?,?,'pending')").run("receipt-attempt",r.data.id,"receipt-transaction",12000,"card");
  const verified=await call("/api/payments/status?request_id="+r.data.id,{token:r.data.payment_access_token});
  assert.equal(verified.status,200);assert.equal(verified.data.payment_status,"paid");
  assert.equal(sql.prepare("SELECT commission_xof,payment_confirmation_email_status FROM service_requests WHERE id=?").get(r.data.id).commission_xof,1800);
  assert.equal(sql.prepare("SELECT payment_method FROM service_requests WHERE id=?").get(r.data.id).payment_method,"mtn","The verified provider mode, not the selected radio, is saved.");
  assert.equal(sql.prepare("SELECT payment_confirmation_email_status FROM service_requests WHERE id=?").get(r.data.id).payment_confirmation_email_status,"failed","An email failure does not undo the confirmed payment");
  const retried=await call("/api/payments/status?request_id="+r.data.id,{token:r.data.payment_access_token});
  assert.equal(retried.data.payment_status,"paid");
  assert.equal(sql.prepare("SELECT payment_confirmation_email_status FROM service_requests WHERE id=?").get(r.data.id).payment_confirmation_email_status,"sent");
  await call("/api/payments/status?request_id="+r.data.id,{token:r.data.payment_access_token});
  assert.equal(receiptAttempts,2,"The failed receipt is retried, then suppressed after acceptance");
  assert.equal(accepted.length,1);
  assert.equal(accepted[0].message.from,"XWELIO SERVICES <contact@xwelio.bj>");
  assert.deepEqual(accepted[0].message.to,["receipt-client@example.invalid"]);
  assert.match(accepted[0].message.subject,/XWELIO SERVICES confirmé/);
  assert.match(accepted[0].message.html,/MTN MoMo/);
  assert.match(accepted[0].message.html,/12[ \u202f]?000 FCFA/);
  assert.ok(accepted[0].idempotencyKey,"Receipt retries use a stable provider idempotency key");
  assert.match(accepted[0].message.text,/12[ \u00a0\u202f]?000 FCFA/);
  assert.match(accepted[0].message.text,new RegExp(r.data.reference));
  delete env.RESEND_API_KEY;delete env.RESEND_FROM;
});
await test("paid orders advance through provider tracking and show the timeline to their client",async()=>{
 env.RESEND_API_KEY="fulfillment-test-only";env.RESEND_FROM="XWELIO <test@example.invalid>";
 globalThis.fetch=emailFetch;
 const r=await call("/api/bookings",{method:"POST",token:client.token,body:{...booking,providerName:"Prestataire suivi"}});
 assert.equal(r.status,201,JSON.stringify(r.data));
 const id=r.data.id;
 const clientCannotTrack=await call(`/api/admin/requests/${id}/fulfillment`,{method:"POST",token:client.token,body:{status:"sent_to_provider"}});
 assert.ok([401,403].includes(clientCannotTrack.status),"Only the admin can advance fulfillment");
 const unpaid=await call(`/api/admin/requests/${id}/fulfillment`,{method:"POST",token:env.ADMIN_TOKEN,body:{status:"sent_to_provider"}});
 assert.equal(unpaid.status,409,"An unpaid order cannot start provider fulfillment");
 sql.prepare("UPDATE service_requests SET final_payment_amount_xof=10000,payment_status='paid',commission_xof=1500 WHERE id=?").run(id);
 const skipped=await call(`/api/admin/requests/${id}/fulfillment`,{method:"POST",token:env.ADMIN_TOKEN,body:{status:"accepted_by_provider"}});
 assert.equal(skipped.status,409,"Fulfillment steps cannot be skipped");
 const emailStart=messages.length;
 const sent=await call(`/api/admin/requests/${id}/fulfillment`,{method:"POST",token:env.ADMIN_TOKEN,body:{status:"sent_to_provider"}});
 assert.equal(sent.status,200);assert.equal(sent.data.fulfillment_status,"sent_to_provider");assert.equal(sent.data.customer_email_sent,true);assert.equal(sent.data.admin_email_sent,true);
 assert.equal(sql.prepare("SELECT status FROM service_requests WHERE id=?").get(id).status,"assigned");
 assert.ok(sql.prepare("SELECT fulfillment_sent_at FROM service_requests WHERE id=?").get(id).fulfillment_sent_at);
 const duplicate=await call(`/api/admin/requests/${id}/fulfillment`,{method:"POST",token:env.ADMIN_TOKEN,body:{status:"sent_to_provider"}});
 assert.equal(duplicate.status,200);assert.equal(duplicate.data.idempotent,true);
 for(const [status,column,orderStatus] of [["accepted_by_provider","fulfillment_accepted_at","accepted"],["in_progress","fulfillment_processing_at","in_progress"],["confirmed_by_provider","fulfillment_confirmed_at","completed"]]){
  const moved=await call(`/api/admin/requests/${id}/fulfillment`,{method:"POST",token:env.ADMIN_TOKEN,body:{status}});
  assert.equal(moved.status,200,JSON.stringify(moved.data));assert.equal(moved.data.fulfillment_status,status);assert.equal(moved.data.customer_email_sent,true);assert.equal(moved.data.admin_email_sent,true);
  assert.ok(sql.prepare(`SELECT ${column} FROM service_requests WHERE id=?`).get(id)[column]);
  assert.equal(sql.prepare("SELECT status FROM service_requests WHERE id=?").get(id).status,orderStatus,"The client/admin request state follows the provider milestone");
 }
 assert.equal(messages.length,emailStart+8,"Each distinct provider fulfillment advance emails the customer and administration");
 for(const [index,statusLabel] of ["Commande transmise","Commande prise en charge","en cours de traitement","Prestation finalisée"].entries()){
  const clientMail=messages[emailStart+index*2],adminMail=messages[emailStart+index*2+1];
  assert.equal(clientMail.from,"XWELIO SERVICES <test@example.invalid>");
  assert.deepEqual(clientMail.to,["client@example.invalid"]);
  assert.ok(clientMail.subject.includes("XWELIO SERVICES"));
  assert.match(clientMail.html,/Nettoyage/);
  assert.match(clientMail.html,/Prestataire suivi/);
  assert.match(clientMail.html,new RegExp(statusLabel,"i"));
  assert.deepEqual(adminMail.to,["xwelio.services@gmail.com"]);
  assert.equal(adminMail.from,"XWELIO SERVICES <test@example.invalid>");
 }
 const finalDuplicate=await call(`/api/admin/requests/${id}/fulfillment`,{method:"POST",token:env.ADMIN_TOKEN,body:{status:"confirmed_by_provider"}});
 assert.equal(finalDuplicate.status,409,"The closed tracking sequence cannot advance again");
 const resend=await call(`/api/admin/requests/${id}/fulfillment`,{method:"POST",token:env.ADMIN_TOKEN,body:{status:"confirmed_by_provider",resend:true}});
 assert.equal(resend.status,200);assert.equal(resend.data.idempotent,true);assert.equal(resend.data.customer_email_sent,true);assert.equal(resend.data.admin_email_sent,true);
 const list=await call("/api/clients/requests",{token:client.token});
 const order=list.data.requests.find(x=>x.id===id);
 assert.equal(order.fulfillment_status,"confirmed_by_provider");
 assert.ok(order.fulfillment_sent_at&&order.fulfillment_accepted_at&&order.fulfillment_processing_at&&order.fulfillment_confirmed_at);
 assert.equal(order.requested_provider_name,"Prestataire suivi");
});
await test("published profile saves address without changing account ownership or email",async()=>{
 const r=await call("/api/clients/profile",{method:"POST",token:client.token,body:{full_name:"Client Profil",phone:"0197340000",address:"Adresse test",district:"Quartier test",city:"Cotonou",email:"attacker@example.invalid",id:"another"}});
 assert.equal(r.status,200,JSON.stringify(r.data));assert.equal(r.data.client.id,client.client.id);
 assert.equal(r.data.client.email,"client@example.invalid");
 assert.equal((await call("/api/clients/me",{token:client.token})).data.client.address,"Adresse test");
 const login=await call("/api/clients/login",{method:"POST",body:{email:"client@example.invalid",password:"Example-test-password-42"}});
 assert.equal(login.data.client.address,"Adresse test","Do not erase saved profile fields after signing in again");
 assert.ok(!JSON.stringify(r.data).includes("password_hash"));
});
await test("published scheduled request can be edited then cancelled only by its owner",async()=>{
  const r=await call("/api/bookings",{method:"POST",token:client.token,body:{...booking,service:"Catégorie sans partenaire",requestedDate:"2030-01-10",requestedTime:"09:30"}});
 assert.equal(r.status,201);
 let list=(await call("/api/clients/requests",{token:client.token})).data.requests;
 assert.equal(list.find(x=>x.id===r.data.id).requested_time,"09:30");
 const path="/api/clients/requests/"+r.data.id;
 assert.equal((await call(path+"/update",{method:"POST",token:client.token,body:{description:"Invalid schedule",requested_date:"2030-01-10-invalid",requested_time:"09:30-extra"}})).status,400);
 assert.equal((await call(path+"/update",{method:"POST",token:guest.payment_access_token,body:{description:"Intrusion"}})).status,401);
 assert.equal((await call(path+"/update",{method:"POST",token:client.token,body:{description:"Nouvelle description",requested_date:"2030-02-11",requested_time:"10:00"}})).status,200);
 assert.equal((await call(path+"/cancel",{method:"POST",token:client.token,body:{reason:"Changement de programme"}})).status,200);
 assert.equal((await call(path+"/update",{method:"POST",token:client.token,body:{description:"Réouverture"}})).status,409);
 assert.equal(sql.prepare("SELECT status FROM service_requests WHERE id=?").get(r.data.id).status,"cancelled");
});
await test("invalid calendar dates and times never persist",async()=>{
 for(const fields of [{requestedDate:"2030-02-31"},{requestedDate:"2030-01-01",requestedTime:"25:00"},{requestedTime:"09:00"}]){
  assert.equal((await call("/api/bookings",{method:"POST",body:{...booking,...fields}})).status,400);
 }
});
await test("published support never claims delivery when mail is unavailable",async()=>{
 const r=await call("/api/bookings",{method:"POST",token:client.token,body:booking});
 const path="/api/clients/requests/"+r.data.id+"/support";
 const saved=env.RESEND_FROM;delete env.RESEND_FROM;
 assert.equal((await call(path,{method:"POST",token:client.token,body:{message:"Question test"}})).status,503);
 env.RESEND_FROM=saved;
});
await test("password reset is private, throttled, single-use and revokes existing sessions",async()=>{
 env.RESEND_API_KEY="mail-provider-test-only";env.RESEND_FROM="tests@example.invalid";
 const sent=[];globalThis.fetch=async(url,options)=>{assert.equal(String(url),"https://api.resend.com/emails");sent.push(JSON.parse(options.body));return Response.json({id:"mock-reset-message"});};
 const body={email:"client@example.invalid"};
 const r=await call("/api/clients/password-reset/request",{method:"POST",body});
 assert.equal(r.status,200);assert.equal(sent.length,1);
 const raw=sent[0].html.match(/reset=([a-f0-9]+)/)?.[1];assert.ok(raw);
 assert.ok(!JSON.stringify(r.data).includes(raw));
 assert.ok(!JSON.stringify(sql.prepare("SELECT * FROM customer_password_resets").all()).includes(raw));
 assert.equal((await call("/api/clients/password-reset/request",{method:"POST",body})).status,200);
 assert.equal(sent.length,1);
 const absent=await call("/api/clients/password-reset/request",{method:"POST",body:{email:"absent@example.invalid"}});
 assert.deepEqual(absent.data,r.data);
 const password="New-test-password-42";
 assert.equal((await call("/api/clients/password-reset/confirm",{method:"POST",body:{token:raw,password}})).status,200);
 assert.equal((await call("/api/clients/me",{token:client.token})).status,401);
 assert.equal((await call("/api/clients/password-reset/confirm",{method:"POST",body:{token:raw,password}})).status,400);
 assert.equal((await call("/api/clients/login",{method:"POST",body:{email:body.email,password:"Example-test-password-42"}})).status,401);
 assert.equal((await call("/api/clients/login",{method:"POST",body:{email:body.email,password}})).status,200);
});
await test("legacy profiles preserve account identity and cannot bypass a suspended modern account",async()=>{
 const source=sql.prepare("SELECT password_salt,password_hash FROM customer_accounts WHERE id=?").get(client.client.id);
 sql.prepare("INSERT INTO client_accounts(id,full_name,email,phone,password_salt,password_hash) VALUES('legacy-profile','Client Historique','legacy@example.invalid','0197340000',?,?)").run(source.password_salt,source.password_hash);
 const login=await call("/api/clients/login",{method:"POST",body:{email:"legacy@example.invalid",password:"New-test-password-42"}});
 assert.equal(login.status,200);
 const profile=await call("/api/clients/profile",{method:"POST",token:login.data.token,body:{full_name:"Client Historique",phone:"0197340000",address:"Adresse historique"}});
 assert.equal(profile.status,200);assert.equal(profile.data.client.id,"legacy-profile");
 sql.prepare("UPDATE customer_accounts SET is_active=0 WHERE id='legacy-profile'").run();
 assert.equal((await call("/api/clients/me",{token:login.data.token})).status,401);
 assert.equal((await call("/api/clients/requests",{token:login.data.token})).status,401);
 assert.equal((await call("/api/bookings",{method:"POST",token:login.data.token,body:booking})).status,401);
});
await test("expired password reset cannot change an account password",async()=>{
 const raw="expired-reset-test-only",hash=Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw))).toString("hex");
 sql.prepare("INSERT INTO customer_password_resets(id,customer_id,token_hash,expires_at) VALUES('expired-reset',?,?,datetime('now','-1 minute'))").run(client.client.id,hash);
 assert.equal((await call("/api/clients/password-reset/confirm",{method:"POST",body:{token:raw,password:"Another-test-password-42"}})).status,400);
});
globalThis.fetch=realFetch;
console.log(`${count} runtime tests passed; ${failures.length} failed.`);
if (failures.length) process.exitCode = 1;
