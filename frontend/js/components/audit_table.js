import { escapeHtml, formatDate } from "../format.js";
import { renderPagination } from "./pagination.js";
import { toast } from "./toast.js";
import { describeError } from "../api.js";

// Shared audit-event list + filter form, reused by the matter audit tab,
// the document audit tab, and the global admin audit log. `fetchEvents`
// is `(params) => Promise<{data, meta}>` -- the caller supplies which
// endpoint to hit (already scoped to a matter/document, or global).
export function renderAuditSection(container, fetchEvents) {
  let filters = { actor_id: "", action: "", auditable_type: "", created_from: "", created_to: "" };
  let page = 1;

  container.innerHTML = `
    <form class="card mb" data-role="filters">
      <div class="grid-2">
        <div class="form-group">
          <label>Actor ID</label>
          <input type="text" name="actor_id" placeholder="user id" />
        </div>
        <div class="form-group">
          <label>Action</label>
          <input type="text" name="action" placeholder="e.g. document.created" />
        </div>
        <div class="form-group">
          <label>Auditable type</label>
          <input type="text" name="auditable_type" placeholder="e.g. Document" />
        </div>
        <div class="form-group">
          <label>From</label>
          <input type="datetime-local" name="created_from" />
        </div>
        <div class="form-group">
          <label>To</label>
          <input type="datetime-local" name="created_to" />
        </div>
      </div>
      <button type="submit" class="btn btn-primary btn-sm">Filter</button>
      <button type="button" class="btn btn-sm" data-role="clear">Clear</button>
    </form>
    <div data-role="table"></div>
    <div data-role="pagination"></div>
  `;

  const form = container.querySelector('[data-role="filters"]');
  const tableHost = container.querySelector('[data-role="table"]');
  const pageHost = container.querySelector('[data-role="pagination"]');

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    filters = Object.fromEntries(fd.entries());
    page = 1;
    load();
  });

  form.querySelector('[data-role="clear"]').addEventListener("click", () => {
    form.reset();
    filters = { actor_id: "", action: "", auditable_type: "", created_from: "", created_to: "" };
    page = 1;
    load();
  });

  async function load() {
    tableHost.innerHTML = `<p class="muted">Loading…</p>`;
    try {
      const { data, meta } = await fetchEvents({ ...filters, page });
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

  function renderTable(events) {
    if (!events.length) {
      tableHost.innerHTML = `<div class="table-empty">No audit events found.</div>`;
      return;
    }

    const rows = events
      .map(
        (event) => `
        <tr>
          <td>${formatDate(event.attributes.created_at)}</td>
          <td>${escapeHtml(event.attributes.action)}</td>
          <td>${escapeHtml(event.attributes.auditable_type)} #${escapeHtml(event.attributes.auditable_id)}</td>
          <td>${event.attributes.actor_id ? `User #${escapeHtml(event.attributes.actor_id)}` : "—"}</td>
          <td class="small muted">${escapeHtml(event.attributes.ip_address) || "—"}</td>
        </tr>`
      )
      .join("");

    tableHost.innerHTML = `
      <table class="table">
        <thead>
          <tr><th>When</th><th>Action</th><th>Target</th><th>Actor</th><th>IP</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  }

  load();
}
