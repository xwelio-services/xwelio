import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const root=path.resolve(new URL("..",import.meta.url).pathname);
const context={window:{}};
vm.runInNewContext(fs.readFileSync(path.join(root,"site-public/directory-images.js"),"utf8"),context);
const api=context.window;
assert.equal(api.xwelioDirectoryImageCategories.length,15,"every public directory category has a real local photo");
for(const [index,category] of api.xwelioDirectoryImageCategories.entries()){
  const image=api.xwelioDirectoryImage({id:"provider-"+index,category});
  assert.ok(image.startsWith("data:image/svg+xml;charset=UTF-8,"),`${category} gets a local category-specific visual`);
  const svg=decodeURIComponent(image.split(",")[1]);
  assert.match(svg,/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/,`${category} visual is valid SVG data`);
  assert.match(svg.replaceAll("&amp;","&"),new RegExp(category.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),"i"),`${category} visual is labeled for the category`);
}
const sameCategoryA=api.xwelioDirectoryImage({id:"provider-a",business_name:"Service A",category:"Nettoyage"});
const sameCategoryB=api.xwelioDirectoryImage({id:"provider-b",business_name:"Service B",category:"Nettoyage"});
assert.notEqual(sameCategoryA,sameCategoryB,"Listings without official photos receive distinct visuals even in the same category");
assert.match(api.xwelioDirectoryImage({category:"Inconnu"}),/^data:image\/svg\+xml;charset=UTF-8,/,"Unknown categories get a neutral generated visual instead of a mismatched photo");
assert.equal(api.xwelioDirectoryImage({category:"Commerce",photo_url:"/uploads/verified.jpg"}),"/uploads/verified.jpg");
assert.deepEqual(Array.from(api.xwelioDirectoryUniqueLabels(["Restaurant","Restaurants"])),["Restaurant"]);
assert.deepEqual(Array.from(api.xwelioDirectoryUniqueLabels(["Nettoyage professionnel et désinfection","Nettoyage"])),["Nettoyage professionnel et désinfection"]);
assert.deepEqual(Array.from(api.xwelioDirectoryUniqueText(["Cotonou","Cotonou"])),["Cotonou"]);
assert.equal(api.xwelioDirectoryDescription({specialty:"Restaurant",category:"Restaurants",city:"Cotonou",district:"Houeyiho",description:"Restaurant à Cotonou — Houeyiho"}),"");
assert.equal(api.xwelioDirectoryDescription({description:"Cuisine béninoise, terrasse et plats du jour"}),"Cuisine béninoise, terrasse et plats du jour");
console.log("XWELIO directory visuals: OK (category-matched unique fallbacks; official photos preserved)");
