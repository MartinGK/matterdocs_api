import * as router from "./router.js";
import { state, currentOrg, isOrgAdmin, clearSession, selectOrg } from "./state.js";
import { onUnauthorized } from "./api.js";

import * as loginView from "./views/login.js";
import * as clientsView from "./views/clients.js";
import * as mattersView from "./views/matters.js";
import * as matterDetailView from "./views/matter_detail.js";
import * as documentDetailView from "./views/document_detail.js";
import * as searchView from "./views/search.js";
import * as globalAuditView from "./views/global_audit.js";

import * as studyState from "./study/state.js";
import { startPanelController } from "./study/panel_controller.js";
import { renderStudyModeToggle } from "./components/study/study_mode_toggle.js";
import { mountStudyPanel } from "./components/study/study_panel.js";

router.register("/login", loginView, { requiresAuth: false, requiresOrg: false });
router.register("/clients", clientsView);
router.register("/matters", mattersView);
router.register("/matters/:id", matterDetailView);
router.register("/documents/:id", documentDetailView);
router.register("/search", searchView);
router.register("/audit", globalAuditView);
router.register("/", { render: () => router.navigate(state.token ? "#/clients" : "#/login") }, { requiresAuth: false, requiresOrg: false });

const appEl = document.getElementById("app");
const headerEl = document.getElementById("shell-header");
const navEl = document.getElementById("shell-nav");
const orgEl = document.getElementById("shell-org");
const studyToggleEl = document.getElementById("study-toggle-host");
const studyPanelEl = document.getElementById("study-panel-root");

const NAV_LINKS = [
  { hash: "#/clients", label: "Clients" },
  { hash: "#/matters", label: "Matters" },
  { hash: "#/search", label: "Search" },
  { hash: "#/audit", label: "Audit log", adminOnly: true },
];

function renderShell() {
  if (!state.token || !state.selectedOrgId) {
    headerEl.classList.add("hidden");
    return;
  }

  headerEl.classList.remove("hidden");
  navEl.innerHTML = NAV_LINKS.filter((link) => !link.adminOnly || isOrgAdmin())
    .map((link) => `<a href="${link.hash}">${link.label}</a>`)
    .join("");

  const org = currentOrg();
  orgEl.innerHTML = `
    ${state.organizations.length > 1
      ? `<select data-role="org-switch">${state.organizations
          .map((o) => `<option value="${o.id}" ${o.id === state.selectedOrgId ? "selected" : ""}>${o.name} (${o.role})</option>`)
          .join("")}</select>`
      : `<span>${org?.name ?? ""} <span class="badge badge-role">${org?.role ?? ""}</span></span>`}
    <span>${state.user?.email ?? ""}</span>
    <button type="button" class="btn btn-sm" data-role="logout">Log out</button>
  `;

  orgEl.querySelector('[data-role="org-switch"]')?.addEventListener("change", (e) => {
    selectOrg(e.target.value);
    window.location.hash = "#/clients";
    window.location.reload();
  });

  orgEl.querySelector('[data-role="logout"]').addEventListener("click", () => {
    clearSession();
    window.location.hash = "#/login";
    window.location.reload();
  });
}

function renderStudyToggle() {
  studyToggleEl.innerHTML = renderStudyModeToggle(studyState.isEnabled());
  studyToggleEl.querySelector('[data-role="study-toggle"]').addEventListener("click", () => studyState.toggle());
}

router.mount(appEl, {
  onGuard: (reason) => {
    if (reason === "auth") router.navigate("#/login");
    else if (reason === "org") router.navigate("#/login"); // login view handles the org-selection step itself
  },
});

onUnauthorized(() => {
  renderShell();
  router.navigate("#/login?reason=expired");
});

studyState.subscribe(renderStudyToggle);
startPanelController();
mountStudyPanel(studyPanelEl);

renderShell();
renderStudyToggle();
router.render();
