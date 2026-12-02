import { handlePartnerRoute } from "./partner-routes.js";
const ALLOWED_ORIGINS = [
  "https://xwelio-services.pages.dev",
  "https://xwelio.bj",
  "https://www.xwelio.bj"
];
const cors = origin => ({
  "Access-Control-Allow-Origin": (ALLOWED_ORIGINS.includes(origin) || /^https:\/\/[a-z0-9-]+\.xwelio-services\.pages\.dev$/.test(origin)) ? origin : ALLOWED_ORIGINS[0],
  "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Vary": "Origin"
});
const json = (data, status=200, origin="") => new Response(JSON.stringify(data), {
  status, headers: { ...cors(origin), "Content-Type":"application/json; charset=utf-8", "Cache-Control":"no-store" }
});
const clean = (v, max=2000) => v == null ? "" : String(v).trim().slice(0,max);
const uid = () => crypto.randomUUID();
const norm = s => clean(s,200).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const delivery = s => /livraison|livreur|coursier|course/.test(norm(s));
const categoryKeywords = {
  "depannage": ["depannage","plomberie","plombier","electricite","electricien","climatisation","climatiseur","froid","reparation","serrurerie","electromenager"],
  "plomberie": ["plomberie","plombier","canalisation","fuite"],
  "electricite": ["electricite","electricien","electrique","energie"],
  "climatisation": ["climatisation","climatiseur","climaticien","froid"],
  "livraison": ["livraison","livreur","coursier","colis","express","shipping","delivery"],
  "courses": ["courses","achat","marche","supermarche","pharmacie"],
  "nettoyage": ["nettoyage","menage","entretien","cleaning","janitorial"],
  "petits travaux": ["petits travaux","bricolage","peinture","menuiserie","maconnerie","vitrier","soudure"],
  "assistance technique": ["assistance technique","informatique","ordinateur","computer","gsm","telephone","maintenance","reparation telephone"],
  "transport": ["transport","chauffeur","taxi","demenagement","vehicle"],
  "appartements meubles": ["hebergement","logement","appartement","hotel","meuble"],
  "loisirs sorties": ["loisirs","restaurant","restauration","brunch","bar","lounge","rooftop","maquis","nightclub","night club","discotheque","club","evenement","spectacle","concert","festival","tourisme","activite","experience","plage","parc","cinema"],
  "restaurants": ["restaurant","resto","restauration","brunch","cafe","café","hotel-restaurant"],
  "bars lounges": ["bar","lounge","rooftop","maquis","terrasse","restaurant-bar"],
  "nightclubs": ["nightclub","night club","discotheque","club","boite de nuit"],
  "activites": ["activite","experience","loisir","plage","parc","cinema","tourisme","nautique"],
  "evenements": ["evenement","spectacle","concert","festival","soiree"],
  "sorties famille": ["famille","parc","plage","cinema","activite","loisir"],
  "beaute bien etre": ["beaute","esthetique","massage","coiffure","spa","bien etre","salon de beaute"]
};
function directoryCategoryMatch(row, requested) {
  const c = norm(requested).replace(/[&-]/g," ").replace(/\s+/g," ").trim();
  if (!c || c === "tous") return true;
  const terms = categoryKeywords[c] || [c];
  const haystack = norm([row.category,row.specialty,row.description,row.business_name].filter(Boolean).join(" "));
  return terms.some(term => haystack.includes(norm(term)));
}
function directoryZoneMatch(row, requested) {
  const c = norm(requested);
  if (!c) return true;
  return [row.city,row.district,row.coverage_areas].some(value => {
    const zone = norm(value);
    return Boolean(zone && (zone.includes(c) || c.includes(zone)));
  });
}
async function readBody(req) { try { return await req.json(); } catch { return null; } }
async function sendMail(env, subject, html) {
  if (!env.RESEND_API_KEY || !env.RESEND_FROM) return { sent:false, reason:"email_not_configured" };
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method:"POST",
      headers:{"Authorization":`Bearer ${env.RESEND_API_KEY}`,"Content-Type":"application/json"},
      body:JSON.stringify({from:env.RESEND_FROM,to:[env.NOTIFY_EMAIL || "xwelio.services@gmail.com"],subject,html})
    });
    if (!r.ok) { console.error("Resend error", await r.text()); return {sent:false,reason:"email_provider_error"}; }
    return {sent:true};
  } catch (error) {
    console.error("Resend network error", error);
    return {sent:false,reason:"email_network_error"};
  }
}
const esc = s => clean(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

export default {
 async fetch(request, env) {
  const url = new URL(request.url), path=url.pathname, origin=request.headers.get("Origin") || "";
  if (request.method === "OPTIONS") return new Response(null,{status:204,headers:{...cors(origin),"Access-Control-Max-Age":"86400"}});
  if (path === "/" && request.method === "GET") return json({service:"XWELIO SERVICES API",status:"online",database:env.DB?"connected":"disconnected"},200,origin);
  if (!env.DB) return json({error:"Base D1 non connectée"},503,origin);
  try {
    const partnerResponse = await handlePartnerRoute(request, env, url, origin);
    if (partnerResponse) return partnerResponse;

    // Réseau public : professionnels validés + annuaire public référencé.
    // Les fiches d'annuaire restent distinctes des partenaires XWELIO et ne sont
    // jamais présentées comme disponibles sans confirmation.
    if (path === "/api/providers" && request.method === "GET") {
      const category = clean(url.searchParams.get("category"),100) || "";
      const city = clean(url.searchParams.get("city"),100) || "";
      const detail = norm(url.searchParams.get("detail"));
      if (norm(category) === norm("Appartements meublés")) {
        let accommodationSql = `SELECT id,title AS business_name,city,district,description,photo_url,
          price_amount,price_period AS price_currency,contact_phone AS phone,
          'accommodation' AS record_type,'Partenaire logement' AS verification_status
          FROM accommodations WHERE is_published=1 AND is_available=1`;
        const accommodationArgs=[];
        if(city){accommodationSql+=" AND (lower(city)=lower(?) OR lower(coalesce(district,'')) LIKE '%' || lower(?) || '%')";accommodationArgs.push(city,city);}
        if(detail){accommodationSql+=" AND lower(title || ' ' || coalesce(description,'')) LIKE '%' || ? || '%'";accommodationArgs.push(detail);}
        const accommodationResult=await env.DB.prepare(accommodationSql+" ORDER BY created_at DESC LIMIT 100").bind(...accommodationArgs).all();
        let directorySql=`SELECT id,business_name,city,district,description,photo_url,phone,
          'directory' AS record_type,availability_status AS availability,
          verification_status,is_xwelio_partner
          FROM directory_listings
          WHERE is_published=1 AND lower(category)=lower('Appartements meublés')`;
        const directoryArgs=[];
        if(city){directorySql+=" AND (lower(city)=lower(?) OR lower(coalesce(district,'')) LIKE '%' || lower(?) || '%')";directoryArgs.push(city,city);}
        if(detail){directorySql+=" AND lower(business_name || ' ' || coalesce(description,'')) LIKE '%' || ? || '%'";directoryArgs.push(detail);}
        const directoryResult=await env.DB.prepare(directorySql+" ORDER BY business_name LIMIT 1500").bind(...directoryArgs).all();
        const providers=[...(accommodationResult.results||[]),...(directoryResult.results||[])];
        return json({providers,count:providers.length,category,city:city||null},200,origin);
      }

      const [approvedResult, directoryResult] = await Promise.all([
        env.DB.prepare(`SELECT id,full_name,business_name,phone,whatsapp,email,category,specialty,description,city,district,
          photo_url,price_info,availability,provider_type,is_available_for_delivery,
          'partner' AS record_type, NULL AS source_url, NULL AS website, NULL AS coverage_areas,
          'verified' AS verification_status, 1 AS is_xwelio_partner
          FROM providers WHERE status='approved' ORDER BY created_at DESC LIMIT 500`).all(),
        env.DB.prepare(`SELECT id,NULL AS full_name,business_name,phone,whatsapp,email,category,specialty,description,city,district,
          photo_url,NULL AS price_info,availability_status AS availability,'directory' AS provider_type,
          0 AS is_available_for_delivery,'directory' AS record_type,source_url,website,coverage_areas,
          verification_status,is_xwelio_partner
          FROM directory_listings WHERE is_published=1 ORDER BY business_name LIMIT 1500`).all()
      ]);

      const combined = [...(approvedResult.results||[]), ...(directoryResult.results||[])];
      const seen = new Set();
      const providers = combined.filter(p => {
        const phone = norm(p.phone || p.whatsapp);
        const name = norm(p.business_name || p.full_name);
        const cityKey = norm(p.city);
        const key = phone ? `phone:${phone}` : `name:${name}|${cityKey}`;
        if (!name || seen.has(key)) return false;
        seen.add(key);
        return true;
      }).filter(p => {
        if (category && !directoryCategoryMatch(p, category)) return false;
        if (city && !directoryZoneMatch(p, city)) return false;
        if (detail) {
          const text = norm([p.specialty,p.description,p.category,p.business_name].filter(Boolean).join(" "));
          if (!text.includes(detail) && !detail.split(" ").every(word => text.includes(word))) return false;
        }
        return true;
      }).map(p => ({
        ...p,
        availability: p.record_type === "directory" ? (p.availability || "Disponibilité à confirmer") : (p.availability || "À confirmer"),
        profile_status: p.record_type === "directory" ? "Référencé — disponibilité à confirmer" : "Partenaire XWELIO vérifié"
      }));
      return json({providers,count:providers.length,category:category||null,city:city||null},200,origin);
    }

    // Alias direct pour les pages logements.
    if (path === "/api/accommodations" && request.method === "GET") {
      const city=clean(url.searchParams.get("city"),100), district=clean(url.searchParams.get("district"),100);
      let sql=`SELECT id,title,city,district,description,photo_url,price_amount,price_period,contact_phone,created_at
        FROM accommodations WHERE is_published=1 AND is_available=1`;
      const args=[]; if(city){sql+=" AND lower(city)=lower(?)";args.push(city);} if(district){sql+=" AND lower(coalesce(district,'')) LIKE '%' || lower(?) || '%'";args.push(district);}
      const r=await env.DB.prepare(sql+" ORDER BY created_at DESC LIMIT 100").bind(...args).all();
      return json({accommodations:r.results||[]},200,origin);
    }

    // Candidatures : accepte les deux routes et les deux formats de formulaire.
    if ((path === "/api/partners/apply" || path === "/api/applications") && request.method === "POST") {
      const b=await readBody(request); if(!b) return json({error:"Données invalides"},400,origin);
      const fullName=clean(b.full_name || b.name,160), business=clean(b.business_name,160), phone=clean(b.phone,50), email=clean(b.email,180),
        category=clean(b.category,100), specialty=clean(b.specialty || b.trade,160), city=clean(b.city,100), district=clean(b.district || b.zone,200), description=clean(b.description || b.experience,2000);
      if(!fullName||!phone||!category||!specialty||!city) return json({error:"Nom, téléphone, catégorie, spécialité et commune sont obligatoires."},400,origin);
      const applicationId=uid();
      await env.DB.prepare(`INSERT INTO provider_applications
        (id,full_name,business_name,phone,email,category,specialty,city,district,description,status)
        VALUES(?,?,?,?,?,?,?,?,?,?,'pending')`).bind(applicationId,fullName,business||null,phone,email||null,category,specialty,city,district||null,description||null).run();
      const mail=await sendMail(env,`Nouvelle candidature partenaire — ${business||fullName}`,
        `<h2>Nouvelle candidature XWELIO SERVICES</h2><p><b>Nom :</b> ${esc(fullName)}</p><p><b>Entreprise :</b> ${esc(business||"Non renseignée")}</p><p><b>Téléphone :</b> ${esc(phone)}</p><p><b>E-mail :</b> ${esc(email||"Non renseigné")}</p><p><b>Catégorie :</b> ${esc(category)}</p><p><b>Spécialité :</b> ${esc(specialty)}</p><p><b>Commune :</b> ${esc(city)}</p><p><b>Quartiers :</b> ${esc(district||"Non renseignés")}</p><p><b>Présentation :</b><br>${esc(description)}</p><p><b>Référence :</b> ${esc(applicationId)}</p>`);
      return json({success:true,id:applicationId,application_id:applicationId,email_sent:mail.sent,message:mail.sent?"Candidature enregistrée et notification envoyée.":"Candidature enregistrée. Notification e-mail non configurée."},201,origin);
    }

    // Réservation V48 : la demande est conservée même si aucun prestataire n'est encore inscrit.
    if ((path === "/api/bookings" || path === "/api/requests") && request.method === "POST") {
      const b=await readBody(request); if(!b) return json({error:"Données invalides"},400,origin);
      // Compatibilité avec les deux formats envoyés par les anciennes et nouvelles pages.
      const customer=clean(b.name || b.customer_name,160), phone=clean(b.phone,50), category=clean(b.service || b.category,100), detail=clean(b.serviceDetail || b.specialty,160), city=clean(b.city,100), area=clean(b.area || b.district,200), details=clean(b.details || b.description,2500), when=clean(b.when,100);
      if(!customer||!phone||!category||!city||!area||!details) return json({error:"Veuillez remplir tous les champs obligatoires."},400,origin);
      const requestId=uid(), ref="XW-"+crypto.randomUUID().slice(0,8).toUpperCase();
      let providerId=clean(b.provider,100)||null, assignedName="", assignedListing="", requestedDirectoryName="";
      const extra=[when?`Moment souhaité : ${when}`:"",b.eventDate?`Date : ${clean(b.eventDate,40)}`:"",b.eventTime?`Heure : ${clean(b.eventTime,20)}`:"",b.guestCount?`Nombre de personnes : ${clean(b.guestCount,8)}`:"",b.bookingMode?`Mode : ${clean(b.bookingMode,40)}`:""].filter(Boolean).join("\n");
      let fullDescription=[details,extra].filter(Boolean).join("\n\n").slice(0,2500);
      if(providerId && norm(category)!==norm("Appartements meublés")){
        const p=await env.DB.prepare("SELECT id,business_name,full_name,category,city,provider_type,is_available_for_delivery FROM providers WHERE id=? AND status='approved'").bind(providerId).first();
        if(p){
          if(!directoryCategoryMatch(p,category) || !directoryZoneMatch(p,city)) return json({error:"Le prestataire sélectionné ne correspond pas au service ou à la commune demandée."},409,origin);
          if(delivery(category) && p.provider_type==="courier" && !p.is_available_for_delivery) return json({error:"Ce livreur est actuellement indisponible. Choisissez un autre prestataire."},409,origin);
          assignedName=p.business_name||p.full_name||"";
        } else {
          const listing=await env.DB.prepare("SELECT id,business_name,category,specialty,city,district,coverage_areas,availability_status FROM directory_listings WHERE id=? AND is_published=1").bind(providerId).first();
          if(!listing) return json({error:"Cette fiche professionnelle n'est plus publiée. Actualisez la liste."},409,origin);
          if(!directoryCategoryMatch(listing,category) || !directoryZoneMatch(listing,city)) return json({error:"Cette fiche ne correspond pas au service ou à la zone demandée."},409,origin);
          assignedName=listing.business_name;
          requestedDirectoryName=listing.business_name;
          providerId=null; // une fiche publique n'est pas un partenaire affecté
        }
      } else if(providerId && norm(category)===norm("Appartements meublés")) {
        const accommodation=await env.DB.prepare("SELECT id,title,city FROM accommodations WHERE id=? AND is_published=1 AND is_available=1").bind(providerId).first();
        if(accommodation){
          assignedListing=accommodation.title||"Logement sélectionné";
        } else {
          const directoryListing=await env.DB.prepare("SELECT id,business_name,city FROM directory_listings WHERE id=? AND is_published=1 AND lower(category)=lower('Appartements meublés')").bind(providerId).first();
          if(!directoryListing) return json({error:"Ce logement n'est plus référencé. Actualisez la liste."},409,origin);
          requestedDirectoryName=directoryListing.business_name;
          providerId=null;
        }
      } else if(!providerId && norm(category)!==norm("Appartements meublés")){
        const match=delivery(category)
          ? await env.DB.prepare(`SELECT id,business_name,full_name FROM providers WHERE status='approved' AND provider_type='courier' AND is_available_for_delivery=1 AND lower(category)=lower(?) AND lower(city)=lower(?) ORDER BY created_at LIMIT 1`).bind(category,city).first()
          : await env.DB.prepare(`SELECT id,business_name,full_name FROM providers WHERE status='approved' AND coalesce(provider_type,'professional')<>'courier' AND lower(category)=lower(?) AND lower(city)=lower(?) ORDER BY created_at LIMIT 1`).bind(category,city).first();
        if(match){providerId=match.id;assignedName=match.business_name||match.full_name||"";}
      } else if(!providerId && norm(category)===norm("Appartements meublés")){
        const listing=await env.DB.prepare("SELECT id,title FROM accommodations WHERE is_published=1 AND is_available=1 AND lower(city)=lower(?) ORDER BY created_at LIMIT 1").bind(city).first();
        if(listing)assignedListing=listing.title||"Logement disponible";
      }
      if(requestedDirectoryName){
        fullDescription=(fullDescription+"\n\nProfessionnel référencé demandé : "+requestedDirectoryName+". Disponibilité à confirmer par XWELIO.").slice(0,2500);
      }
      const clientToken=(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
      const clientSession=clientToken?await env.DB.prepare("SELECT c.id FROM client_sessions s JOIN client_accounts c ON c.id=s.client_id WHERE s.token_hash=? AND s.expires_at>CURRENT_TIMESTAMP LIMIT 1").bind(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(clientToken)).then(x=>[...new Uint8Array(x)].map(v=>v.toString(16).padStart(2,"0")).join(""))).first():null;
      const amountRaw=b.amount_xof ?? b.amount_fcfa ?? b.amount ?? b.budget_fcfa;
      const amountText=String(amountRaw ?? "").trim();
      const amountXof=amountText ? Number(amountText.replace(/[^0-9]/g,"")) : null;
      if(amountText && (!Number.isSafeInteger(amountXof)||amountXof<1||amountXof>1000000000)) return json({error:"Le montant proposé doit être un nombre valide en FCFA."},400,origin);
      const commissionXof=amountXof===null ? null : Math.round(amountXof*0.15);
      await env.DB.prepare(`INSERT INTO service_requests
        (id,reference,customer_id,customer_email,customer_name,phone,category,specialty,description,city,district,provider_id,status,partner_status,payment_status,amount_xof,commission_xof,updated_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?, 'pending','pending','unpaid',?,?,CURRENT_TIMESTAMP)`).bind(requestId,ref,clientSession?.id||null,clean(b.email,180)||null,customer,phone,category,detail||null,fullDescription,city,area,providerId,amountXof,commissionXof).run();
      const mail=await sendMail(env,`Nouvelle demande client ${ref}`,
        `<h2>Nouvelle demande XWELIO</h2><p><b>Référence :</b> ${esc(ref)}</p><p><b>Client :</b> ${esc(customer)}</p><p><b>Téléphone :</b> ${esc(phone)}</p><p><b>Service :</b> ${esc(category)}</p><p><b>Montant proposé :</b> ${amountXof===null?"À convenir":amountXof.toLocaleString("fr-FR")+" FCFA"}</p><p><b>Commission XWELIO (15 %) :</b> ${commissionXof===null?"À calculer après confirmation du montant":commissionXof.toLocaleString("fr-FR")+" FCFA, due après prestation terminée"}</p><p><b>Prestation :</b> ${esc(detail)}</p><p><b>Commune :</b> ${esc(city)}</p><p><b>Quartier :</b> ${esc(area)}</p><p><b>Détails :</b><br>${esc(fullDescription)}</p><p><b>Prestataire :</b> ${esc(assignedName||assignedListing||"À attribuer")}</p><p><b>Statut :</b> ${esc(assignedName && !providerId ? "Fiche référencée — disponibilité à confirmer" : "Demande à traiter")}</p>`);
      return json({success:true,id:requestId,reference:ref,assignedProvider:assignedName||"Attribution en attente",assignedListing,assignmentStatus:providerId?"assigned":(assignedName?"confirmation_required":"pending"),email_sent:mail.sent,message:"Demande enregistrée. XWELIO confirmera la disponibilité du professionnel."},201,origin);
    }

    if (path === "/api/delivery/providers" && request.method === "GET") {
      const city=clean(url.searchParams.get("city"),100); if(!city)return json({error:"La commune est obligatoire"},400,origin);
      const r=await env.DB.prepare(`SELECT id,full_name,business_name,phone,whatsapp,city,district,availability FROM providers
        WHERE status='approved' AND provider_type='courier' AND is_available_for_delivery=1 AND lower(city)=lower(?) LIMIT 50`).bind(city).all();
      return json({couriers:r.results||[]},200,origin);
    }

    if (path.startsWith("/api/admin/")) {
      if(!env.ADMIN_TOKEN || request.headers.get("Authorization")!==`Bearer ${env.ADMIN_TOKEN}`) return json({error:"Accès refusé"},401,origin);
      const assignMatch=path.startsWith("/api/admin/requests/") && path.endsWith("/assign") ? path.slice("/api/admin/requests/".length,-"/assign".length) : "";
      if(assignMatch && request.method==="POST"){
        const b=await readBody(request), providerId=clean(b?.provider_id,100);
        if(!providerId) return json({error:"Choisissez un prestataire."},400,origin);
        const provider=await env.DB.prepare("SELECT id,business_name,full_name,email,status FROM providers WHERE id=? AND status='approved'").bind(providerId).first();
        if(!provider) return json({error:"Prestataire introuvable ou non approuvé."},404,origin);
        const reqRow=await env.DB.prepare("SELECT id FROM service_requests WHERE id=?").bind(assignMatch).first();
        if(!reqRow) return json({error:"Demande introuvable."},404,origin);
        await env.DB.prepare("UPDATE service_requests SET provider_id=?,status='assigned' WHERE id=?").bind(providerId,assignMatch).run();
        return json({success:true,status:"assigned",provider_id:providerId},200,origin);
      }
      if(path==="/api/admin/providers" && request.method==="GET"){
        const r=await env.DB.prepare("SELECT id,full_name,business_name,phone,category,specialty,city,district,provider_type,is_available_for_delivery,status FROM providers WHERE status IN ('approved','suspended') ORDER BY created_at DESC LIMIT 500").all(); return json({providers:r.results||[]},200,origin);
      }
      if(path==="/api/admin/applications" && request.method==="GET"){
        const r=await env.DB.prepare("SELECT * FROM provider_applications ORDER BY created_at DESC LIMIT 300").all(); return json({applications:r.results||[]},200,origin);
      }
      if(path==="/api/admin/requests" && request.method==="GET"){
        const r=await env.DB.prepare("SELECT * FROM service_requests ORDER BY created_at DESC LIMIT 300").all(); return json({requests:r.results||[]},200,origin);
      }
      if(path==="/api/admin/commissions" && request.method==="GET"){
        const r=await env.DB.prepare(`SELECT c.*,
          c.service_request_id AS request_id,
          c.gross_amount_fcfa AS amount_xof,
          c.commission_amount_fcfa AS commission_xof,
          c.provider_net_amount_fcfa AS provider_amount_xof,
          c.commission_status AS status,
          p.business_name,p.full_name,p.phone,s.reference,s.customer_name
          FROM provider_commissions c
          LEFT JOIN providers p ON p.id=c.provider_id
          LEFT JOIN service_requests s ON s.id=c.service_request_id
          ORDER BY c.created_at DESC LIMIT 500`).all();
        return json({commissions:r.results||[]},200,origin);
      }
      const paidMatch=path.match(/^\/api\/admin\/commissions\/([^/]+)\/paid$/);
      if(paidMatch && request.method==="PATCH"){
        const r=await env.DB.prepare("UPDATE provider_commissions SET commission_status='paid',payment_status='paid',paid_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=? AND commission_status='due'").bind(paidMatch[1]).run();
        if(!r.meta?.changes)return json({error:"Commission introuvable ou déjà réglée."},404,origin);
        return json({success:true,status:"paid"},200,origin);
      }
      const courierMatch=path.match(/^\/api\/admin\/providers\/([^/]+)\/delivery-availability$/);
      if(courierMatch && request.method==="PATCH"){
        const b=await readBody(request); if(typeof b?.is_available_for_delivery!=="boolean") return json({error:"is_available_for_delivery doit être un booléen."},400,origin);
        const r=await env.DB.prepare("UPDATE providers SET provider_type='courier',is_available_for_delivery=? WHERE id=?").bind(b.is_available_for_delivery?1:0,courierMatch[1]).run();
        return json({success:true,changes:r.meta?.changes||0},200,origin);
      }
      const match=path.match(/^\/api\/admin\/applications\/([^/]+)\/(approve|reject)$/);
      if(match && request.method==="POST"){
        const applicationId=match[1], action=match[2];
        const application=await env.DB.prepare("SELECT * FROM provider_applications WHERE id=?").bind(applicationId).first();
        if(!application) return json({error:"Candidature introuvable."},404,origin);
        if(action==="reject"){
          await env.DB.prepare("UPDATE provider_applications SET status='rejected' WHERE id=?").bind(applicationId).run();
          return json({success:true,status:"rejected"},200,origin);
        }
        if(application.status==="approved") return json({success:true,status:"approved",message:"Cette candidature est déjà validée."},200,origin);
        const providerId=uid(), courier=delivery(application.category)||delivery(application.specialty);
        await env.DB.prepare(`INSERT INTO providers
          (id,full_name,business_name,phone,email,category,specialty,description,city,district,status,provider_type,is_available_for_delivery)
          VALUES(?,?,?,?,?,?,?,?,?,?,'approved',?,0)`)
          .bind(providerId,application.full_name,application.business_name,application.phone,application.email,application.category,application.specialty,application.description,application.city,application.district,courier?"courier":"professional").run();
        await env.DB.prepare("UPDATE provider_applications SET status='approved' WHERE id=?").bind(applicationId).run();
        return json({success:true,status:"approved",provider_id:providerId,provider_type:courier?"courier":"professional"},200,origin);
      }
    }
    return json({error:"Route introuvable",path,method:request.method},404,origin);
  } catch(e) {
    console.error("XWELIO API",e);
    return json({error:"Erreur interne du serveur",detail:e?.message||String(e)},500,origin);
  }
 }
};