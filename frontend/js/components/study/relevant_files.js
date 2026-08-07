import { escapeHtml } from "../../format.js";

// No editor-link generation -- this is a browser app with no access to the
// user's local editor/filesystem, so paths are shown as copyable text
// (click-to-copy, wired by study_panel.js) rather than fake `vscode://`
// links that would fail silently for most setups.
function fileList(title, files) {
  if (!files?.length) return "";
  return `
    <div class="relevant-files-group">
      <h5>${escapeHtml(title)}</h5>
      <ul class="relevant-files-list">
        ${files.map((f) => `<li><code data-role="file-path" title="Click to copy">${escapeHtml(f)}</code></li>`).join("")}
      </ul>
    </div>
  `;
}

export function renderRelevantFiles(relevantFiles = {}) {
  return `
    <div class="relevant-files">
      ${fileList("Frontend", relevantFiles.frontend)}
      ${fileList("Backend", relevantFiles.backend)}
    </div>
  `;
}
