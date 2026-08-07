import { escapeHtml } from "../../format.js";

// Every explanation is required to answer four things: what happens, why
// it was designed that way, what the alternative is, and what could go
// wrong -- see lessons/*.js's `explanations` entries and the project's own
// content-quality bar for this feature.
export function renderExplanationCard(explanation) {
  return `
    <div class="explanation-card">
      <h4>${escapeHtml(explanation.title)}</h4>
      <p>${escapeHtml(explanation.body)}</p>
      ${explanation.alternative ? `<p class="explanation-alt"><strong>Alternative:</strong> ${escapeHtml(explanation.alternative)}</p>` : ""}
      ${explanation.whatCouldGoWrong ? `<p class="explanation-risk"><strong>What could go wrong:</strong> ${escapeHtml(explanation.whatCouldGoWrong)}</p>` : ""}
    </div>
  `;
}

export function renderExplanationCards(explanations = []) {
  return explanations.map(renderExplanationCard).join("");
}
