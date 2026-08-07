import { Api, describeError } from "../api.js";
import { isAssistant } from "../state.js";
import { escapeHtml, formatDate } from "../format.js";
import { toast } from "../components/toast.js";
import { renderPagination } from "../components/pagination.js";
import { applyFieldErrors, showFormBanner } from "../components/form_errors.js";

export function render(container) {
  let filters = { q: "", active: "" };
  let page = 1;
  let editingId = null;

  container.innerHTML = `
    <div class="flex-between mb">
      <h1>Clients</h1>
      ${isAssistant() ? "" : `<button type="button" class="btn btn-primary" data-role="new">New client</button>`}
    </div>

    <form class="card mb" data-role="filters">
      <div class="grid-2">
        <div class="form-group"><label>Search by name</label><input type="text" name="q" /></div>
        <div class="form-group">
          <label>Active</label>
          <select name="active">
            <option value="">Any</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        </div>
      </div>
      <button type="submit" class="btn btn-sm">Filter</button>
    </form>

    <div class="card hidden" data-role="form-card"></div>

    <div data-role="table"></div>
    <div data-role="pagination"></div>
  `;

  const filterForm = container.querySelector('[data-role="filters"]');
  const formCard = container.querySelector('[data-role="form-card"]');
  const tableHost = container.querySelector('[data-role="table"]');
  const pageHost = container.querySelector('[data-role="pagination"]');
  const newBtn = container.querySelector('[data-role="new"]');

  filterForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(filterForm);
    filters = Object.fromEntries(fd.entries());
    page = 1;
    load();
  });

  newBtn?.addEventListener("click", () => openForm(null));

  function openForm(client) {
    editingId = client?.id ?? null;
    const attrs = client?.attributes ?? { name: "", reference_number: "", active: true };
    formCard.classList.remove("hidden");
    formCard.innerHTML = `
      <h2>${editingId ? "Edit client" : "New client"}</h2>
      <form data-role="client-form">
        <div class="form-group"><label>Name</label><input type="text" name="name" value="${escapeHtml(attrs.name)}" required /></div>
        <div class="form-group"><label>Reference number</label><input type="text" name="reference_number" value="${escapeHtml(attrs.reference_number)}" required /></div>
        <div class="form-group">
          <label><input type="checkbox" name="active" ${attrs.active ? "checked" : ""} /> Active</label>
        </div>
        <div class="flex">
          <button type="submit" class="btn btn-primary">${editingId ? "Save" : "Create"}</button>
          <button type="button" class="btn" data-role="cancel">Cancel</button>
        </div>
      </form>
    `;
    formCard.querySelector('[data-role="cancel"]').addEventListener("click", () => formCard.classList.add("hidden"));
    formCard.querySelector("form").addEventListener("submit", onSubmit);
  }

  async function onSubmit(e) {
    e.preventDefault();
    const form = e.target;
    const fd = new FormData(form);
    const payload = {
      name: fd.get("name"),
      reference_number: fd.get("reference_number"),
      active: fd.get("active") === "on",
    };

    try {
      if (editingId) {
        await Api.updateClient(editingId, payload);
        toast.success("Client updated");
      } else {
        await Api.createClient(payload);
        toast.success("Client created");
      }
      formCard.classList.add("hidden");
      load();
    } catch (err) {
      if (err.handled) return;
      if (err.code === "validation_error" && err.details) {
        applyFieldErrors(form, err.details);
      } else {
        showFormBanner(form, describeError(err));
      }
    }
  }

  async function load() {
    tableHost.innerHTML = `<p class="muted">Loading…</p>`;
    try {
      const { data, meta } = await Api.listClients({ ...filters, page });
      renderTable(data);
      renderPagination(pageHost, meta, (nextPage) => {
        page = nextPage;
        load();
      });
    } catch (err) {
      if (err.handled) return;
      tableHost.innerHTML = "";
      toast.error(describeError(err));
    }
  }

  function renderTable(clients) {
    if (!clients.length) {
      tableHost.innerHTML = `<div class="table-empty">No clients found.</div>`;
      return;
    }

    tableHost.innerHTML = `
      <table class="table">
        <thead><tr><th>Name</th><th>Reference #</th><th>Status</th><th>Created</th><th></th></tr></thead>
        <tbody>
          ${clients
            .map(
              (c) => `
            <tr>
              <td>${escapeHtml(c.attributes.name)}</td>
              <td>${escapeHtml(c.attributes.reference_number)}</td>
              <td><span class="badge badge-${c.attributes.active ? "active" : "inactive"}">${c.attributes.active ? "active" : "inactive"}</span></td>
              <td class="muted">${formatDate(c.attributes.created_at)}</td>
              <td><button type="button" class="btn btn-sm" data-edit="${c.id}">Edit</button></td>
            </tr>`
            )
            .join("")}
        </tbody>
      </table>
    `;

    tableHost.querySelectorAll("[data-edit]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          // Fetch fresh (GET /clients/:id) rather than reusing the list
          // row, so the edit form always reflects the latest state.
          const { data } = await Api.getClient(btn.dataset.edit);
          openForm(data);
        } catch (err) {
          if (!err.handled) toast.error(describeError(err));
        }
      });
    });
  }

  load();
}
