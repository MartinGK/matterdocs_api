// Maps a real API call (method + path, exactly as api.js's request()
// builds it -- see its BASE_URL-relative `path` argument) to the lesson it
// teaches. This is what lets Study Mode "just work" for any endpoint api.js
// calls, rather than every view having to know it should open a panel.
//
// Pure data + a lookup function, no DOM -- unit tested directly in
// frontend/test/study_registry.test.js.
const ROUTES = [
  { method: "POST", pattern: /^\/auth\/login$/, lessonId: "login" },
  { method: "POST", pattern: /^\/clients$/, lessonId: "create_client" },
  { method: "POST", pattern: /^\/matters$/, lessonId: "create_matter" },
  { method: "POST", pattern: /^\/matters\/[^/]+\/members$/, lessonId: "add_matter_member" },
  { method: "POST", pattern: /^\/matters\/[^/]+\/documents$/, lessonId: "upload_document" },
  { method: "POST", pattern: /^\/documents\/[^/]+\/versions$/, lessonId: "create_document_version" },
  { method: "GET", pattern: /^\/documents\/search(\?.*)?$/, lessonId: "search_documents" },
  { method: "GET", pattern: /^\/document_versions\/[^/]+\/download$/, lessonId: "download_document" },
  { method: "POST", pattern: /^\/documents\/[^/]+\/check_out$/, lessonId: "checkout_checkin" },
  { method: "DELETE", pattern: /^\/documents\/[^/]+\/check_out$/, lessonId: "checkout_checkin" },
];

export function lessonIdForRequest(method, path) {
  const route = ROUTES.find((r) => r.method === method && r.pattern.test(path));
  return route?.lessonId ?? null;
}

// Organization selection has no single dedicated endpoint -- it's a
// client-side header decision layered on top of GET /me -- so it's
// triggered explicitly from state.js's "org-selected" event instead of
// this table. See study/panel_controller.js.
export const ORG_SELECTION_LESSON_ID = "organization_selection";
