import { escapeHtml } from "../../format.js";
import { toast } from "../toast.js";
import * as studyState from "../../study/state.js";
import { progressStore } from "../../study/progress.js";
import { allLessons, getLesson } from "../../study/lessons/index.js";
import { renderRequestSummary } from "./request_summary.js";
import { renderRequestFlow } from "./request_flow.js";
import { renderExplanationCards } from "./explanation_card.js";
import { renderPredictionQuestion } from "./prediction_question.js";
import { renderInterviewQuestion } from "./interview_question.js";
import { renderRelevantFiles } from "./relevant_files.js";
import { renderSqlExplanations } from "./sql_explanation.js";
import { renderFailureScenarios } from "./failure_scenario.js";
import { renderPracticalChallenge } from "./practical_challenge.js";
import { renderLearningProgress } from "./learning_progress.js";
import { renderTopicBadges } from "./topic_badge.js";

const MODES = [
  { key: "learn", label: "Learn" },
  { key: "interview", label: "Interview" },
  { key: "debug", label: "Debug" },
];

let rootEl = null;
// Purely local UI navigation -- which lesson id (if any) drives study/state.js's
// `openLessonId`, plus an override for the two non-lesson panel views. Not
// persisted: reopening the app always starts from whatever a live action
// triggers, or the lesson list.
let panelView = "lesson"; // "lesson" | "browse" | "progress"
// Tracks whether the current render's openLessonId is one we've already
// rendered for -- lets us force panelView back to "lesson" only when a new
// lesson actually opens (a live action, or picking one from the list),
// without yanking the user back out of "Progress"/"Lessons" on every
// unrelated re-render (mode switch, answering a question, ...) while that
// same lesson id is still the one on record.
let lastSeenOpenLessonId = null;

// In-progress answer state for the currently open lesson's questions.
// Reset every time a different lesson opens (see maybeResetAnswers below).
// { [questionId]: { selectedIndex?, value?, revealed, selfAssessment? } }
let answers = {};
let predictionRevealed = false;
let lastLessonIdForAnswers = null;

function maybeResetAnswers(lessonId) {
  if (lessonId !== lastLessonIdForAnswers) {
    answers = {};
    predictionRevealed = false;
    lastLessonIdForAnswers = lessonId;
  }
}

function answerFor(questionId) {
  return answers[questionId] ?? { revealed: false };
}

export function mountStudyPanel(el) {
  rootEl = el;
  studyState.subscribe(render);
  render();
}

function render() {
  if (!rootEl) return;
  const s = studyState.state;

  if (!s.enabled) {
    rootEl.innerHTML = "";
    document.body.classList.remove("study-panel-active");
    return;
  }

  // Reflows the rest of the page away from under the panel while it's
  // open (see the CSS's own comment) -- the panel deliberately stays open
  // across navigation, so this can't just be handled once at open-time.
  document.body.classList.toggle("study-panel-active", s.panelOpen);

  if (s.openLessonId && s.openLessonId !== lastSeenOpenLessonId) panelView = "lesson";
  lastSeenOpenLessonId = s.openLessonId;

  rootEl.innerHTML = `
    <div class="study-backdrop ${s.panelOpen ? "study-backdrop-visible" : ""}" data-role="study-backdrop"></div>
    <aside class="study-panel ${s.panelOpen ? "study-panel-open" : ""}" role="dialog" aria-label="Study Mode panel" aria-hidden="${!s.panelOpen}">
      ${renderHeader(s)}
      <div class="study-panel-body">
        ${!s.panelOpen ? "" : panelView === "progress" ? renderProgressView() : panelView === "browse" ? renderBrowseView() : renderLessonView(s)}
      </div>
    </aside>
  `;

  wireEvents();
}

