import { state, clearSession } from "./state.js";
import { buildQuery } from "./format.js";
import { isEnabled as isStudyModeEnabled } from "./study/state.js";
import { redactHeaders, redactBody } from "./study/redact.js";

// Change this if the API runs somewhere other than localhost:3000 (e.g.
// when this frontend is opened against a different docker-compose host).
const BASE_URL = "http://localhost:3000/api/v1";

const listeners = new Set();
export function onUnauthorized(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// A second, independent pub/sub -- one real event per API call, with
// secrets already redacted (see study/redact.js) before anything downstream
// ever sees it. Kept in api.js itself, right next to where the real
// request/response data lives, rather than reconstructed later from a
// history a view would have to maintain. Only Study Mode subscribes to
// this; nothing here changes if no one does.
const activityListeners = new Set();
export function onApiActivity(fn) {
  activityListeners.add(fn);
  return () => activityListeners.delete(fn);
}

export class ApiError extends Error {
  constructor({ code, message, details, status }) {
    super(message);
    this.code = code;
    this.details = details;
    this.status = status;
  }
}

// The one place that knows about fetch(), headers, and the API's
// {data,meta} / {error:{code,message,details}} envelope. Every endpoint
// helper below goes through this -- nothing else in the app calls fetch()
// directly except Api.downloadVersion, which has to bypass the JSON path
// entirely (see its own comment).
async function request(path, { method = "GET", body, isMultipart = false, auth = true, withOrg = true } = {}) {
  const headers = {};
  if (auth && state.token) headers.Authorization = `Bearer ${state.token}`;
  if (withOrg && state.selectedOrgId) headers["X-Organization-Id"] = state.selectedOrgId;
  const studyModeRequested = isStudyModeEnabled();
  if (studyModeRequested) headers["X-Study-Mode"] = "true";

  let payload = body;
  if (body !== undefined && !isMultipart) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  // For multipart, `body` is already a FormData instance built by the
  // caller -- deliberately no Content-Type header here, so the browser
  // sets the multipart boundary itself. Setting it manually is a classic
  // way to silently break file uploads.

  const startedAt = Date.now();
  const emitActivity = (partial) => {
    if (activityListeners.size === 0) return;
    const event = {
      method,
      path,
      requestHeaders: redactHeaders(headers),
      // FormData bodies (file uploads) aren't meaningfully serializable --
      // and shouldn't be, since they can contain raw file bytes -- so they're
      // represented by a placeholder instead of the real request().body.
      requestBody: isMultipart ? "[multipart form data]" : redactBody(body),
      timestamp: new Date(startedAt).toISOString(),
      durationMs: Date.now() - startedAt,
      ...partial,
    };
    for (const fn of activityListeners) fn(event);
  };

  const response = await fetch(`${BASE_URL}${path}`, { method, headers, body: payload });

  if (response.status === 401) {
    clearSession();
    for (const fn of listeners) fn();
    emitActivity({ status: 401, responseBody: null, studyTrace: null });
    const err = new ApiError({ code: "unauthorized", message: "Session expired", status: 401 });
    err.handled = true;
    throw err;
  }

  if (response.status === 204) {
    emitActivity({ status: 204, responseBody: null, studyTrace: null });
    return { data: null };
  }

  const json = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = json.error || {};
    emitActivity({ status: response.status, responseBody: json, studyTrace: json.study_trace ?? null });
    throw new ApiError({
      code: error.code || "unknown_error",
      message: error.message || "Something went wrong",
      details: error.details,
      status: response.status,
    });
  }

  emitActivity({ status: response.status, responseBody: json, studyTrace: json.study_trace ?? null });
  return json;
}

// Human-facing copy for error codes that aren't field-level validation
// errors (those are rendered inline by components/form_errors.js instead).
const ERROR_COPY = {
  not_found: "That record doesn't exist, or you don't have access to it.",
  forbidden: "You don't have permission to do that.",
  invalid_credentials: "Incorrect email or password.",
  matter_not_open: "This matter is closed or archived, so it can't receive new documents or versions.",
  document_checked_out: "This document is already checked out by someone else.",
  document_not_checked_out: "This document isn't checked out.",
  not_checkout_owner: "Only the person who checked this out (or a matter owner/org admin) can do that.",
  unsupported_file_type: "That file type isn't supported.",
  file_too_large: "That file is larger than the allowed limit.",
  organization_not_selected: "No organization selected.",
  organization_mismatch: "You don't belong to that organization.",
};

