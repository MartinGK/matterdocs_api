// Study Mode's own state: whether it's on, which of the three learning
// modes is active, and which lesson panel (if any) is open. Persisted to
// localStorage the same way the app's session state is (frontend/js/state.js)
// -- a separate key, so Study Mode preferences survive logout/login and
// don't interfere with session data.
const STORAGE_KEY = "matterdocs.study_mode";

const listeners = new Set();
function emit() {
  for (const fn of listeners) fn(state);
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// Only the on/off toggle and the selected learning mode are worth
// remembering across visits -- panelOpen/openLessonId/activityEvent are
// per-session UI state (and activityEvent in particular can hold a full
// redacted request/response, not something worth writing to localStorage
// on every API call).
function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ enabled: state.enabled, mode: state.mode }));
  } catch {
    // Storage can be unavailable (private browsing, quota) -- Study Mode
    // still works for the session, it just won't remember the toggle.
  }
}

const saved = load();

export const state = {
  enabled: saved?.enabled ?? false,
  mode: saved?.mode ?? "learn", // "learn" | "interview" | "debug"
  openLessonId: null,
  panelOpen: false,
  // The real captured request/response that opened the current lesson (see
  // study/panel_controller.js) -- null when a lesson was opened by browsing
  // rather than by a live action, in which case the panel falls back to the
  // lesson's own static `request`/`flow` data.
  activityEvent: null,
};

export function isEnabled() {
  return state.enabled;
}

export function setEnabled(enabled) {
  state.enabled = enabled;
  if (!enabled) {
    state.panelOpen = false;
    state.openLessonId = null;
  }
  persist();
  emit();
}

export function toggle() {
  setEnabled(!state.enabled);
}

export function setMode(mode) {
  state.mode = mode;
  persist();
  emit();
}

export function openLesson(lessonId, activityEvent = null) {
  state.openLessonId = lessonId;
  state.activityEvent = activityEvent;
  state.panelOpen = true;
  emit();
}

export function closePanel() {
  state.panelOpen = false;
  emit();
}

// Opens the panel without changing which lesson (if any) is showing --
// used by the panel's own "Lessons"/"Progress" nav buttons, which switch
// panelView locally in study_panel.js but still need the panel visible.
export function openPanel() {
  state.panelOpen = true;
  emit();
}
