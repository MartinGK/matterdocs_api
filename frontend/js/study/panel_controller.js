// Wires the two real event sources -- api.js's onApiActivity (every real
// fetch this app makes) and the app's own state.js "org-selected" event --
// to Study Mode's openLesson(). This is the only file that connects Study
// Mode to real application behavior; every lesson content file and every
// component stays decoupled from *how* it got opened.
import { onApiActivity } from "../api.js";
import { subscribe as subscribeAppState, state as appState } from "../state.js";
import { isEnabled, openLesson } from "./state.js";
import { lessonIdForRequest, ORG_SELECTION_LESSON_ID } from "./registry.js";

let started = false;

export function startPanelController() {
  if (started) return;
  started = true;

  onApiActivity((event) => {
    if (!isEnabled()) return;

    const pathOnly = event.path.split("?")[0];
    const lessonId = lessonIdForRequest(event.method, pathOnly);
    if (!lessonId) return;

    openLesson(lessonId, event);
  });

  subscribeAppState((event) => {
    if (event !== "org-selected") return;
    if (!isEnabled()) return;

    openLesson(ORG_SELECTION_LESSON_ID, {
      method: "GET",
      path: "/me",
      context: {
        organizations: appState.organizations,
        selectedOrgId: appState.selectedOrgId,
      },
    });
  });
}
