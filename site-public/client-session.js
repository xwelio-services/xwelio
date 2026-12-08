// Session client persistante et préremplissage sécurisé du formulaire de demande.
(()=>{
 const API="https://xwelio-api.xwelio-services.workers.dev";
 const token=()=>localStorage.getItem("xwelio_customer_token")||sessionStorage.getItem("xwelio_customer_token")||"";
 async function hydrate(){
  const t=token();if(!t)return;
  try{
   const r=await fetch(API+"/api/clients/me",{headers:{Authorization:"Bearer "+t}});
   if(!r.ok)throw new Error("session expired");
   const d=await r.json(),c=d.client||{};
   const form=document.getElementById("bookingForm");if(!form)return;
   const fields={name:c.full_name||c.name,phone:c.phone,email:c.email,city:c.city||c.commune||c.address_city,area:c.area||c.neighborhood||c.district||c.quartier};
   for(const [name,value] of Object.entries(fields)){
    const el=form.elements.namedItem(name);if(!el||!value)continue;
    el.value=value;el.readOnly=true;el.setAttribute("aria-readonly","true");el.title="Coordonnée issue de votre espace client";
   }
   localStorage.setItem("xwelio_customer_profile",JSON.stringify({full_name:c.full_name||c.name,email:c.email,phone:c.phone,city:c.city||c.commune||c.address_city,area:c.area||c.neighborhood||c.district||c.quartier}));
   const emailLabel=form.querySelector('input[name="email"]')?.closest("label");if(emailLabel){const note=document.createElement("small");note.className="form-footnote";note.textContent="Coordonnées récupérées automatiquement depuis votre espace client.";emailLabel.append(note);}
  }catch(e){console.warn("XWELIO SERVICES session client:",e.message);}
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",hydrate,{once:true});else hydrate();
})();