export function describeError(err) {
  if (err instanceof ApiError) {
    return ERROR_COPY[err.code] || err.message || "Something went wrong.";
  }
  return err?.message || "Something went wrong.";
}

export const Api = {
  // Auth
  register: (payload) => request("/auth/register", { method: "POST", body: { user: payload }, auth: false, withOrg: false }),
  login: (email, password) => request("/auth/login", { method: "POST", body: { email, password }, auth: false, withOrg: false }),
  me: () => request("/me", { withOrg: false }),
  health: () => request("/health", { auth: false, withOrg: false }),

  // Clients
  listClients: (params) => request(`/clients${buildQuery(params)}`),
  createClient: (payload) => request("/clients", { method: "POST", body: { client: payload } }),
  getClient: (id) => request(`/clients/${id}`),
  updateClient: (id, payload) => request(`/clients/${id}`, { method: "PATCH", body: { client: payload } }),

  // Matters
  listMatters: (params) => request(`/matters${buildQuery(params)}`),
  createMatter: (payload) => request("/matters", { method: "POST", body: { matter: payload } }),
  getMatter: (id) => request(`/matters/${id}`),
  updateMatter: (id, payload) => request(`/matters/${id}`, { method: "PATCH", body: { matter: payload } }),
  closeMatter: (id) => request(`/matters/${id}/close`, { method: "POST" }),
  archiveMatter: (id) => request(`/matters/${id}/archive`, { method: "POST" }),
  matterAuditEvents: (id, params) => request(`/matters/${id}/audit_events${buildQuery(params)}`),

  // Matter members
  listMatterMembers: (matterId) => request(`/matters/${matterId}/members`),
  addMatterMember: (matterId, payload) => request(`/matters/${matterId}/members`, { method: "POST", body: payload }),
  updateMatterMember: (matterId, memberId, payload) =>
    request(`/matters/${matterId}/members/${memberId}`, { method: "PATCH", body: payload }),
  removeMatterMember: (matterId, memberId) =>
    request(`/matters/${matterId}/members/${memberId}`, { method: "DELETE" }),

  // Documents
  listMatterDocuments: (matterId, params) => request(`/matters/${matterId}/documents${buildQuery(params)}`),
  createMatterDocument: (matterId, formData) =>
    request(`/matters/${matterId}/documents`, { method: "POST", body: formData, isMultipart: true }),
  searchDocuments: (params) => request(`/documents/search${buildQuery(params)}`),
  getDocument: (id) => request(`/documents/${id}`),
  updateDocument: (id, payload) => request(`/documents/${id}`, { method: "PATCH", body: { document: payload } }),
  deleteDocument: (id) => request(`/documents/${id}`, { method: "DELETE" }),
  restoreDocument: (id) => request(`/documents/${id}/restore`, { method: "POST" }),
  checkOutDocument: (id) => request(`/documents/${id}/check_out`, { method: "POST" }),
  checkInDocument: (id) => request(`/documents/${id}/check_out`, { method: "DELETE" }),
  documentAuditEvents: (id, params) => request(`/documents/${id}/audit_events${buildQuery(params)}`),

  // Document versions
  listDocumentVersions: (documentId) => request(`/documents/${documentId}/versions`),
  createDocumentVersion: (documentId, formData) =>
    request(`/documents/${documentId}/versions`, { method: "POST", body: formData, isMultipart: true }),
  getDocumentVersion: (id) => request(`/document_versions/${id}`),

  // Streams raw bytes with a Content-Disposition header -- the only
  // endpoint that isn't JSON, so it can't go through request(). Needs
  // its own fetch with the same auth/org headers because a plain
  // <a href> download link can't carry custom headers.
  downloadVersion: async (id) => {
    const headers = {};
    if (state.token) headers.Authorization = `Bearer ${state.token}`;
    if (state.selectedOrgId) headers["X-Organization-Id"] = state.selectedOrgId;

    const response = await fetch(`${BASE_URL}/document_versions/${id}/download`, { headers });
    if (!response.ok) {
      const json = await response.json().catch(() => ({}));
      const error = json.error || {};
      throw new ApiError({
        code: error.code || "unknown_error",
        message: error.message || "Download failed",
        status: response.status,
      });
    }

    const disposition = response.headers.get("Content-Disposition") || "";
    const match = disposition.match(/filename="?([^";]+)"?/);
    const filename = match ? match[1] : `document-version-${id}`;

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  // Audit events (org-wide)
  listAuditEvents: (params) => request(`/audit_events${buildQuery(params)}`),
};
