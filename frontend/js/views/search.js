import { Api, describeError } from "../api.js";
import { escapeHtml, formatDate } from "../format.js";
import { toast } from "../components/toast.js";
import { renderPagination } from "../components/pagination.js";

export function render(container) {
  let filters = {};
  let page = 1;

  container.innerHTML = `
    <h1 class="mb">Search documents</h1>
    <form class="card mb" data-role="filters">
      <div class="grid-2">
        <div class="form-group"><label>Text (name, description, matter, client)</label><input type="text" name="q" /></div>
        <div class="form-group"><label>Client ID</label><input type="text" name="client_id" /></div>
        <div class="form-group"><label>Matter ID</label><input type="text" name="matter_id" /></div>
        <div class="form-group"><label>Document type</label><input type="text" name="document_type" /></div>
        <div class="form-group"><label>Created by (user ID)</label><input type="text" name="created_by_id" /></div>
        <div class="form-group"><label>Content type</label><input type="text" name="content_type" placeholder="e.g. application/pdf" /></div>
        <div class="form-group"><label>Created from</label><input type="datetime-local" name="created_from" /></div>
        <div class="form-group"><label>Created to</label><input type="datetime-local" name="created_to" /></div>
        <div class="form-group">
          <label>Sort</label>
          <select name="sort">
            <option value="-created_at">Newest first</option>
            <option value="created_at">Oldest first</option>
            <option value="name">Name (A-Z)</option>
            <option value="-name">Name (Z-A)</option>
          </select>
        </div>
      </div>
      <button type="submit" class="btn btn-primary btn-sm">Search</button>
    </form>
    <div data-role="table"></div>
    <div data-role="pagination"></div>
  `;

  const filterForm = container.querySelector('[data-role="filters"]');
  const tableHost = container.querySelector('[data-role="table"]');
  const pageHost = container.querySelector('[data-role="pagination"]');

  filterForm.addEventListener("submit", (e) => {
    e.preventDefault();
    filters = Object.fromEntries(new FormData(filterForm).entries());
    page = 1;
    load();
  });

  async function load() {
    tableHost.innerHTML = `<p class="muted">Loading…</p>`;
    try {
      const { data, meta } = await Api.searchDocuments({ ...filters, page });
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

  function renderTable(documents) {
    if (!documents.length) {
      tableHost.innerHTML = `<div class="table-empty">No results. Try a broader search.</div>`;
      return;
    }

    tableHost.innerHTML = `
      <table class="table">
        <thead><tr><th>Name</th><th>Type</th><th>Matter</th><th>Uploaded</th></tr></thead>
        <tbody>
          ${documents
            .map(
              (d) => `
            <tr class="row-link" data-open="${d.id}" style="cursor:pointer">
              <td>${escapeHtml(d.attributes.name)}</td>
              <td>${escapeHtml(d.attributes.document_type)}</td>
              <td>#${escapeHtml(d.attributes.matter_id)}</td>
              <td class="muted">${formatDate(d.attributes.created_at)}</td>
            </tr>`
            )
            .join("")}
        </tbody>
      </table>
    `;

    tableHost.querySelectorAll("[data-open]").forEach((row) => {
      row.addEventListener("click", () => {
        window.location.hash = `#/documents/${row.dataset.open}`;
      });
    });
  }
}
