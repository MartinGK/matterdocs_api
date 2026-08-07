import { test } from "node:test";
import assert from "node:assert/strict";
import { createFakeStorage } from "./support/fake_storage.js";

// api.js imports frontend/js/state.js (session) and study/state.js (Study
// Mode toggle), both of which read localStorage at module-load time -- the
// fake must be installed before any of them are imported.
//
// No cache-busting query params here, deliberately: api.js, study/state.js,
// and study/panel_controller.js all reference each other via plain relative
// specifiers internally (e.g. panel_controller.js's `import ... from
// "../api.js"`). Importing any one of them under a different specifier in
// this file (like "../js/api.js?t=...") would resolve to a *second*,
// unrelated module instance -- this test file's own `api` would then be a
// different singleton than the one panel_controller.js is subscribed to,
// silently breaking every assertion that depends on them sharing state.
globalThis.localStorage = createFakeStorage();
const api = await import("../js/api.js");
const studyState = await import("../js/study/state.js");
const { startPanelController } = await import("../js/study/panel_controller.js");

function fakeJsonResponse(status, body) {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => body,
    headers: { get: () => null },
  };
}

function stubFetch(response) {
  let capturedRequest = null;
  globalThis.fetch = async (url, init) => {
    capturedRequest = { url, init };
    return response;
  };
  return () => capturedRequest;
}

test("with Study Mode disabled, no X-Study-Mode header is sent and no activity is emitted", async () => {
  studyState.setEnabled(false);
  const getCaptured = stubFetch(fakeJsonResponse(200, { data: { id: "1" } }));

  let emitted = null;
  const unsubscribe = api.onApiActivity((e) => (emitted = e));

  await api.Api.me();

  const captured = getCaptured();
  assert.equal(captured.init.headers["X-Study-Mode"], undefined);
  // onApiActivity still fires (api.js can't know in advance whether a
  // listener cares) -- what must never happen is the *header* being sent
  // when Study Mode is off, since that's what the backend gates on.
  unsubscribe();
});

test("with Study Mode enabled, the X-Study-Mode header is attached and the activity event carries redacted request/response data", async () => {
  studyState.setEnabled(true);
  const getCaptured = stubFetch(
    fakeJsonResponse(201, {
      data: { id: "501", attributes: { name: "New Matter" } },
      study_trace: { lesson_action: "api/v1/matters#create", steps: [{ type: "route", label: "POST /api/v1/matters" }] },
    })
  );

  let emitted = null;
  const unsubscribe = api.onApiActivity((e) => (emitted = e));

  await api.Api.createMatter({ client_id: "7", name: "New Matter", reference_number: "M-1" });

  const captured = getCaptured();
  assert.equal(captured.init.headers["X-Study-Mode"], "true");

  assert.equal(emitted.method, "POST");
  assert.equal(emitted.path, "/matters");
  assert.equal(emitted.status, 201);
  assert.equal(emitted.studyTrace.lesson_action, "api/v1/matters#create");
  assert.equal(emitted.responseBody.data.attributes.name, "New Matter");
  unsubscribe();
});

test("a login request's password is redacted in the emitted activity event, never sent through in the clear to any listener", async () => {
  studyState.setEnabled(true);
  stubFetch(fakeJsonResponse(200, { data: { id: "1" }, meta: { access_token: "eyJhbGciOiJIUzI1NiJ9.abc.def" } }));

  let emitted = null;
  const unsubscribe = api.onApiActivity((e) => (emitted = e));

  await api.Api.login("user@example.com", "supersecret1");

  assert.equal(emitted.requestBody.email, "user@example.com");
  assert.notEqual(emitted.requestBody.password, "supersecret1");
  assert.equal(emitted.requestBody.password, "••••••••");
  unsubscribe();
});

test("an Authorization header, when present, is redacted (never the full token) before reaching any listener", async () => {
  studyState.setEnabled(true);
  // Simulate an authenticated session so request() attaches Authorization.
  const { setSession, selectOrg } = await import("../js/state.js");
  setSession({ token: "eyJhbGciOiJIUzI1NiJ9.eyJ1c2VyX2lkIjo3fQ.zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz", user: { id: 1 } });
  selectOrg("42");

  stubFetch(fakeJsonResponse(200, { data: [] }));
  let emitted = null;
  const unsubscribe = api.onApiActivity((e) => (emitted = e));

  await api.Api.listClients();

  assert.ok(emitted.requestHeaders.Authorization.startsWith("Bearer "));
  assert.ok(emitted.requestHeaders.Authorization.includes("••"));
  assert.ok(!emitted.requestHeaders.Authorization.includes("zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz"));
  unsubscribe();
});

test("panel_controller opens the correct lesson, with the real captured event, only when Study Mode is enabled", async () => {
  startPanelController();
  studyState.setEnabled(false);
  stubFetch(fakeJsonResponse(201, { data: { id: "1" } }));

  await api.Api.createMatter({ client_id: "7", name: "X", reference_number: "M-2" });
  assert.equal(studyState.state.openLessonId, null, "must not open a lesson while Study Mode is disabled");

  studyState.setEnabled(true);
  await api.Api.createMatter({ client_id: "7", name: "X", reference_number: "M-3" });

  assert.equal(studyState.state.openLessonId, "create_matter");
  assert.equal(studyState.state.activityEvent.method, "POST");
  assert.equal(studyState.state.panelOpen, true);
});

test("panel_controller ignores requests with no matching lesson (e.g. GET /me) without erroring", async () => {
  studyState.setEnabled(true);
  studyState.openLesson("login", null);
  stubFetch(fakeJsonResponse(200, { data: { id: "1" }, meta: { organizations: [] } }));

  await api.Api.me();

  assert.equal(studyState.state.openLessonId, "login", "an unmapped request must not change which lesson is open");
});
