import { escapeHtml } from "../../format.js";
import { renderTopicBadges } from "./topic_badge.js";

const SELF_ASSESSMENTS = [
  { key: "knew_it", label: "I knew this" },
  { key: "review", label: "Needs review" },
  { key: "guessed", label: "I guessed" },
];

function renderMcq(question, answerState) {
  const { selectedIndex, revealed } = answerState;
  return `
    <div class="interview-options" role="radiogroup" aria-label="${escapeHtml(question.prompt)}">
      ${question.options
        .map((option, i) => {
          const isSelected = selectedIndex === i;
          const isCorrect = i === question.correctIndex;
          const showResult = revealed;
          const cls = [
            "interview-option",
            isSelected ? "interview-option-selected" : "",
            showResult && isCorrect ? "interview-option-correct" : "",
            showResult && isSelected && !isCorrect ? "interview-option-incorrect" : "",
          ]
            .filter(Boolean)
            .join(" ");
          return `
            <button type="button" class="${cls}" data-role="mcq-option" data-question-id="${escapeHtml(question.id)}" data-option-index="${i}" ${revealed ? "disabled" : ""}>
              ${escapeHtml(option)}
            </button>
          `;
        })
        .join("")}
    </div>
  `;
}

function renderFreeText(question, answerState) {
  const { value, revealed } = answerState;
  return `
    <textarea
      class="interview-free-text"
      data-role="free-text-answer"
      data-question-id="${escapeHtml(question.id)}"
      rows="3"
      placeholder="Write your answer, then reveal the model answer to compare."
      ${revealed ? "disabled" : ""}
    >${escapeHtml(value ?? "")}</textarea>
  `;
}

function renderRevealBlock(question) {
  if (question.kind === "free_text") {
    return `
      <div class="interview-reveal">
        <h5>Key points a strong answer includes</h5>
        <ul>${question.keyPoints.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}</ul>
        <h5>Model answer</h5>
        <p>${escapeHtml(question.modelAnswer)}</p>
      </div>
    `;
  }
  return `
    <div class="interview-reveal">
      <p>${escapeHtml(question.explanation)}</p>
    </div>
  `;
}

function renderSelfAssessment(question, answerState) {
  return `
    <div class="self-assessment" role="group" aria-label="Self-assessment">
      ${SELF_ASSESSMENTS.map(
        (option) => `
        <button type="button"
          class="btn btn-sm ${answerState.selfAssessment === option.key ? "btn-primary" : ""}"
          data-role="self-assessment"
          data-question-id="${escapeHtml(question.id)}"
          data-assessment="${option.key}">
          ${escapeHtml(option.label)}
        </button>`
      ).join("")}
    </div>
  `;
}

// `answerState` = { selectedIndex?, value?, revealed, selfAssessment? } --
// owned by study_panel.js, keyed per question id, reset when a different
// lesson is opened.
export function renderInterviewQuestion(question, answerState = { revealed: false }) {
  const canReveal = question.kind === "mcq" ? answerState.selectedIndex != null : true;

  return `
    <div class="interview-question" data-role="interview-question" data-question-id="${escapeHtml(question.id)}" data-kind="${question.kind}">
      <div class="flex-between">
        <p class="interview-prompt">${escapeHtml(question.prompt)}</p>
        ${renderTopicBadges(question.topics)}
      </div>

      ${question.kind === "mcq" ? renderMcq(question, answerState) : renderFreeText(question, answerState)}

      ${
        answerState.revealed
          ? `${renderRevealBlock(question)}${renderSelfAssessment(question, answerState)}`
          : `<button type="button" class="btn btn-sm" data-role="reveal-answer" data-question-id="${escapeHtml(question.id)}" ${canReveal ? "" : "disabled"}>Reveal answer</button>`
      }
    </div>
  `;
}
