import { Api } from "../api.js";
import { isOrgAdmin } from "../state.js";
import { renderAuditSection } from "../components/audit_table.js";

export function render(container) {
  container.innerHTML = `<h1 class="mb">Organization audit log</h1>`;

  if (!isOrgAdmin()) {
    // Client-side hint only -- the server is the real gate. Someone
    // navigating here directly with a stale cached role would still get
    // a real 403 from the API, surfaced as a toast by renderAuditSection.
    container.innerHTML += `<div class="card">Only organization admins can view the org-wide audit log.</div>`;
  }

  const host = document.createElement("div");
  container.appendChild(host);
  renderAuditSection(host, (params) => Api.listAuditEvents(params));
}