function renderHeader(s) {
  return `
    <div class="study-panel-header">
      <div class="study-panel-header-top">
        <strong>Study Mode</strong>
        <div class="flex">
          <button type="button" class="btn btn-sm btn-ghost" data-role="study-nav" data-view="browse">Lessons</button>
          <button type="button" class="btn btn-sm btn-ghost" data-role="study-nav" data-view="progress">Progress</button>
          <button type="button" class="btn btn-sm btn-ghost" data-role="study-close" aria-label="Close Study panel">&times;</button>
        </div>
      </div>
      <div class="tabs study-mode-tabs" role="tablist">
        ${MODES.map(
          (m) => `<div class="tab ${s.mode === m.key ? "tab-active" : ""}" role="tab" tabindex="0" data-role="study-mode-tab" data-mode="${m.key}">${m.label} Mode</div>`
        ).join("")}
      </div>
    </div>
  `;
}

function renderBrowseView() {
  const progress = progressStore.get();
  return `
    <div class="study-lesson-list">
      <p class="muted small">Ten lessons, grounded in this repository's real code. Opening one here doesn't perform any action -- live actions (e.g. actually submitting the New Matter form) open the matching lesson automatically.</p>
      ${allLessons()
        .map(
          (lesson) => `
        <button type="button" class="study-lesson-list-item" data-role="open-lesson" data-lesson-id="${escapeHtml(lesson.id)}">
          <div class="flex-between">
            <strong>${escapeHtml(lesson.title)}</strong>
            <span class="badge badge-role">${escapeHtml(lesson.difficulty)}</span>
          </div>
          <p class="muted small">${escapeHtml(lesson.description)}</p>
          ${progress.completedLessons.includes(lesson.id) ? `<span class="badge badge-active">Completed</span>` : ""}
        </button>
      `
        )
        .join("")}
    </div>
  `;
}

function renderProgressView() {
  return renderLearningProgress(progressStore.summary(allLessons().length));
}

function renderLessonView(s) {
  const lesson = getLesson(s.openLessonId);
  if (!lesson) {
    return `<p class="muted">No lesson found for "${escapeHtml(s.openLessonId ?? "")}". <button type="button" class="btn btn-sm" data-role="study-nav" data-view="browse">Browse lessons</button></p>`;
  }
  maybeResetAnswers(lesson.id);

  const progress = progressStore.get();
  const isCompleted = progress.completedLessons.includes(lesson.id);
  const steps = s.activityEvent?.studyTrace?.steps ?? lesson.flow;
  const flowSource = s.activityEvent?.studyTrace
    ? "Live trace returned by the backend for this exact request."
    : s.activityEvent
      ? "The backend didn't include a live trace for this request (Study Mode may be disabled server-side) -- showing the lesson's reference flow instead."
      : "Reference flow -- perform the real action to see a live, request-specific trace here.";

  return `
    <div class="study-lesson">
      <div class="flex-between mb">
        <div>
          <h3>${escapeHtml(lesson.title)}</h3>
          <p class="muted small">${escapeHtml(lesson.description)}</p>
        </div>
        <span class="badge badge-role">${escapeHtml(lesson.difficulty)}</span>
      </div>
      ${renderTopicBadges(lesson.topics)}

      ${s.mode === "debug" ? renderDebugSection(lesson) : renderLearnAndInterviewSections(lesson, s.mode, steps, flowSource)}

      <details class="study-section">
        <summary>Practical challenge</summary>
        ${renderPracticalChallenge(lesson.challenge, { completed: progress.challengesCompleted.includes(lesson.id) })}
      </details>

      <div class="study-lesson-footer">
        <button type="button" class="btn btn-sm ${isCompleted ? "btn-primary" : ""}" data-role="mark-lesson-complete" data-lesson-id="${escapeHtml(lesson.id)}">
          ${isCompleted ? "Marked complete" : "Mark lesson complete"}
        </button>
      </div>
    </div>
  `;
}

