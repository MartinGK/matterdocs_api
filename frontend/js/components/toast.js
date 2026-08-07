const HOST_ID = "toast-host";
// Only ever show one toast at a time: a quick run of successful actions
// (create client, create matter, upload a document, upload a version...)
// can otherwise pile up a stack that covers real page content, since each
// one lives for a few seconds -- confirmed by an automated click-through
// test where a "Version uploaded" toast was still on screen, sitting on
// top of a details button, well after the action that triggered it was no
// longer relevant. A capped stack (tried 3) still overlapped on shorter
// pages, so replace-on-new is the fix that actually holds regardless of
// viewport/page height.

export function showToast(message, { type = "info", duration = 5000 } = {}) {
  const host = document.getElementById(HOST_ID);
  if (!host) return;

  host.replaceChildren();

  const el = document.createElement("div");
  el.className = `toast toast-${type}`;
  el.textContent = message;
  el.addEventListener("click", () => el.remove());
  host.appendChild(el);

  setTimeout(() => el.remove(), duration);
}

export const toast = {
  error: (message) => showToast(message, { type: "error" }),
  success: (message) => showToast(message, { type: "success" }),
  info: (message) => showToast(message, { type: "info" }),
};
