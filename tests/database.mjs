import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";

// D1-compatible adapter backed by real SQLite. This never connects to Cloudflare.
export function database({ snapshot = process.env.XWELIO_SCHEMA_FILE } = {}) {
  const sql = new DatabaseSync(":memory:");
  if (snapshot) {
    // Schema metadata only, never a copy of production customer records.
    for (const table of JSON.parse(fs.readFileSync(snapshot, "utf8"))) sql.exec(table.sql);
  } else {
  sql.exec(fs.readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
  for (const file of fs.readdirSync(new URL("../migrations/", import.meta.url)).sort()) {
    if (file.endsWith(".sql")) sql.exec(fs.readFileSync(new URL("../migrations/" + file, import.meta.url), "utf8"));
  }
  }
  const db = {
    prepare(query) {
      let values = [];
      return {
        bind(...args) { values = args; return this; },
        async first() { return sql.prepare(query).get(...values) || null; },
        async all() { return { results: sql.prepare(query).all(...values) }; },
        async run() { const r = sql.prepare(query).run(...values); return { meta: { changes: Number(r.changes) } }; }
      };
    },
    async batch(statements) {
      sql.exec("BEGIN");
      try { const results = []; for (const s of statements) results.push(await s.run()); sql.exec("COMMIT"); return results; }
      catch (error) { sql.exec("ROLLBACK"); throw error; }
    }
  };
  return { sql, db };
}
