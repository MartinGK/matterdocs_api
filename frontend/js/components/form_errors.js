// Maps a validation_error's `details` object (e.g. {"name":["can't be
// blank"]}) onto the matching <input name="name"> in a form, and clears
// any previously-shown errors first so stale messages don't linger.
export function applyFieldErrors(formEl, details) {
  clearFieldErrors(formEl);
  if (!details) return;

  for (const [field, messages] of Object.entries(details)) {
    const input = formEl.querySelector(`[name="${field}"]`);
    if (!input) continue;

    const group = input.closest(".form-group") || input.parentElement;
    group.classList.add("field-error");

    const small = document.createElement("small");
    small.className = "error-text";
    small.textContent = Array.isArray(messages) ? messages.join(", ") : String(messages);
    group.appendChild(small);
  }
}

export function clearFieldErrors(formEl) {
  formEl.querySelectorAll(".field-error").forEach((group) => group.classList.remove("field-error"));
  formEl.querySelectorAll(".error-text").forEach((el) => el.remove());
}

export function showFormBanner(formEl, message) {
  removeFormBanner(formEl);
  const banner = document.createElement("div");
  banner.className = "form-banner";
  banner.textContent = message;
  formEl.prepend(banner);
}

export function removeFormBanner(formEl) {
  formEl.querySelector(".form-banner")?.remove();
}
