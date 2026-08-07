import { escapeHtml } from "../../format.js";

// `summary` matches study/progress.js's ProgressStore#summary() shape.
// This is deliberately just a self-tracking dashboard -- see the project
// README for why it must never be read as proof of real-world experience.
export function renderLearningProgress(summary) {
  return `
    <div class="learning-progress">
      <h4>Study progress</h4>
      <ul class="learning-progress-stats">
        <li>Lessons completed: <strong>${summary.lessonsCompleted} / ${summary.totalLessons}</strong></li>
        <li>Interview questions answered: <strong>${summary.questionsAnswered}</strong></li>
        <li>Correct / confident answers: <strong>${summary.correctAnswers}</strong></li>
        <li>Challenges completed: <strong>${summary.challengesCompleted}</strong></li>
      </ul>
      ${
        summary.topicsNeedingReview.length
          ? `
        <div>
          <h5>Topics needing review</h5>
          <ul class="learning-progress-review">
            ${summary.topicsNeedingReview.map((t) => `<li>${escapeHtml(t.replaceAll("-", " "))}</li>`).join("")}
          </ul>
        </div>
      `
          : `<p class="muted small">No topics flagged for review yet.</p>`
      }
      <p class="muted small">Progress is stored only in this browser (localStorage) -- it is not sent anywhere.</p>
    </div>
  `;
}
