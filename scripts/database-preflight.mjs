import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { database } from "../tests/database.mjs";

// Read-only: inspect schema metadata, never customer records or secret values.
// Never run historical ALTER migrations blindly against a manually managed database.
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const remote=process.argv.includes("--remote");
const wrangler=process.platform==="win32"?"wrangler.cmd":"wrangler";
const {sql:expected}=database({snapshot:null});
const expectedTables=expected.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(r=>r.name);
// Fetch all metadata in one Worker startup/API round trip, rather than one per table.
const command="SELECT m.name AS table_name,p.name AS column_name FROM sqlite_master AS m JOIN pragma_table_info(m.name) AS p WHERE m.type='table' AND m.name NOT LIKE 'sqlite_%';";
const run=spawnSync(wrangler,["d1","execute","xwelio-db",remote?"--remote":"--local","--json",
  "--command",command],{cwd:root,encoding:"utf8",timeout:60000});
if(run.status!==0){console.error("Impossible de lire le schéma D1. Vérifiez l’accès et les droits de lecture ; aucun changement appliqué.",{status:run.status,signal:run.signal,error:run.error?.code});process.exit(1);}
const parse=text=>{
  const start=text.indexOf("[");
  if(start<0)throw Error("Réponse Wrangler inattendue.");
  return JSON.parse(text.slice(start));
};
const metadata=parse(run.stdout).flatMap(r=>r.results||[]);
const missing=[];
for(const name of expectedTables){
  const actual=metadata.filter(row=>row.table_name===name).map(row=>row.column_name);
  if(!actual.length){missing.push({table:name,missing_table:true});continue;}
  const columns=expected.prepare(`PRAGMA table_info("${name}")`).all().map(r=>r.name).filter(c=>!actual.includes(c));
  if(columns.length)missing.push({table:name,missing_columns:columns});
}
console.log(JSON.stringify({environment:remote?"remote":"local",schema_compatible:missing.length===0,missing},null,2));
if(missing.length){
  console.error("Schéma incomplet. Sauvegarder D1, puis appliquer seulement les migrations/colonnes manquantes après vérification.");
  process.exitCode=1;
}
