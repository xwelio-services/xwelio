import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const root=path.resolve(new URL("..",import.meta.url).pathname);
const context={window:{}};
vm.runInNewContext(fs.readFileSync(path.join(root,"site-public/directory-images.js"),"utf8"),context);
const api=context.window;
assert.equal(api.xwelioDirectoryImageCategories.length,15,"every public directory category has a real local photo");
for(const category of api.xwelioDirectoryImageCategories){
  const image=api.xwelioDirectoryImage({category});
  assert.ok(fs.existsSync(path.join(root,"site-public",image)),`${category} maps to an existing local photo`);
}
assert.equal(api.xwelioDirectoryImage({category:"Hôtels"}),"assets/slides/sun-beach-hotel.jpg");
assert.equal(api.xwelioDirectoryImage({category:"Commerce"}),"assets/slides/centre-commercial-erevan.jpg");
assert.equal(api.xwelioDirectoryImage({category:"Inconnu"}),"assets/slides/cotonou-centre-ville.jpg");
assert.equal(api.xwelioDirectoryImage({category:"Commerce",photo_url:"/uploads/verified.jpg"}),"/uploads/verified.jpg");
assert.deepEqual(Array.from(api.xwelioDirectoryUniqueLabels(["Restaurant","Restaurants"])),["Restaurant"]);
assert.deepEqual(Array.from(api.xwelioDirectoryUniqueLabels(["Nettoyage professionnel et désinfection","Nettoyage"])),["Nettoyage professionnel et désinfection"]);
assert.deepEqual(Array.from(api.xwelioDirectoryUniqueText(["Cotonou","Cotonou"])),["Cotonou"]);
assert.equal(api.xwelioDirectoryDescription({specialty:"Restaurant",category:"Restaurants",city:"Cotonou",district:"Houeyiho",description:"Restaurant à Cotonou — Houeyiho"}),"");
assert.equal(api.xwelioDirectoryDescription({description:"Cuisine béninoise, terrasse et plats du jour"}),"Cuisine béninoise, terrasse et plats du jour");
console.log("XWELIO directory image fallbacks: OK (15 categories; official photos preserved)");
