import { Api, describeError } from "../api.js";
import { escapeHtml, formatDate, formatBytes } from "../format.js";
import { toast } from "../components/toast.js";
import { showFormBanner } from "../components/form_errors.js";

export function render(container, documentId) {
  container.innerHTML = `
    <form class="card mb" data-role="upload-form">
      <h3>Upload a new version</h3>
      <div class="form-group"><label>Notes</label><input type="text" name="notes" placeholder="what changed?" /></div>
      <div class="form-group"><label>File</label><input type="file" name="file" required /></div>
      <button type="submit" class="btn btn-primary btn-sm">Upload version</button>
    </form>
    <div data-role="table"></div>
    <div data-role="detail"></div>
  `;

  const uploadForm = container.querySelector('[data-role="upload-form"]');
  const tableHost = container.querySelector('[data-role="table"]');
  const detailHost = container.querySelector('[data-role="detail"]');

  uploadForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const formData = new FormData(uploadForm);
    try {
      await Api.createDocumentVersion(documentId, formData);
      toast.success("Version uploaded");
      uploadForm.reset();
      load();
    } catch (err) {
      if (err.handled) return;
      showFormBanner(uploadForm, describeError(err));
    }
  });

  async function load() {
    tableHost.innerHTML = `<p class="muted">Loading…</p>`;
    try {
      const { data } = await Api.listDocumentVersions(documentId);
      renderTable(data);
    } catch (err) {
      if (err.handled) return;
      tableHost.innerHTML = "";
      toast.error(describeError(err));
    }
  }

  function renderTable(versions) {
    if (!versions.length) {
      tableHost.innerHTML = `<div class="table-empty">No versions yet.</div>`;
      return;
    }

    tableHost.innerHTML = `
      <table class="table">
        <thead><tr><th>Version</th><th>File</th><th>Notes</th><th>Uploaded</th><th></th></tr></thead>
        <tbody>
          ${versions
            .map(
              (v) => `
            <tr>
              <td>v${v.attributes.version_number}</td>
              <td>${escapeHtml(v.attributes.filename)}</td>
              <td>${escapeHtml(v.attributes.notes ?? "")}</td>
              <td class="muted">${formatDate(v.attributes.created_at)}</td>
              <td>
                <button type="button" class="btn btn-sm" data-details="${v.id}">Details</button>
                <button type="button" class="btn btn-sm" data-download="${v.id}">Download</button>
              </td>
            </tr>`
            )
            .join("")}
        </tbody>
      </table>
    `;

    tableHost.querySelectorAll("[data-details]").forEach((btn) => {
      btn.addEventListener("click", () => showDetails(btn.dataset.details));
    });
    tableHost.querySelectorAll("[data-download]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await Api.downloadVersion(btn.dataset.download);
        } catch (err) {
          if (!err.handled) toast.error(describeError(err));
        }
      });
    });
  }

  async function showDetails(versionId) {
    detailHost.innerHTML = `<p class="muted">Loading…</p>`;
    try {
      const { data } = await Api.getDocumentVersion(versionId);
      const a = data.attributes;
      detailHost.innerHTML = `
        <div class="card mt">
          <div class="flex-between">
            <h3>Version ${a.version_number} details</h3>
            <button type="button" class="btn btn-sm btn-ghost" data-role="close-detail">Close</button>
          </div>
          <table class="table">
            <tbody>
              <tr><th>Filename</th><td>${escapeHtml(a.filename)}</td></tr>
              <tr><th>Content type</th><td>${escapeHtml(a.content_type)}</td></tr>
              <tr><th>Size</th><td>${formatBytes(a.file_size)}</td></tr>
              <tr><th>SHA-256 checksum</th><td class="small">${escapeHtml(a.checksum)}</td></tr>
              <tr><th>Uploaded by user</th><td>#${escapeHtml(a.created_by_id)}</td></tr>
            </tbody>
          </table>
        </div>
      `;
      detailHost.querySelector('[data-role="close-detail"]').addEventListener("click", () => {
        detailHost.innerHTML = "";
      });
    } catch (err) {
      if (!err.handled) toast.error(describeError(err));
    }
  }

  load();
}
