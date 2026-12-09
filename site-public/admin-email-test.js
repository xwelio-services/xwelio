(() => {
  const dashboard = document.getElementById("dashboard");
  if (!dashboard || typeof api !== "function") return;

  const magicParams = new URLSearchParams(location.hash.slice(1));
  let magicToken = magicParams.get("admin-login") || "";
  if (magicToken) {
    history.replaceState(null, "", location.pathname + location.search);
    const login = document.getElementById("login");
    const gate = document.createElement("section");
    gate.className = "admin-box";
    gate.id = "adminMagicLogin";
    gate.setAttribute("aria-labelledby", "adminMagicLoginTitle");
    const title = document.createElement("h2");
    title.id = "adminMagicLoginTitle";
    title.textContent = "Connexion depuis votre courriel";
    const description = document.createElement("p");
    description.textContent = "Confirmez pour ouvrir l’espace administrateur. Ce lien est à usage unique et expire après 15 minutes.";
    const confirm = document.createElement("button");
    confirm.className = "btn btn-gold";
    confirm.id = "adminMagicConfirm";
    confirm.type = "button";
    confirm.textContent = "Confirmer et ouvrir l’administration";
    const status = document.createElement("p");
    status.className = "admin-msg";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    gate.append(title, description, confirm, status);
    login?.prepend(gate);

    confirm.addEventListener("click", async () => {
      confirm.disabled = true;
      status.textContent = "Vérification du lien sécurisé…";
      const oneTimeToken = magicToken;
      magicToken = "";
      try {
        const response = await fetch("https://xwelio-api.xwelio-services.workers.dev/api/admin/magic-login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: oneTimeToken })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw Error(result.error || "Ce lien ne peut plus être utilisé.");
        await window.xwelioAdminSetToken(result.token);
        status.textContent = "Vous êtes connecté à l’espace administrateur.";
        gate.remove();
      } catch (error) {
        status.textContent = error.message || "Connexion impossible. Utilisez la connexion habituelle.";
        status.classList.add("error");
        confirm.disabled = false;
      }
    });
  }

  const logout = document.getElementById("logout");
  if (logout && typeof window.xwelioAdminLogout === "function") {
    logout.onclick = window.xwelioAdminLogout;
  }

  const panel = document.createElement("section");
  panel.className = "admin-box";
  panel.setAttribute("aria-labelledby", "adminEmailTestTitle");

  const title = document.createElement("h2");
  title.id = "adminEmailTestTitle";
  title.textContent = "Vérifier l’envoi des e-mails";
  const description = document.createElement("p");
  description.textContent = "Envoie un seul test à la boîte de notification configurée dans le Worker. Cela vérifie l’acceptation par Resend, pas le classement des e-mails clients. Aucune demande ni donnée D1 n’est créée ou modifiée.";
  const button = document.createElement("button");
  button.className = "btn btn-gold";
  button.type = "button";
  button.textContent = "Envoyer un e-mail de test";
  const status = document.createElement("p");
  status.className = "admin-msg";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  panel.append(title, description, button, status);
  const settings = document.getElementById("settingsPanel");
  if (settings) settings.append(panel); else dashboard.insertBefore(panel, dashboard.firstChild);

  button.addEventListener("click", async () => {
    if (!window.confirm("Envoyer maintenant un seul e-mail de test à la boîte de notification XWELIO SERVICES ?")) return;
    button.disabled = true;
    status.textContent = "Envoi en cours…";
    try {
      const result = await api("/api/admin/test-email", {
        method: "POST",
        body: JSON.stringify({ confirm: true })
      });
      status.textContent = result.message || "Le service d’envoi a accepté le test. Vérifiez la boîte de réception.";
      button.textContent = "Test accepté";
    } catch (error) {
      status.textContent = error.message || "L’envoi du test a échoué.";
      status.classList.add("error");
      button.disabled = false;
    }
  });
})();