function renderLearnAndInterviewSections(lesson, mode, steps, flowSource) {
  return `
    ${
      lesson.predictionQuestion
        ? `<details class="study-section" open>
            <summary>Prediction</summary>
            ${renderPredictionQuestion(lesson.predictionQuestion, { revealed: predictionRevealed, value: answerFor(lesson.predictionQuestion.id).value })}
          </details>`
        : ""
    }

    <details class="study-section" ${mode === "learn" ? "open" : ""}>
      <summary>Request</summary>
      ${renderRequestSummary(lesson, studyState.state.activityEvent)}
    </details>

    <details class="study-section" ${mode === "learn" ? "open" : ""}>
      <summary>Execution flow</summary>
      ${renderRequestFlow(steps, { source: flowSource })}
    </details>

    <details class="study-section">
      <summary>Code and files</summary>
      ${renderRelevantFiles(lesson.relevantFiles)}
    </details>

    ${lesson.sqlExamples?.length ? `<details class="study-section"><summary>Database</summary>${renderSqlExplanations(lesson.sqlExamples)}</details>` : ""}

    <details class="study-section" ${mode === "learn" ? "open" : ""}>
      <summary>Why it is designed this way</summary>
      ${renderExplanationCards(lesson.explanations)}
    </details>

    <details class="study-section">
      <summary>Failure scenarios</summary>
      ${renderFailureScenarios(lesson.failureScenarios)}
    </details>

    <details class="study-section" ${mode === "interview" ? "open" : ""}>
      <summary>Interview questions (${lesson.interviewQuestions.length})</summary>
      ${lesson.interviewQuestions.map((q) => renderInterviewQuestion(q, answerFor(q.id))).join("")}
    </details>
  `;
}

function renderDebugSection(lesson) {
  const scenario = lesson.debugScenario;
  if (!scenario) {
    return `<p class="muted">No Debug Mode scenario for this lesson yet -- try Create Matter, Organization selection, Upload document/Create version, or Search, which each have one.</p>`;
  }

  const revealed = answerFor(`debug:${lesson.id}`).revealed;

  return `
    <div class="debug-scenario" data-role="debug-scenario" data-lesson-id="${escapeHtml(lesson.id)}">
      <h4>${escapeHtml(scenario.title)}</h4>
      <p>${escapeHtml(scenario.bugDescription)}</p>

      <div class="study-field"><h5>Observed behavior</h5><p>${escapeHtml(scenario.observedBehavior)}</p></div>
      <div class="study-field"><h5>Expected behavior</h5><p>${escapeHtml(scenario.expectedBehavior)}</p></div>

      ${renderRelevantFiles({ backend: scenario.relevantFiles })}

      <details class="study-section">
        <summary>Hints</summary>
        <ul>${scenario.hints.map((h) => `<li>${escapeHtml(h)}</li>`).join("")}</ul>
      </details>

      <details class="study-section">
        <summary>Suggested investigation</summary>
        <ol>${scenario.investigationSteps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol>
      </details>

      ${
        revealed
          ? `
        <div class="debug-reveal">
          <h5>Explanation</h5>
          <p>${escapeHtml(scenario.explanation)}</p>
          <h5>Example fix</h5>
          <pre class="study-code">${escapeHtml(scenario.exampleFix)}</pre>
        </div>
      `
          : `<button type="button" class="btn btn-sm" data-role="reveal-debug" data-lesson-id="${escapeHtml(lesson.id)}">Reveal explanation and fix</button>`
      }
    </div>
  `;
}

