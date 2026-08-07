// Session state: token, current user, organizations, selected org.
// Persisted to localStorage so a page refresh doesn't lose the session
// mid-demo. A 15-minute access token with no refresh endpoint means the
// real source of truth for "is this session still valid" is always the
// next API call's response, not anything we can check locally -- see
// api.js's global 401 handling.
const STORAGE_KEY = "matterdocs.session";

const listeners = new Set();

function emit(event, payload) {
  for (const fn of listeners) fn(event, payload);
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

function persist() {
  if (state.token) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } else {
    localStorage.removeItem(STORAGE_KEY);
  }
}

const saved = load();

export const state = {
  token: saved?.token ?? null,
  user: saved?.user ?? null,
  organizations: saved?.organizations ?? [],
  selectedOrgId: saved?.selectedOrgId ?? null,
};

export function currentOrg() {
  return state.organizations.find((org) => org.id === state.selectedOrgId) ?? null;
}

export function currentOrgRole() {
  return currentOrg()?.role ?? null;
}

export function isAssistant() {
  return currentOrgRole() === "assistant";
}

export function isOrgAdmin() {
  return currentOrgRole() === "admin";
}

export function setSession({ token, user }) {
  state.token = token;
  state.user = user;
  persist();
  emit("session-changed");
}

export function setOrganizations(organizations) {
  state.organizations = organizations;
  persist();
  emit("organizations-changed");
}

export function selectOrg(orgId) {
  state.selectedOrgId = orgId;
  persist();
  emit("org-selected");
}

export function clearSession() {
  state.token = null;
  state.user = null;
  state.organizations = [];
  state.selectedOrgId = null;
  persist();
  emit("session-cleared");
}
