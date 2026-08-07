import { Api, describeError } from "../api.js";
import { escapeHtml, formatDate } from "../format.js";
import { toast } from "../components/toast.js";
import { renderPagination } from "../components/pagination.js";
import { showFormBanner } from "../components/form_errors.js";

export function render(container, matterId) {
  let page = 1;

  container.innerHTML = `
    <form class="card mb" data-role="upload-form">
      <h3>Upload a document</h3>
      <div class="grid-2">
        <div class="form-group"><label>Name</label><input type="text" name="name" required /></div>
        <div class="form-group"><label>Document type</label><input type="text" name="document_type" placeholder="e.g. contract" required /></div>
      </div>
      <div class="form-group"><label>Description</label><textarea name="description"></textarea></div>
      <div class="form-group"><label>Version notes</label><input type="text" name="version_notes" placeholder="e.g. first draft" /></div>
      <div class="form-group">
        <label>File (pdf, doc/docx, xls/xlsx, txt, png, jpg — up to 20MB)</label>
        <input type="file" name="file" required />
      </div>
      <button type="submit" class="btn btn-primary btn-sm">Upload</button>
    </form>
    <div data-role="table"></div>
    <div data-role="pagination"></div>
  `;

  const uploadForm = container.querySelector('[data-role="upload-form"]');
  const tableHost = container.querySelector('[data-role="table"]');
  const pageHost = container.querySelector('[data-role="pagination"]');

  uploadForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const formData = new FormData(uploadForm);
    try {
      await Api.createMatterDocument(matterId, formData);
      toast.success("Document uploaded");
      uploadForm.reset();
      page = 1;
      load();
    } catch (err) {
      if (err.handled) return;
      showFormBanner(uploadForm, describeError(err));
    }
  });

  async function load() {
    tableHost.innerHTML = `<p class="muted">Loading…</p>`;
    try {
      const { data, meta } = await Api.listMatterDocuments(matterId, { page });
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
      tableHost.innerHTML = `<div class="table-empty">No documents yet.</div>`;
      return;
    }

    tableHost.innerHTML = `
      <table class="table">
        <thead><tr><th>Name</th><th>Type</th><th>Current version</th><th>Status</th><th>Uploaded</th></tr></thead>
        <tbody>
          ${documents
            .map(
              (d) => `
            <tr class="row-link" data-open="${d.id}" style="cursor:pointer">
              <td>${escapeHtml(d.attributes.name)}</td>
              <td>${escapeHtml(d.attributes.document_type)}</td>
              <td>v${d.attributes.current_version_number ?? "—"}</td>
              <td>${d.attributes.checked_out_by_id ? `<span class="badge badge-checked-out">checked out</span>` : `<span class="badge badge-active">available</span>`}</td>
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

  load();
}
