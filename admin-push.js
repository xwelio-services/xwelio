// Notifications Web Push vers l'application administrateur installée (iPhone, Android, ordinateur).
// Chiffrement RFC 8291 (aes128gcm) + authentification VAPID (RFC 8292), uniquement via WebCrypto.
// La paire de clés VAPID est créée une seule fois et conservée dans D1 (table admin_push_config).

const enc = new TextEncoder();
const b64u = buf => { let s = ""; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const unb64u = s => { s = String(s || "").replace(/-/g, "+").replace(/_/g, "/"); s += "=".repeat((4 - s.length % 4) % 4); return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const concat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };

async function vapidKeys(env) {
  let row = await env.DB.prepare("SELECT public_key,private_jwk FROM admin_push_config WHERE id=1").first();
  if (!row) {
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const publicKey = b64u(await crypto.subtle.exportKey("raw", pair.publicKey));
    const privateJwk = JSON.stringify(await crypto.subtle.exportKey("jwk", pair.privateKey));
    await env.DB.prepare("INSERT OR IGNORE INTO admin_push_config(id,public_key,private_jwk) VALUES(1,?,?)").bind(publicKey, privateJwk).run();
    row = await env.DB.prepare("SELECT public_key,private_jwk FROM admin_push_config WHERE id=1").first();
  }
  return { publicKey: row.public_key, privateJwk: JSON.parse(row.private_jwk) };
}

export async function pushPublicKey(env) { return (await vapidKeys(env)).publicKey; }

async function vapidHeader(endpoint, keys) {
  const key = await crypto.subtle.importKey("jwk", keys.privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const header = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: "mailto:xwelio.services@gmail.com" })));
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(header + "." + claims));
  return "vapid t=" + header + "." + claims + "." + b64u(signature) + ", k=" + keys.publicKey;
}

async function hkdf(salt, ikm, info, bytes) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, bytes * 8));
}

export async function encryptPayload(subscription, payload) {
  const uaPublic = unb64u(subscription.p256dh), authSecret = unb64u(subscription.auth);
  const local = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", local.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, local.privateKey, 256));
  const prk = await hkdf(authSecret, shared, concat(enc.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, prk, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, prk, enc.encode("Content-Encoding: nonce\0"), 12);
  const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, concat(enc.encode(payload), new Uint8Array([2]))));
  return concat(salt, new Uint8Array([0, 0, 16, 0]), new Uint8Array([asPublic.length]), asPublic, cipher);
}

export async function sendPushToSubscription(env, subscription, message, keys) {
  keys = keys || await vapidKeys(env);
  const body = await encryptPayload(subscription, JSON.stringify(message));
  const response = await fetch(subscription.endpoint, {
    method: "POST",
    headers: { "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "high", Authorization: await vapidHeader(subscription.endpoint, keys) },
    body
  });
  if (response.status === 404 || response.status === 410) {
    await env.DB.prepare("DELETE FROM admin_push_subscriptions WHERE endpoint=?").bind(subscription.endpoint).run();
  }
  return response.status;
}

// Envoie une notification à tous les appareils administrateur abonnés. Ne lève jamais d'erreur :
// une notification manquée ne doit pas bloquer une commande, une candidature ou un paiement.
export async function notifyAdmins(env, title, body, url = "/admin.html") {
  try {
    if (!env.DB) return { sent: 0 };
    const subs = (await env.DB.prepare("SELECT endpoint,p256dh,auth FROM admin_push_subscriptions").all()).results || [];
    if (!subs.length) return { sent: 0 };
    const keys = await vapidKeys(env);
    const message = { title: String(title || "XWELIO SERVICES").slice(0, 120), body: String(body || "").slice(0, 240), url };
    const results = await Promise.allSettled(subs.map(s => sendPushToSubscription(env, s, message, keys)));
    return { sent: results.filter(r => r.status === "fulfilled" && r.value >= 200 && r.value < 300).length, total: subs.length };
  } catch (error) {
    console.error("Admin push unavailable", error?.message || error);
    return { sent: 0 };
  }
}

export async function saveSubscription(env, sub, label) {
  const endpoint = String(sub?.endpoint || ""), p256dh = String(sub?.keys?.p256dh || ""), auth = String(sub?.keys?.auth || "");
  if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000 || !/^[A-Za-z0-9_-]{80,100}$/.test(p256dh) || !/^[A-Za-z0-9_-]{16,32}$/.test(auth)) throw Error("Abonnement aux notifications invalide.");
  await env.DB.prepare("INSERT INTO admin_push_subscriptions(id,endpoint,p256dh,auth,device_label) VALUES(?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET p256dh=excluded.p256dh,auth=excluded.auth,device_label=excluded.device_label")
    .bind(crypto.randomUUID(), endpoint, p256dh, auth, String(label || "").slice(0, 80)).run();
}