function wireEvents() {
  rootEl.querySelector('[data-role="study-backdrop"]')?.addEventListener("click", () => studyState.closePanel());
  rootEl.querySelector('[data-role="study-close"]')?.addEventListener("click", () => studyState.closePanel());

  rootEl.querySelectorAll('[data-role="study-nav"]').forEach((btn) => {
    btn.addEventListener("click", () => {
      panelView = btn.dataset.view;
      studyState.openPanel();
    });
  });

  rootEl.querySelectorAll('[data-role="study-mode-tab"]').forEach((tab) => {
    tab.addEventListener("click", () => studyState.setMode(tab.dataset.mode));
    tab.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        studyState.setMode(tab.dataset.mode);
      }
    });
  });

  rootEl.querySelectorAll('[data-role="open-lesson"]').forEach((btn) => {
    btn.addEventListener("click", () => {
      panelView = "lesson";
      studyState.openLesson(btn.dataset.lessonId, null);
    });
  });

  rootEl.querySelector('[data-role="reveal-prediction"]')?.addEventListener("click", () => {
    predictionRevealed = true;
    render();
  });

  rootEl.querySelector('[data-role="prediction-answer"]')?.addEventListener("input", (e) => {
    const lesson = getLesson(studyState.state.openLessonId);
    const qid = lesson?.predictionQuestion?.id;
    if (!qid) return;
    answers[qid] = { ...answerFor(qid), value: e.target.value };
  });

  rootEl.querySelectorAll('[data-role="mcq-option"]').forEach((btn) => {
    btn.addEventListener("click", () => {
      const qid = btn.dataset.questionId;
      answers[qid] = { ...answerFor(qid), selectedIndex: Number(btn.dataset.optionIndex) };
      render();
    });
  });

  rootEl.querySelectorAll('[data-role="free-text-answer"]').forEach((el) => {
    el.addEventListener("input", (e) => {
      const qid = el.dataset.questionId;
      answers[qid] = { ...answerFor(qid), value: e.target.value };
    });
  });

  rootEl.querySelectorAll('[data-role="reveal-answer"]').forEach((btn) => {
    btn.addEventListener("click", () => {
      const qid = btn.dataset.questionId;
      const lesson = getLesson(studyState.state.openLessonId);
      const question = lesson?.interviewQuestions.find((q) => q.id === qid);
      const current = answerFor(qid);
      answers[qid] = { ...current, revealed: true };
      if (question) {
        progressStore.recordAnswer({
          lessonId: lesson.id,
          questionId: qid,
          kind: question.kind,
          correct: question.kind === "mcq" ? current.selectedIndex === question.correctIndex : null,
          selfAssessment: null,
          topics: question.topics ?? [],
        });
      }
      render();
    });
  });

  rootEl.querySelectorAll('[data-role="self-assessment"]').forEach((btn) => {
    btn.addEventListener("click", () => {
      const qid = btn.dataset.questionId;
      const assessment = btn.dataset.assessment;
      const lesson = getLesson(studyState.state.openLessonId);
      const question = lesson?.interviewQuestions.find((q) => q.id === qid);
      answers[qid] = { ...answerFor(qid), selfAssessment: assessment };
      if (question) {
        progressStore.recordAnswer({
          lessonId: lesson.id,
          questionId: qid,
          kind: question.kind,
          correct: question.kind === "mcq" ? answerFor(qid).selectedIndex === question.correctIndex : null,
          selfAssessment: assessment,
          topics: question.topics ?? [],
        });
      }
      render();
    });
  });

  rootEl.querySelector('[data-role="reveal-debug"]')?.addEventListener("click", (e) => {
    const lessonId = e.target.dataset.lessonId;
    answers[`debug:${lessonId}`] = { revealed: true };
    render();
  });

  rootEl.querySelector('[data-role="mark-challenge-complete"]')?.addEventListener("click", () => {
    const lesson = getLesson(studyState.state.openLessonId);
    if (!lesson) return;
    progressStore.markChallengeCompleted(lesson.id);
    toast.success("Challenge marked complete");
    render();
  });

  rootEl.querySelector('[data-role="mark-lesson-complete"]')?.addEventListener("click", (e) => {
    progressStore.markLessonCompleted(e.currentTarget.dataset.lessonId);
    toast.success("Lesson marked complete");
    render();
  });

  rootEl.querySelectorAll('[data-role="file-path"]').forEach((el) => {
    el.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(el.textContent.trim());
        toast.info("Path copied");
      } catch {
        // Clipboard API can be unavailable (permissions, non-secure context)
        // -- the path is still selectable/copyable by hand either way.
      }
    });
  });
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && studyState.state.panelOpen) studyState.closePanel();
});
