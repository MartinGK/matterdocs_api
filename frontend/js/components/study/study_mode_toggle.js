// A single reusable toggle, mounted once in the app shell (see app.js).
// Deliberately dumb: it renders from whatever `enabled` boolean it's given
// and reports clicks upward -- study/state.js owns the actual on/off state
// and persistence.
export function renderStudyModeToggle(enabled) {
  return `
    <button type="button"
            class="study-toggle ${enabled ? "study-toggle-on" : ""}"
            data-role="study-toggle"
            role="switch"
            aria-checked="${enabled}"
            aria-label="Study Mode">
      <span class="study-toggle-track"><span class="study-toggle-thumb"></span></span>
      <span class="study-toggle-label">Study Mode: ${enabled ? "ON" : "OFF"}</span>
    </button>
  `;
}
