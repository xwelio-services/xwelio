import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { database } from "../tests/database.mjs";

// Read-only: inspect schema metadata, never customer records or secret values.
// Never run historical ALTER migrations blindly against a manually managed database.
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const remote=process.argv.includes("--remote");
const wrangler=process.platform==="win32"?"wrangler.cmd":"wrangler";
const run=spawnSync(wrangler,["d1","execute","xwelio-db",remote?"--remote":"--local","--json",
  "--command","SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';"],{cwd:root,encoding:"utf8"});
if(run.status!==0){console.error("Impossible de lire le schéma D1. Vérifiez l’authentification Cloudflare et les droits D1 Read.");process.exit(1);}
const parse=text=>{
  const start=text.indexOf("[");
  if(start<0)throw Error("Réponse Wrangler inattendue.");
  return JSON.parse(text.slice(start));
};
const tables=parse(run.stdout).flatMap(r=>r.results||[]).map(r=>r.name);
const {sql:expected}=database();
const expectedTables=expected.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(r=>r.name);
const missing=[];
for(const name of expectedTables){
  if(!tables.includes(name)){missing.push({table:name,missing_table:true});continue;}
  const query=spawnSync(wrangler,["d1","execute","xwelio-db",remote?"--remote":"--local","--json","--command",`PRAGMA table_info("${name}");`],{cwd:root,encoding:"utf8"});
  if(query.status!==0){console.error("Lecture D1 interrompue. Aucun changement appliqué.");process.exit(1);}
  const actual=parse(query.stdout).flatMap(r=>r.results||[]).map(r=>r.name);
  const columns=expected.prepare(`PRAGMA table_info("${name}")`).all().map(r=>r.name).filter(c=>!actual.includes(c));
  if(columns.length)missing.push({table:name,missing_columns:columns});
}
console.log(JSON.stringify({environment:remote?"remote":"local",schema_compatible:missing.length===0,missing},null,2));
if(missing.length){
  console.error("Schéma incomplet. Sauvegarder D1, puis appliquer seulement les migrations/colonnes manquantes après vérification.");
  process.exitCode=1;
}
