import { test } from "node:test";
import assert from "node:assert/strict";
import { createFakeStorage } from "./support/fake_storage.js";

// study/state.js reads localStorage at module-load time, so the fake must
// exist *before* the module is evaluated -- a dynamic import (after
// setting the global) rather than a static one, which Node/ESM would
// otherwise hoist ahead of this setup.
globalThis.localStorage = createFakeStorage();
const studyState = await import("../js/study/state.js");

test("Study Mode starts disabled by default (no prior localStorage entry)", () => {
  assert.equal(studyState.isEnabled(), false);
});

test("toggle() flips enabled and notifies subscribers", () => {
  const seen = [];
  const unsubscribe = studyState.subscribe((s) => seen.push(s.enabled));

  studyState.toggle();
  assert.equal(studyState.isEnabled(), true);
  studyState.toggle();
  assert.equal(studyState.isEnabled(), false);

  assert.deepEqual(seen, [true, false]);
  unsubscribe();
});

test("disabling Study Mode also closes the panel and clears the open lesson", () => {
  studyState.setEnabled(true);
  studyState.openLesson("create_matter", { some: "event" });
  assert.equal(studyState.state.panelOpen, true);

  studyState.setEnabled(false);
  assert.equal(studyState.state.panelOpen, false);
  assert.equal(studyState.state.openLessonId, null);
});

test("openLesson sets the lesson id, stores the triggering event, and opens the panel", () => {
  studyState.setEnabled(true);
  const event = { method: "POST", path: "/matters", status: 201 };

  studyState.openLesson("create_matter", event);

  assert.equal(studyState.state.openLessonId, "create_matter");
  assert.equal(studyState.state.activityEvent, event);
  assert.equal(studyState.state.panelOpen, true);
});

test("closePanel hides the panel without forgetting which lesson was open", () => {
  studyState.setEnabled(true);
  studyState.openLesson("login", null);
  studyState.closePanel();

  assert.equal(studyState.state.panelOpen, false);
  assert.equal(studyState.state.openLessonId, "login");
});

test("openPanel re-opens without touching the current lesson", () => {
  studyState.setEnabled(true);
  studyState.openLesson("login", null);
  studyState.closePanel();

  studyState.openPanel();
  assert.equal(studyState.state.panelOpen, true);
  assert.equal(studyState.state.openLessonId, "login");
});

test("only `enabled` and `mode` are persisted -- not the transient panel/lesson/event state", () => {
  studyState.setEnabled(true);
  studyState.setMode("interview");
  studyState.openLesson("create_matter", { requestHeaders: { Authorization: "Bearer secret" } });

  const raw = globalThis.localStorage.getItem("matterdocs.study_mode");
  const persisted = JSON.parse(raw);

  assert.deepEqual(Object.keys(persisted).sort(), ["enabled", "mode"]);
  assert.equal(persisted.enabled, true);
  assert.equal(persisted.mode, "interview");
});
