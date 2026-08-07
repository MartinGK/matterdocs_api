import { Api, describeError } from "../api.js";
import { escapeHtml, formatDate } from "../format.js";
import { toast } from "../components/toast.js";
import { applyFieldErrors, showFormBanner } from "../components/form_errors.js";
import { render as renderVersions } from "./document_versions.js";
import { renderAuditSection } from "../components/audit_table.js";

const TABS = [
  { key: "versions", label: "Versions" },
  { key: "audit", label: "Audit log" },
];

export function render(container, params) {
  const documentId = params.id;
  let activeTab = "versions";

  load();

  async function load() {
    container.innerHTML = `<p class="muted">Loading…</p>`;
    try {
      const { data } = await Api.getDocument(documentId);
      renderDocument(data);
    } catch (err) {
      if (err.handled) return;
      container.innerHTML = `<div class="card">${escapeHtml(describeError(err))}</div>`;
    }
  }

  function renderDocument(doc) {
    const a = doc.attributes;
    const checkedOut = Boolean(a.checked_out_by_id);

    container.innerHTML = `
      <a href="#/matters/${a.matter_id}" class="small">&larr; Back to matter</a>
      <div class="flex-between mt mb">
        <div>
          <h1>${escapeHtml(a.name)}</h1>
          <p class="muted">${escapeHtml(a.document_type)} &middot; current version v${a.current_version_number ?? "—"}</p>
        </div>
        <div class="flex">
          ${checkedOut
            ? `<span class="badge badge-checked-out">checked out</span><button type="button" class="btn btn-sm" data-role="check-in">Check in</button>`
            : `<button type="button" class="btn btn-sm" data-role="check-out">Check out</button>`}
          <button type="button" class="btn btn-sm btn-danger" data-role="delete">Delete</button>
        </div>
      </div>

      <div class="card mb">
        <h2>Details</h2>
        <form data-role="edit-form">
          <div class="form-group"><label>Name</label><input type="text" name="name" value="${escapeHtml(a.name)}" required /></div>
          <div class="form-group"><label>Document type</label><input type="text" name="document_type" value="${escapeHtml(a.document_type)}" required /></div>
          <div class="form-group"><label>Description</label><textarea name="description">${escapeHtml(a.description ?? "")}</textarea></div>
          <button type="submit" class="btn btn-primary btn-sm">Save</button>
        </form>
      </div>

      <div class="tabs">
        ${TABS.map((t) => `<div class="tab ${t.key === activeTab ? "tab-active" : ""}" data-tab="${t.key}">${t.label}</div>`).join("")}
      </div>
      <div data-role="tab-host"></div>
    `;

    container.querySelector('[data-role="check-out"]')?.addEventListener("click", async () => {
      try {
        await Api.checkOutDocument(documentId);
        toast.success("Checked out");
        load();
      } catch (err) {
        if (!err.handled) toast.error(describeError(err));
      }
    });

    container.querySelector('[data-role="check-in"]')?.addEventListener("click", async () => {
      try {
        await Api.checkInDocument(documentId);
        toast.success("Checked in");
        load();
      } catch (err) {
        if (!err.handled) toast.error(describeError(err));
      }
    });

    container.querySelector('[data-role="delete"]').addEventListener("click", async () => {
      try {
        await Api.deleteDocument(documentId);
        toast.success("Document soft-deleted");
        renderDeleted(a);
      } catch (err) {
        if (!err.handled) toast.error(describeError(err));
      }
    });

    const editForm = container.querySelector('[data-role="edit-form"]');
    editForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const payload = Object.fromEntries(new FormData(editForm).entries());
      try {
        await Api.updateDocument(documentId, payload);
        toast.success("Document updated");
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

    function renderTab() {
      const host = container.querySelector('[data-role="tab-host"]');
      if (!host) return;
      if (activeTab === "versions") renderVersions(host, documentId);
      else if (activeTab === "audit") renderAuditSection(host, (params) => Api.documentAuditEvents(documentId, params));
    }
  }

  // GET /documents/:id only finds non-deleted documents, so after a
  // successful delete we can't just re-fetch and re-render the normal
  // view -- render a small "deleted" state locally instead, whose Restore
  // button hits POST /documents/:id/restore directly (that endpoint
  // specifically targets soft-deleted documents).
  function renderDeleted(attrs) {
    container.innerHTML = `
      <a href="#/matters/${attrs.matter_id}" class="small">&larr; Back to matter</a>
      <div class="card mt">
        <h2>${escapeHtml(attrs.name)} was deleted</h2>
        <p class="muted">It no longer appears in the matter's document list, but nothing was physically removed.</p>
        <button type="button" class="btn btn-primary" data-role="restore">Restore document</button>
      </div>
    `;
    container.querySelector('[data-role="restore"]').addEventListener("click", async () => {
      try {
        await Api.restoreDocument(documentId);
        toast.success("Document restored");
        load();
      } catch (err) {
        if (!err.handled) toast.error(describeError(err));
      }
    });
  }
}
