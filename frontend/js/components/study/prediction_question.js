import { escapeHtml } from "../../format.js";

// Always free-text, always asked before the real explanation -- the point
// is to make the user commit to an answer before seeing the flow, not to
// grade it. `revealed` and `value` are owned by study_panel.js (the one
// place that tracks in-progress answer state for the currently open
// lesson).
export function renderPredictionQuestion(question, { revealed, value } = {}) {
  return `
    <div class="prediction-question" data-role="prediction-question" data-question-id="${escapeHtml(question.id)}">
      <h4>Before you look: predict what happens</h4>
      <p>${escapeHtml(question.prompt)}</p>
      <textarea
        class="prediction-answer"
        data-role="prediction-answer"
        rows="4"
        placeholder="Write your prediction here -- it's never sent anywhere, just for you to compare against."
        ${revealed ? "disabled" : ""}
      >${escapeHtml(value ?? "")}</textarea>

      ${
        revealed
          ? `
        <div class="prediction-reveal">
          <h5>What a strong prediction covers</h5>
          <ul>${question.keyPoints.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}</ul>
          <h5>Model answer</h5>
          <p>${escapeHtml(question.modelAnswer)}</p>
        </div>
      `
          : `<button type="button" class="btn btn-sm" data-role="reveal-prediction" data-question-id="${escapeHtml(question.id)}">Compare against the real flow</button>`
      }
    </div>
  `;
}
