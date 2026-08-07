import { escapeHtml } from "../../format.js";

export function renderSqlExplanation(example) {
  return `
    <div class="sql-explanation">
      <h5>${escapeHtml(example.title)}</h5>
      <pre class="study-code study-code-sql">${escapeHtml(example.sql)}</pre>
      <dl class="sql-explanation-facts">
        <dt>Why this query exists</dt><dd>${escapeHtml(example.why)}</dd>
        <dt>Supporting index</dt><dd>${escapeHtml(example.index)}</dd>
        <dt>Part of a transaction?</dt><dd>${example.partOfTransaction ? "Yes" : "No"}</dd>
        <dt>N+1 risk?</dt><dd>${example.nPlusOneRisk ? "Yes -- see the explanation above" : "No"}</dd>
      </dl>
    </div>
  `;
}

export function renderSqlExplanations(examples = []) {
  if (!examples.length) return "";
  return `<div class="sql-explanations">${examples.map(renderSqlExplanation).join("")}</div>`;
}
