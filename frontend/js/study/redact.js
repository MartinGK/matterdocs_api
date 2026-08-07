// Pure functions, no DOM/fetch -- kept separate so they're trivially unit
// testable (see frontend/test/study_redact.test.js) and so api.js has a
// single, auditable place it delegates to before an event ever reaches the
// Study Panel. Nothing downstream of these functions should ever need to
// redact anything a second time.

const SENSITIVE_BODY_KEYS = new Set(["password", "password_confirmation"]);

// "Bearer eyJhbGciOi....x7K2" -- first few and last few characters only,
// matching the redacted-JWT format documented for Study Mode. Never
// returns enough of the token to reconstruct or replay it.
export function redactBearerToken(value) {
  if (typeof value !== "string") return value;
  const match = value.match(/^Bearer\s+(.+)$/i);
  if (!match) return value;

  const token = match[1];
  if (token.length <= 20) return "Bearer ••••••••";
  return `Bearer ${token.slice(0, 10)}...••••••...${token.slice(-4)}`;
}

export function redactHeaders(headers = {}) {
  const out = {};
  for (const [key, value] of Object.entries(headers)) {
    out[key] = key.toLowerCase() === "authorization" ? redactBearerToken(value) : value;
  }
  return out;
}

// Multipart bodies are never JSON-serializable objects in this app (see
// api.js's isMultipart path) -- they're represented as a placeholder
// string before this function ever sees them, so there's nothing here
// that walks a FormData instance.
export function redactBody(body) {
  if (body == null || typeof body !== "object") return body;

  const out = Array.isArray(body) ? [] : {};
  for (const [key, value] of Object.entries(body)) {
    if (SENSITIVE_BODY_KEYS.has(key)) {
      out[key] = "••••••••";
    } else if (value && typeof value === "object") {
      out[key] = redactBody(value);
    } else {
      out[key] = value;
    }
  }
  return out;
}
