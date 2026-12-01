import fs from "node:fs";
import assert from "node:assert/strict";

const read = (path) => fs.readFileSync(new URL("../" + path, import.meta.url), "utf8");
const html = read("index.html");
const js = read("script.js");
const worker = read("worker.js");
const admin = read("admin.html");
const schema = read("schema.sql");
const css = read("styles.css");

const ids = new Set([...html.matchAll(/\bid=["']([^"']+)["']/g)].map((m) => m[1]));
for (const id of ["bookingForm","partnerForm","directory","service","city","provider","bookingSummary","continuePayment","paymentPending"]) {
  assert(ids.has(id), "Élément HTML manquant : " + id);
}
for (const asset of ["styles.css","script.js","assets/logo-xwelio.svg","assets/favicon.svg"]) {
  assert(fs.existsSync(new URL("../" + asset, import.meta.url)), "Fichier manquant : " + asset);
}
for (const route of ["/api/providers","/api/bookings","/api/partners/apply"]) {
  assert(js.includes(route), "Le site n'appelle pas la route " + route);
  assert(worker.includes(route), "Le Worker ne gère pas la route " + route);
}
for (const route of ["/api/admin/applications","/api/admin/providers","/api/admin/requests"]) {
  assert(admin.includes(route), "L'administration n'appelle pas la route " + route);
  assert(worker.includes(route), "Le Worker ne gère pas la route " + route);
}
for (const table of ["providers","provider_applications","service_requests","accommodations","directory_listings"]) {
  assert(schema.includes("CREATE TABLE IF NOT EXISTS " + table), "Table D1 manquante : " + table);
}
assert(css.includes("@media"), "Les styles responsive ne sont pas présents.");
console.log("XWELIO smoke tests: OK");
