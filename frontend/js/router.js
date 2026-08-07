import { state } from "./state.js";

const routes = [];
let mountEl = null;
let onGuardFail = null; // (reason) => void, set by app.js
let currentDestroy = null;

// pattern like "/matters/:id" -> { regex, keys }
function compile(pattern) {
  const keys = [];
  const regex = new RegExp(
    "^" +
      pattern
        .split("/")
        .map((segment) => {
          if (segment.startsWith(":")) {
            keys.push(segment.slice(1));
            return "([^/]+)";
          }
          return segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        })
        .join("/") +
      "$"
  );
  return { regex, keys };
}

export function register(pattern, view, { requiresAuth = true, requiresOrg = true } = {}) {
  routes.push({ pattern, view, requiresAuth, requiresOrg, ...compile(pattern) });
}

export function mount(el, { onGuard } = {}) {
  mountEl = el;
  onGuardFail = onGuard;
  window.addEventListener("hashchange", render);
}

export function navigate(hash) {
  location.hash = hash;
}

function currentPathAndQuery() {
  const hash = location.hash.replace(/^#/, "");
  const [path, queryString = ""] = hash.split("?");
  return { path: path === "" ? "/" : path, query: new URLSearchParams(queryString) };
}

export function render() {
  const { path, query } = currentPathAndQuery();

  for (const route of routes) {
    const match = path.match(route.regex);
    if (!match) continue;

    if (route.requiresAuth && !state.token) {
      onGuardFail?.("auth");
      return;
    }
    if (route.requiresOrg && !state.selectedOrgId) {
      onGuardFail?.("org");
      return;
    }

    const params = {};
    route.keys.forEach((key, i) => (params[key] = match[i + 1]));

    if (typeof currentDestroy === "function") currentDestroy();
    // Give each view its own disposable wrapper rather than writing into
    // mountEl directly: a view's in-flight async load() can still resolve
    // after navigation and try to write into the container it closed over.
    // Once that container is a detached node (replaced here), such a stale
    // write is inert instead of clobbering whatever the new view rendered
    // -- confirmed by an automated test that navigated away mid-restore
    // and found the next screen's DOM wiped out moments later.
    const viewEl = document.createElement("div");
    mountEl.replaceChildren(viewEl);
    currentDestroy = route.view.render(viewEl, params, query) || null;
    highlightNav(path);
    return;
  }

  const viewEl = document.createElement("div");
  mountEl.replaceChildren(viewEl);
  import("./views/not_found.js").then((mod) => mod.render(viewEl));
}

function highlightNav(path) {
  document.querySelectorAll("#shell-nav a").forEach((a) => {
    const target = a.getAttribute("href")?.replace(/^#/, "");
    a.classList.toggle("active", target && path.startsWith(target));
  });
}
