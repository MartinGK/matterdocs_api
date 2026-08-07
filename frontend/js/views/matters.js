import { Api, describeError } from "../api.js";
import { isAssistant } from "../state.js";
import { escapeHtml, formatDate } from "../format.js";
import { toast } from "../components/toast.js";
import { renderPagination } from "../components/pagination.js";
import { applyFieldErrors, showFormBanner } from "../components/form_errors.js";

export function render(container) {
  let filters = { client_id: "", status: "", reference_number: "", member_id: "" };
  let page = 1;

  container.innerHTML = `
    <div class="flex-between mb">
      <h1>Matters</h1>
      ${isAssistant() ? "" : `<button type="button" class="btn btn-primary" data-role="new">New matter</button>`}
    </div>

    <form class="card mb" data-role="filters">
      <div class="grid-2">
        <div class="form-group"><label>Client ID</label><input type="text" name="client_id" /></div>
        <div class="form-group">
          <label>Status</label>
          <select name="status">
            <option value="">Any</option>
            <option value="open">Open</option>
            <option value="closed">Closed</option>
            <option value="archived">Archived</option>
          </select>
        </div>
        <div class="form-group"><label>Reference number</label><input type="text" name="reference_number" /></div>
        <div class="form-group"><label>Member (user) ID</label><input type="text" name="member_id" /></div>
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

  newBtn?.addEventListener("click", openForm);

  async function openForm() {
    formCard.classList.remove("hidden");
    formCard.innerHTML = `<p class="muted">Loading clients…</p>`;

    let clients = [];
    try {
      const { data } = await Api.listClients({ limit: 100 });
      clients = data;
    } catch (err) {
      if (!err.handled) toast.error(describeError(err));
    }

    formCard.innerHTML = `
      <h2>New matter</h2>
      <form data-role="matter-form">
        <div class="form-group">
          <label>Client</label>
          <select name="client_id" required>
            <option value="">Select a client…</option>
            ${clients.map((c) => `<option value="${c.id}">${escapeHtml(c.attributes.name)} (${escapeHtml(c.attributes.reference_number)})</option>`).join("")}
          </select>
        </div>
        <div class="form-group"><label>Name</label><input type="text" name="name" required /></div>
        <div class="form-group"><label>Reference number</label><input type="text" name="reference_number" required /></div>
        <div class="form-group"><label>Description</label><textarea name="description"></textarea></div>
        <div class="flex">
          <button type="submit" class="btn btn-primary">Create</button>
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
    const payload = Object.fromEntries(new FormData(form).entries());

    try {
      await Api.createMatter(payload);
      toast.success("Matter created (you're now its owner)");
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
      const { data, meta } = await Api.listMatters({ ...filters, page });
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

  function renderTable(matters) {
    if (!matters.length) {
      tableHost.innerHTML = `<div class="table-empty">No matters found (or none you're staffed on).</div>`;
      return;
    }

    tableHost.innerHTML = `
      <table class="table">
        <thead><tr><th>Name</th><th>Reference #</th><th>Status</th><th>Opened</th></tr></thead>
        <tbody>
          ${matters
            .map(
              (m) => `
            <tr class="row-link" data-open="${m.id}">
              <td>${escapeHtml(m.attributes.name)}</td>
              <td>${escapeHtml(m.attributes.reference_number)}</td>
              <td><span class="badge badge-${m.attributes.status}">${m.attributes.status}</span></td>
              <td class="muted">${formatDate(m.attributes.opened_at)}</td>
            </tr>`
            )
            .join("")}
        </tbody>
      </table>
    `;

    tableHost.querySelectorAll("[data-open]").forEach((row) => {
      row.style.cursor = "pointer";
      row.addEventListener("click", () => {
        window.location.hash = `#/matters/${row.dataset.open}`;
      });
    });
  }

  load();
}
