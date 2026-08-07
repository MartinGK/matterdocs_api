import { escapeHtml } from "../../format.js";

export function renderFailureScenario(scenario) {
  return `
    <div class="failure-scenario">
      <div class="flex-between">
        <h5>${escapeHtml(scenario.title)}</h5>
        <span class="badge badge-checked-out">HTTP ${scenario.httpStatus}${scenario.code ? ` &middot; ${escapeHtml(scenario.code)}` : ""}</span>
      </div>
      <p class="muted small">${escapeHtml(scenario.trigger)}</p>
      <p>${escapeHtml(scenario.explanation)}</p>
    </div>
  `;
}

export function renderFailureScenarios(scenarios = []) {
  if (!scenarios.length) return `<p class="muted">No documented failure scenarios for this lesson.</p>`;
  return scenarios.map(renderFailureScenario).join("");
}
