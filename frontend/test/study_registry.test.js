import { test } from "node:test";
import assert from "node:assert/strict";
import { lessonIdForRequest, ORG_SELECTION_LESSON_ID } from "../js/study/registry.js";

test("maps every real endpoint api.js calls to the correct lesson id", () => {
  assert.equal(lessonIdForRequest("POST", "/auth/login"), "login");
  assert.equal(lessonIdForRequest("POST", "/clients"), "create_client");
  assert.equal(lessonIdForRequest("POST", "/matters"), "create_matter");
  assert.equal(lessonIdForRequest("POST", "/matters/42/members"), "add_matter_member");
  assert.equal(lessonIdForRequest("POST", "/matters/42/documents"), "upload_document");
  assert.equal(lessonIdForRequest("POST", "/documents/7/versions"), "create_document_version");
  assert.equal(lessonIdForRequest("GET", "/documents/search"), "search_documents");
  assert.equal(lessonIdForRequest("GET", "/document_versions/9/download"), "download_document");
  assert.equal(lessonIdForRequest("POST", "/documents/7/check_out"), "checkout_checkin");
  assert.equal(lessonIdForRequest("DELETE", "/documents/7/check_out"), "checkout_checkin");
});

test("returns null for unmapped or malformed requests, never throws", () => {
  assert.equal(lessonIdForRequest("GET", "/me"), null);
  assert.equal(lessonIdForRequest("PATCH", "/clients/1"), null);
  assert.equal(lessonIdForRequest("POST", "/matters"), "create_matter");
  assert.equal(lessonIdForRequest("POST", "/matters/"), null, "a route pattern's [^/]+ segment must not match empty");
});

test("method matters -- the same path with a different verb doesn't collide", () => {
  assert.equal(lessonIdForRequest("GET", "/matters/42/members"), null);
});

test("organization selection has its own, non-route-driven lesson id", () => {
  assert.equal(ORG_SELECTION_LESSON_ID, "organization_selection");
});
