import { Api, describeError } from "../api.js";
import { escapeHtml, formatDate } from "../format.js";
import { toast } from "../components/toast.js";
import { applyFieldErrors, showFormBanner } from "../components/form_errors.js";
import { render as renderMembers } from "./matter_members.js";
import { render as renderDocuments } from "./matter_documents.js";
import { renderAuditSection } from "../components/audit_table.js";

const TABS = [
  { key: "documents", label: "Documents" },
  { key: "members", label: "Members" },
  { key: "audit", label: "Audit log" },
];

export function render(container, params) {
  const matterId = params.id;
  let activeTab = "documents";

  load();

  async function load() {
    container.innerHTML = `<p class="muted">Loading…</p>`;
    try {
      const { data } = await Api.getMatter(matterId);
      renderMatter(data);
    } catch (err) {
      if (err.handled) return;
      container.innerHTML = `<div class="card">${escapeHtml(describeError(err))}</div>`;
    }
  }

  function renderMatter(matter) {
    const a = matter.attributes;

    container.innerHTML = `
      <a href="#/matters" class="small">&larr; Back to matters</a>
      <div class="flex-between mt mb">
        <div>
          <h1>${escapeHtml(a.name)}</h1>
          <p class="muted">Reference ${escapeHtml(a.reference_number)} &middot; opened ${formatDate(a.opened_at)}</p>
        </div>
        <div class="flex">
          <span class="badge badge-${a.status}">${a.status}</span>
          ${a.status === "open" ? `<button type="button" class="btn btn-sm" data-role="close">Close matter</button>` : ""}
          ${a.status !== "archived" ? `<button type="button" class="btn btn-sm" data-role="archive">Archive matter</button>` : ""}
        </div>
      </div>

      <div class="card mb">
        <h2>Details</h2>
        <form data-role="edit-form">
          <div class="form-group"><label>Name</label><input type="text" name="name" value="${escapeHtml(a.name)}" required /></div>
          <div class="form-group"><label>Description</label><textarea name="description">${escapeHtml(a.description ?? "")}</textarea></div>
          <p class="small muted">Client and reference number can't be changed after creation.</p>
          <button type="submit" class="btn btn-primary btn-sm">Save</button>
        </form>
      </div>

      <div class="tabs">
        ${TABS.map((t) => `<div class="tab ${t.key === activeTab ? "tab-active" : ""}" data-tab="${t.key}">${t.label}</div>`).join("")}
      </div>
      <div data-role="tab-host"></div>
    `;

    container.querySelector('[data-role="close"]')?.addEventListener("click", async () => {
      try {
        await Api.closeMatter(matterId);
        toast.success("Matter closed");
        load();
      } catch (err) {
        if (!err.handled) toast.error(describeError(err));
      }
    });

    container.querySelector('[data-role="archive"]')?.addEventListener("click", async () => {
      try {
        await Api.archiveMatter(matterId);
        toast.success("Matter archived");
        load();
      } catch (err) {
        if (!err.handled) toast.error(describeError(err));
      }
    });

    const editForm = container.querySelector('[data-role="edit-form"]');
    editForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const payload = Object.fromEntries(new FormData(editForm).entries());
      try {
        await Api.updateMatter(matterId, payload);
        toast.success("Matter updated");
      } catch (err) {
        if (err.handled) return;
        if (err.code === "validation_error" && err.details) {
          applyFieldErrors(editForm, err.details);
        } else {
          showFormBanner(editForm, describeError(err));
        }
      }
    });

    container.querySelectorAll("[data-tab]").forEach((tabEl) => {
      tabEl.addEventListener("click", () => {
        activeTab = tabEl.dataset.tab;
        container.querySelectorAll("[data-tab]").forEach((t) => t.classList.toggle("tab-active", t.dataset.tab === activeTab));
        renderTab();
      });
    });

    renderTab();
  }

  function renderTab() {
    const host = container.querySelector('[data-role="tab-host"]');
    if (!host) return;

    if (activeTab === "documents") renderDocuments(host, matterId);
    else if (activeTab === "members") renderMembers(host, matterId);
    else if (activeTab === "audit") renderAuditSection(host, (params) => Api.matterAuditEvents(matterId, params));
  }
}
