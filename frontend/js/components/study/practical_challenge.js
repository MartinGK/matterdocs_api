import { escapeHtml } from "../../format.js";
import { renderRelevantFiles } from "./relevant_files.js";

// Instructions + relevant files only, per this feature's v1 scope --
// the challenge is never applied automatically (see README's Study Mode
// section on why: this app doesn't mutate its own source from the
// browser). "Mark complete" is purely a self-reported progress note.
export function renderPracticalChallenge(challenge, { completed } = {}) {
  if (!challenge) return `<p class="muted">No practical challenge for this lesson.</p>`;

  return `
    <div class="practical-challenge">
      <h4>${escapeHtml(challenge.title)}</h4>
      <p>${escapeHtml(challenge.instructions)}</p>
      ${renderRelevantFiles(challenge.relevantFiles)}
      <button type="button" class="btn btn-sm ${completed ? "btn-primary" : ""}" data-role="mark-challenge-complete">
        ${completed ? "Marked complete" : "Mark as complete"}
      </button>
    </div>
  `;
}
