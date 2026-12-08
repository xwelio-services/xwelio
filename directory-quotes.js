// XWELIO SERVICES — official directory imports, real establishment photos and the
// provider quote circuit (client request -> provider quote -> admin validation
// -> client payment). Phone numbers and e-mails of listings are never public.

const QUOTE_DAYS = 7;
const IMAGE_TYPES = { "image/jpeg": [0xff, 0xd8, 0xff], "image/png": [0x89, 0x50, 0x4e, 0x47], "image/webp": [0x52, 0x49, 0x46, 0x46] };
const MAX_IMAGE = 5 * 1024 * 1024;
const SITE = "https://xwelio.bj";

function parseCsv(text) {
  const rows = []; let row = [], field = "", quoted = false;
  const src = String(text || "").replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === "," || c === ";") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some(v => v.trim())) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field); if (row.some(v => v.trim())) rows.push(row);
  return rows;
}

async function readImage(file) {
  if (!file || typeof file.arrayBuffer !== "function") return { error: "Ajoutez une photo (JPG, PNG ou WebP)." };
  if (file.size > MAX_IMAGE) return { error: "La photo dépasse 5 Mo." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = Object.keys(IMAGE_TYPES).find(t => IMAGE_TYPES[t].every((b, i) => bytes[i] === b));
  if (!type || bytes.length < 64) return { error: "Format refusé : utilisez une vraie photo JPG, PNG ou WebP." };
  return { bytes, type };
}

export function listingImageUrl(apiOrigin, listingId) {
  return apiOrigin + "/api/media/directory/" + encodeURIComponent(listingId);
}

async function createQuote(env, h, request, target) {
  const token = h.randomHex(32);
  const id = h.uid();
  const expires = h.sqliteUtc(Date.now() + QUOTE_DAYS * 86400000);
  await env.DB.prepare(`INSERT INTO provider_quote_requests(id,request_id,listing_id,provider_id,provider_name,provider_email,token_hash,status,expires_at)
    VALUES(?,?,?,?,?,?,?,'sent',?)`).bind(id, request.id, target.listing_id || null, target.provider_id || null, target.name, target.email || null, await h.sha(token), expires).run();
  const link = SITE + "/proposition-tarif.html#quote=" + token;
  let emailSent = false;
  if (target.email && env.RESEND_API_KEY && env.RESEND_FROM) {
    const when = [request.requested_date, request.requested_time].filter(Boolean).join(" à ");
    const html = h.brandSystemEmail(`<h2>Nouvelle demande de prestation</h2><p>Bonjour ${h.esc(target.name)},</p>
      <p>XWELIO SERVICES a reçu une demande client qui correspond à votre activité. Indiquez-nous votre tarif pour cette prestation.</p>
      <table role="presentation" cellpadding="6" style="border-collapse:collapse;width:100%;font-size:14px">
      <tr><td style="color:#526276">Référence</td><td><strong>${h.esc(request.reference || "")}</strong></td></tr>
      <tr><td style="color:#526276">Service</td><td>${h.esc([request.category, request.specialty].filter(Boolean).join(" — "))}</td></tr>
      <tr><td style="color:#526276">Lieu</td><td>${h.esc([request.district, request.city].filter(Boolean).join(", "))}</td></tr>
      ${when ? `<tr><td style="color:#526276">Date souhaitée</td><td>${h.esc(when)}</td></tr>` : ""}
      </table>
      <p style="text-align:center;margin:28px 0"><a href="${link}" style="display:inline-block;background:#102b46;color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 26px;border-radius:10px">Proposer mon tarif</a></p>
      <p style="font-size:13px;color:#526276">Ce lien personnel est valable ${QUOTE_DAYS} jours. Les coordonnées du client vous seront transmises par XWELIO SERVICES une fois le tarif validé et réglé.</p>`);
    try { emailSent = (await h.sendTransactionalEmail(env, target.email, "Demande de tarif XWELIO SERVICES — " + (request.reference || ""), html)).sent; }
    catch { emailSent = false; }
    if (emailSent) await env.DB.prepare("UPDATE provider_quote_requests SET email_sent=1 WHERE id=?").bind(id).run();
  }
  return { id, link, email_sent: emailSent };
}

// Called right after a client request is stored: sends the request to the chosen
// establishment, or to up to three matching listings, when an e-mail is known.
export async function autoSendQuotes(env, h, requestId, listingId) {
  try {
    const request = await env.DB.prepare("SELECT * FROM service_requests WHERE id=?").bind(requestId).first();
    if (!request) return 0;
    let targets = [];
    if (listingId) {
      const l = await env.DB.prepare("SELECT id,business_name,email FROM directory_listings WHERE id=? AND is_published=1").bind(listingId).first();
      if (l?.email) targets = [l];
    } else {
      const rows = (await env.DB.prepare("SELECT id,business_name,email,category,specialty,city,district,coverage_areas FROM directory_listings WHERE is_published=1 AND email IS NOT NULL AND email<>'' LIMIT 1500").all()).results || [];
      targets = rows.filter(r => h.directoryCategoryMatch(r, request.category) && h.directoryZoneMatch(r, request.city)).slice(0, 3);
    }
    for (const t of targets) await createQuote(env, h, request, { listing_id: t.id, name: t.business_name, email: t.email });
    return targets.length;
  } catch (error) { console.error("Automatic quote dispatch failed", error?.message); return 0; }
}

export async function handleDirectoryQuotes(request, env, url, origin, h) {
  const path = url.pathname, method = request.method, json = (d, s = 200) => h.json(d, s, origin);

  // Public: approved establishment photo stored in R2.
  const mediaMatch = path.match(/^\/api\/media\/directory\/([^/]+)$/);
  if (mediaMatch && method === "GET") {
    const media = await env.DB.prepare("SELECT object_key,content_type FROM directory_media WHERE listing_id=? AND status='approved' ORDER BY created_at DESC LIMIT 1").bind(decodeURIComponent(mediaMatch[1])).first();
    if (!media || !env.MEDIA_BUCKET) return json({ error: "Photo introuvable." }, 404);
    const obj = await env.MEDIA_BUCKET.get(media.object_key);
    if (!obj) return json({ error: "Photo introuvable." }, 404);
    return new Response(obj.body, { headers: { "Content-Type": media.content_type, "Cache-Control": "public, max-age=3600", "X-Content-Type-Options": "nosniff", "Access-Control-Allow-Origin": "*" } });
  }

  // Provider: open, answer and add a photo through the private e-mailed link.
  if (path === "/api/provider-quote" || path === "/api/provider-quote/photo") {
    let body = null, form = null;
    if (method === "GET") body = { token: url.searchParams.get("token") };
    else if (path.endsWith("/photo")) { try { form = await request.formData(); body = { token: form.get("token") }; } catch { body = null; } }
    else body = await h.readBody(request);
    const token = h.clean(body?.token, 100);
    if (!/^[0-9a-f]{64}$/.test(token)) return json({ error: "Lien invalide." }, 400);
    const quote = await env.DB.prepare(`SELECT q.*,s.reference,s.category,s.specialty,s.city,s.district,s.description,s.requested_date,s.requested_time,s.status AS request_status
      FROM provider_quote_requests q JOIN service_requests s ON s.id=q.request_id WHERE q.token_hash=?`).bind(await h.sha(token)).first();
    if (!quote) return json({ error: "Ce lien n’est pas reconnu. Contactez XWELIO SERVICES." }, 404);
    const expired = quote.expires_at < h.sqliteUtc(Date.now());
    const summary = { provider_name: quote.provider_name, reference: quote.reference, category: quote.category, specialty: quote.specialty, city: quote.city, district: quote.district,
      description: quote.description, requested_date: quote.requested_date, requested_time: quote.requested_time, status: expired && quote.status === "sent" ? "expired" : quote.status,
      quoted_amount_xof: quote.quoted_amount_xof, can_add_photo: Boolean(quote.listing_id) };
    if (method === "GET" && path === "/api/provider-quote") return json({ quote: summary });
    if (method !== "POST") return json({ error: "Méthode non autorisée." }, 405);
    if (path.endsWith("/photo")) {
      if (!quote.listing_id) return json({ error: "Photo non disponible pour ce profil." }, 400);
      if (!env.MEDIA_BUCKET) return json({ error: "Stockage indisponible." }, 503);
      const pending = await env.DB.prepare("SELECT count(*) n FROM directory_media WHERE listing_id=? AND source='provider' AND status='pending'").bind(quote.listing_id).first();
      if (Number(pending?.n) >= 3) return json({ error: "Vos photos sont en cours de vérification par XWELIO SERVICES." }, 429);
      const img = await readImage(form.get("photo"));
      if (img.error) return json({ error: img.error }, 400);
      const key = "directory-media/" + quote.listing_id + "/" + h.uid();
      await env.MEDIA_BUCKET.put(key, img.bytes, { httpMetadata: { contentType: img.type } });
      await env.DB.prepare("INSERT INTO directory_media(id,listing_id,object_key,content_type,source,status) VALUES(?,?,?,?, 'provider','pending')").bind(h.uid(), quote.listing_id, key, img.type).run();
      return json({ success: true, message: "Photo reçue. Elle sera publiée après vérification par XWELIO SERVICES." });
    }
    if (expired) return json({ error: "Ce lien a expiré. Contactez XWELIO SERVICES pour en recevoir un nouveau." }, 410);
    if (quote.status !== "sent") return json({ error: "Votre réponse a déjà été enregistrée." }, 409);
    if (["completed", "cancelled", "rejected"].includes(quote.request_status)) return json({ error: "Cette demande est clôturée." }, 409);
    const decline = body?.action === "decline";
    const amountText = String(body?.amount_xof ?? "").trim(), amount = Number(amountText);
    if (!decline && (!/^\d+$/.test(amountText) || amount < 100 || amount > 1000000000)) return json({ error: "Indiquez un tarif valide en FCFA." }, 400);
    const message = h.clean(body?.message, 1000);
    const changed = await env.DB.prepare("UPDATE provider_quote_requests SET status=?,quoted_amount_xof=?,provider_message=?,responded_at=CURRENT_TIMESTAMP WHERE id=? AND status='sent'")
      .bind(decline ? "declined" : "quoted", decline ? null : amount, message || null, quote.id).run();
    if (!changed.meta?.changes) return json({ error: "Votre réponse a déjà été enregistrée." }, 409);
    try {
      await h.sendMail(env, (decline ? "Prestataire indisponible — " : "Tarif reçu — ") + quote.reference,
        `<h2>${decline ? "Le prestataire a décliné" : "Nouveau tarif prestataire"}</h2><p><b>Demande :</b> ${h.esc(quote.reference)}</p><p><b>Prestataire :</b> ${h.esc(quote.provider_name)}</p>${decline ? "" : `<p><b>Tarif proposé :</b> ${amount.toLocaleString("fr-FR")} FCFA</p>`}${message ? `<p><b>Message :</b> ${h.esc(message)}</p>` : ""}<p><a href="${SITE}/admin.html">Valider dans l’espace administrateur</a></p>`);
    } catch { /* the quote is stored even if the notification fails */ }
    return json({ success: true, status: decline ? "declined" : "quoted" });
  }

  if (!path.startsWith("/api/admin/directory") && !/^\/api\/admin\/(requests\/[^/]+\/quotes|quotes\/[^/]+\/accept)$/.test(path)) return null;
  if (!await h.hasAdminAccess(request, env)) return json({ error: "Accès refusé" }, 401);

  if (path === "/api/admin/directory" && method === "GET") {
    const rows = (await env.DB.prepare(`SELECT d.id,d.business_name,d.category,d.specialty,d.city,d.district,d.email,d.phone,d.source_url,d.verification_status,d.is_published,
      (SELECT count(*) FROM directory_media m WHERE m.listing_id=d.id AND m.status='approved') AS photos,
      (SELECT m.id FROM directory_media m WHERE m.listing_id=d.id AND m.status='pending' ORDER BY m.created_at DESC LIMIT 1) AS pending_photo_id
      FROM directory_listings d ORDER BY d.category,d.business_name LIMIT 3000`).all()).results || [];
    return json({ listings: rows });
  }
  if (path === "/api/admin/directory/import" && method === "POST") {
    const body = await h.readBody(request);
    const rows = parseCsv(body?.csv);
    if (rows.length < 2) return json({ error: "Le fichier doit contenir une ligne d’en-têtes puis au moins une fiche." }, 400);
    const head = rows[0].map(x => h.norm(x).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""));
    const col = names => head.findIndex(x => names.includes(x));
    const idx = { name: col(["nom", "business_name", "etablissement", "raison_sociale", "denomination"]), category: col(["categorie", "category"]), specialty: col(["specialite", "specialty", "activite"]),
      city: col(["ville", "city", "commune"]), district: col(["quartier", "district", "arrondissement"]), email: col(["email", "e_mail", "courriel"]), phone: col(["telephone", "phone", "tel"]),
      source: col(["source", "source_url", "lien_source"]), registry: col(["registre", "registry", "source_officielle", "organisme"]), description: col(["description"]) };
    if (idx.name < 0 || idx.category < 0 || idx.city < 0) return json({ error: "Colonnes obligatoires : nom, categorie, ville." }, 400);
    if (rows.length > 2001) return json({ error: "Importez au maximum 2000 fiches à la fois." }, 400);
    let added = 0, skipped = 0; const errors = [];
    for (const [n, r] of rows.slice(1).entries()) {
      const v = k => idx[k] >= 0 ? h.clean(r[idx[k]], k === "description" ? 600 : 200) : "";
      const name = v("name"), category = v("category"), city = v("city"), email = v("email").toLowerCase(), source = v("source");
      if (!name || !category || !city) { skipped++; errors.push("Ligne " + (n + 2) + " incomplète"); continue; }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { skipped++; errors.push("Ligne " + (n + 2) + " : courriel invalide"); continue; }
      if (source && !/^https:\/\//i.test(source)) { skipped++; errors.push("Ligne " + (n + 2) + " : source non https"); continue; }
      const registry = v("registry");
      const result = await env.DB.prepare(`INSERT INTO directory_listings(id,business_name,category,specialty,description,phone,email,source_url,city,district,availability_status,verification_status,is_published,is_xwelio_partner)
        SELECT ?,?,?,?,?,?,?,?,?,?,'Disponibilité à confirmer',?,1,0
        WHERE NOT EXISTS (SELECT 1 FROM directory_listings WHERE lower(business_name)=lower(?) AND lower(city)=lower(?))`)
        .bind("xw-dir-" + h.uid().slice(0, 12), name, category, v("specialty") || null, v("description") || null, v("phone") || null, email || null, source || null, city, v("district") || null,
          registry ? "Registre officiel : " + registry : "Source publique — à vérifier", name, city).run();
      if (result.meta?.changes) added++; else skipped++;
    }
    return json({ success: true, added, skipped, errors: errors.slice(0, 20) });
  }
  const listingMatch = path.match(/^\/api\/admin\/directory\/([^/]+)$/);
  if (listingMatch && method === "PATCH") {
    const body = await h.readBody(request), id = decodeURIComponent(listingMatch[1]);
    const sets = [], args = [];
    const fields = { business_name: 200, category: 120, specialty: 160, description: 3000, phone: 50, email: 180,
      website: 300, source_url: 300, city: 100, district: 200, coverage_areas: 500,
      availability_status: 120, verification_status: 250 };
    for (const [key, max] of Object.entries(fields)) {
      if (body?.[key] === undefined) continue;
      let value = h.clean(body[key], max);
      if (key === "email") value = value.toLowerCase();
      if (["business_name", "category", "city"].includes(key) && !value) return json({ error: "Le nom, la catégorie et la ville sont obligatoires." }, 400);
      if (key === "email" && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return json({ error: "Courriel invalide." }, 400);
      if (["website", "source_url"].includes(key) && value && !/^https:\/\//i.test(value)) return json({ error: "Les liens doivent commencer par https://." }, 400);
      sets.push(key + "=?"); args.push(value || null);
    }
    if (typeof body?.is_published === "boolean") { sets.push("is_published=?"); args.push(body.is_published ? 1 : 0); }
    if (!sets.length) return json({ error: "Aucune modification." }, 400);
    const r = await env.DB.prepare("UPDATE directory_listings SET " + sets.join(",") + " WHERE id=?").bind(...args, id).run();
    return r.meta?.changes ? json({ success: true }) : json({ error: "Fiche introuvable." }, 404);
  }
  const photoMatch = path.match(/^\/api\/admin\/directory\/([^/]+)\/photo$/);
  if (photoMatch && method === "POST") {
    const id = decodeURIComponent(photoMatch[1]);
    if (!env.MEDIA_BUCKET) return json({ error: "Stockage R2 indisponible." }, 503);
    if (!await env.DB.prepare("SELECT id FROM directory_listings WHERE id=?").bind(id).first()) return json({ error: "Fiche introuvable." }, 404);
    let form; try { form = await request.formData(); } catch { return json({ error: "Envoyez la photo comme fichier." }, 400); }
    const img = await readImage(form.get("photo"));
    if (img.error) return json({ error: img.error }, 400);
    const key = "directory-media/" + id + "/" + h.uid();
    await env.MEDIA_BUCKET.put(key, img.bytes, { httpMetadata: { contentType: img.type } });
    await env.DB.prepare("INSERT INTO directory_media(id,listing_id,object_key,content_type,source,status) VALUES(?,?,?,?,'admin','approved')").bind(h.uid(), id, key, img.type).run();
    return json({ success: true, image_url: listingImageUrl(url.origin, id) });
  }
  const viewMatch = path.match(/^\/api\/admin\/directory\/media\/([^/]+)$/);
  if (viewMatch && method === "GET") {
    const media = await env.DB.prepare("SELECT object_key,content_type FROM directory_media WHERE id=?").bind(viewMatch[1]).first();
    const obj = media && env.MEDIA_BUCKET ? await env.MEDIA_BUCKET.get(media.object_key) : null;
    if (!obj) return json({ error: "Photo introuvable." }, 404);
    return new Response(obj.body, { headers: { "Content-Type": media.content_type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Access-Control-Allow-Origin": origin || "*" } });
  }
  const reviewMatch = path.match(/^\/api\/admin\/directory\/media\/([^/]+)\/(approve|reject)$/);
  if (reviewMatch && method === "POST") {
    const r = await env.DB.prepare("UPDATE directory_media SET status=? WHERE id=? AND status='pending'").bind(reviewMatch[2] === "approve" ? "approved" : "rejected", reviewMatch[1]).run();
    return r.meta?.changes ? json({ success: true }) : json({ error: "Photo introuvable ou déjà traitée." }, 404);
  }
  const quotesMatch = path.match(/^\/api\/admin\/requests\/([^/]+)\/quotes$/);
  if (quotesMatch) {
    const req = await env.DB.prepare("SELECT * FROM service_requests WHERE id=?").bind(quotesMatch[1]).first();
    if (!req) return json({ error: "Demande introuvable." }, 404);
    if (method === "GET") {
      const quotes = (await env.DB.prepare("SELECT id,listing_id,provider_id,provider_name,provider_email,status,quoted_amount_xof,provider_message,email_sent,expires_at,responded_at,created_at FROM provider_quote_requests WHERE request_id=? ORDER BY created_at DESC").bind(req.id).all()).results || [];
      const listings = ((await env.DB.prepare("SELECT id,business_name,category,specialty,city,district,coverage_areas,email,phone FROM directory_listings WHERE is_published=1 LIMIT 3000").all()).results || [])
        .filter(r => h.directoryCategoryMatch(r, req.category) && h.directoryZoneMatch(r, req.city)).slice(0, 60);
      const partners = ((await env.DB.prepare("SELECT id,business_name,full_name,category,specialty,city,email,phone FROM providers WHERE status='approved' LIMIT 500").all()).results || [])
        .filter(r => h.directoryCategoryMatch(r, req.category)).slice(0, 30);
      return json({ quotes, candidates: [...partners.map(p => ({ kind: "partner", id: p.id, name: p.business_name || p.full_name, city: p.city, email: p.email, phone: p.phone })),
        ...listings.map(l => ({ kind: "listing", id: l.id, name: l.business_name, city: l.city, email: l.email, phone: l.phone }))] });
    }
    if (method === "POST") {
      if (["completed", "cancelled", "rejected"].includes(req.status) || req.payment_status === "paid") return json({ error: "Cette demande est clôturée ou déjà réglée." }, 409);
      const body = await h.readBody(request);
      let target = null;
      if (body?.listing_id) { const l = await env.DB.prepare("SELECT id,business_name,email FROM directory_listings WHERE id=?").bind(h.clean(body.listing_id, 100)).first(); if (l) target = { listing_id: l.id, name: l.business_name, email: l.email }; }
      else if (body?.provider_id) { const p = await env.DB.prepare("SELECT id,business_name,full_name,email FROM providers WHERE id=? AND status='approved'").bind(h.clean(body.provider_id, 100)).first(); if (p) target = { provider_id: p.id, name: p.business_name || p.full_name, email: p.email }; }
      if (!target) return json({ error: "Prestataire introuvable." }, 404);
      const result = await createQuote(env, h, req, target);
      return json({ success: true, ...result }, 201);
    }
  }
  const acceptMatch = path.match(/^\/api\/admin\/quotes\/([^/]+)\/accept$/);
  if (acceptMatch && method === "POST") {
    const body = await h.readBody(request);
    const quote = await env.DB.prepare("SELECT * FROM provider_quote_requests WHERE id=?").bind(acceptMatch[1]).first();
    if (!quote || quote.status !== "quoted") return json({ error: "Aucun tarif à valider pour ce prestataire." }, 409);
    const amount = Number(body?.final_amount_xof ?? quote.quoted_amount_xof);
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 1000000000) return json({ error: "Indiquez un tarif client valide en FCFA." }, 400);
    const row = await env.DB.prepare("SELECT * FROM service_requests WHERE id=?").bind(quote.request_id).first();
    if (!row || row.fedapay_transaction_id || ["creating", "paid"].includes(row.payment_status) || ["completed", "cancelled", "rejected"].includes(row.status)) return json({ error: "Le tarif est verrouillé : paiement engagé ou demande clôturée." }, 409);
    const providerId = quote.provider_id || row.provider_id || null;
    const changed = await env.DB.prepare(`UPDATE service_requests SET final_payment_amount_xof=?,commission_xof=?,payment_status='ready',provider_id=?,status=CASE WHEN ? IS NOT NULL THEN 'assigned' ELSE status END,
      description=CASE WHEN instr(description,'Prestataire retenu par XWELIO SERVICES') THEN description ELSE substr(description || char(10) || char(10) || 'Prestataire retenu par XWELIO SERVICES : ' || ?,1,3000) END,updated_at=CURRENT_TIMESTAMP
      WHERE id=? AND fedapay_transaction_id IS NULL AND coalesce(payment_status,'') NOT IN ('creating','paid')`)
      .bind(amount, Math.round(amount * 0.15), providerId, providerId, quote.provider_name, row.id).run();
    if (!changed.meta?.changes) return json({ error: "Un paiement vient d'être engagé. Actualisez la demande." }, 409);
    await env.DB.prepare("UPDATE provider_quote_requests SET status=CASE WHEN id=? THEN 'accepted' WHEN status IN ('sent','quoted') THEN 'closed' ELSE status END WHERE request_id=?").bind(quote.id, quote.request_id).run();
    let customerEmailSent = false, providerEmailSent = false;
    if (row.customer_email && env.RESEND_API_KEY && env.RESEND_FROM) {
      const payLink = await h.createPaymentLink(env, row.id);
      const html = h.brandSystemEmail(`<p style="margin:0 0 8px">XWELIO SERVICES a retenu <strong>${h.esc(quote.provider_name)}</strong> pour votre demande.</p>` + h.paymentReadyEmail(row.customer_name, row.reference || row.id, amount, payLink));
      try { customerEmailSent = (await h.sendTransactionalEmail(env, row.customer_email, "Votre prestataire XWELIO SERVICES — " + (row.reference || ""), html)).sent; } catch { customerEmailSent = false; }
    }
    if (quote.provider_email && env.RESEND_API_KEY && env.RESEND_FROM) {
      const html = h.brandSystemEmail(`<h2>Votre tarif est retenu</h2><p>Bonjour ${h.esc(quote.provider_name)},</p><p>XWELIO SERVICES a retenu votre proposition pour la demande <strong>${h.esc(row.reference || "")}</strong> (${h.esc(row.category)}, ${h.esc(row.city)}).</p><p>XWELIO SERVICES vous transmettra les coordonnées du client et le rendez-vous dès que le paiement sera confirmé.</p>`);
      try { providerEmailSent = (await h.sendTransactionalEmail(env, quote.provider_email, "Tarif retenu — " + (row.reference || ""), html)).sent; } catch { providerEmailSent = false; }
    }
    return json({ success: true, final_amount_xof: amount, provider_name: quote.provider_name, customer_email_sent: customerEmailSent, provider_email_sent: providerEmailSent });
  }
  return null;
}
