import { test } from "node:test";
import assert from "node:assert/strict";
import { redactBearerToken, redactHeaders, redactBody } from "../js/study/redact.js";

test("redactBearerToken shortens a JWT to a first-few/last-few format", () => {
  const token =
    "Bearer eyJhbGciOiJIUzI1NiJ9.eyJ1c2VyX2lkIjo3fQ.abcdefghijklmnopqrstuvwx7K2";
  const redacted = redactBearerToken(token);

  assert.match(redacted, /^Bearer eyJhbGciOi.*x7K2$/);
  assert.ok(redacted.includes("••"));
  assert.ok(!redacted.includes("eyJ1c2VyX2lkIjo3fQ"), "must not leak the token's middle/payload section");
});

test("redactBearerToken leaves short/malformed values alone rather than crashing", () => {
  assert.equal(redactBearerToken("not-a-bearer-header"), "not-a-bearer-header");
  assert.equal(redactBearerToken(undefined), undefined);
});

test("redactHeaders only touches the Authorization header, case-insensitively", () => {
  const out = redactHeaders({
    Authorization: "Bearer aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "X-Organization-Id": "42",
    "Content-Type": "application/json",
  });

  assert.equal(out["X-Organization-Id"], "42");
  assert.equal(out["Content-Type"], "application/json");
  assert.notEqual(out.Authorization, "Bearer aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
  assert.ok(out.Authorization.includes("••"));
});

test("redactBody masks password and password_confirmation at any nesting depth", () => {
  const out = redactBody({
    user: { email: "a@example.com", password: "supersecret1", password_confirmation: "supersecret1" },
  });

  assert.equal(out.user.email, "a@example.com");
  assert.equal(out.user.password, "••••••••");
  assert.equal(out.user.password_confirmation, "••••••••");
});

test("redactBody leaves non-sensitive fields, non-object bodies, and null/undefined untouched", () => {
  assert.deepEqual(redactBody({ name: "Client A", reference_number: "C-1" }), {
    name: "Client A",
    reference_number: "C-1",
  });
  assert.equal(redactBody(null), null);
  assert.equal(redactBody(undefined), undefined);
  assert.equal(redactBody("[multipart form data]"), "[multipart form data]");
});
