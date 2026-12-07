(() => {
  const dashboard = document.getElementById("dashboard");
  if (!dashboard || typeof api !== "function") return;

  const panel = document.createElement("section");
  panel.className = "admin-box";
  panel.setAttribute("aria-labelledby", "adminEmailTestTitle");

  const title = document.createElement("h2");
  title.id = "adminEmailTestTitle";
  title.textContent = "Vérifier l’envoi des e-mails";
  const description = document.createElement("p");
  description.textContent = "Envoie un seul message de test à l’adresse de notification configurée dans le Worker. Cette action ne crée aucune demande et ne modifie pas D1.";
  const button = document.createElement("button");
  button.className = "btn btn-gold";
  button.type = "button";
  button.textContent = "Envoyer un e-mail de test";
  const status = document.createElement("p");
  status.className = "admin-msg";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  panel.append(title, description, button, status);
  dashboard.insertBefore(panel, dashboard.firstChild);

  button.addEventListener("click", async () => {
    if (!window.confirm("Envoyer maintenant un seul e-mail de test à la boîte de notification XWELIO ?")) return;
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
