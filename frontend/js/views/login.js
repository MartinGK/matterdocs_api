import { Api, describeError } from "../api.js";
import { setSession, setOrganizations, selectOrg, clearSession, state } from "../state.js";
import { navigate } from "../router.js";
import { toast } from "../components/toast.js";
import { applyFieldErrors, showFormBanner } from "../components/form_errors.js";

const SEEDED = [
  { email: "admin@harborview.example", role: "admin" },
  { email: "lawyer1@harborview.example", role: "lawyer" },
  { email: "lawyer2@harborview.example", role: "lawyer" },
  { email: "assistant@harborview.example", role: "assistant" },
];
const SEEDED_PASSWORD = "password123";

export function render(container, params, query) {
  let mode = "login"; // or "register"

  container.innerHTML = `
    <div class="auth-wrap stack">
      ${query?.get("reason") === "expired" ? `<div class="form-banner">Your session expired. Please log in again.</div>` : ""}
      <div class="card">
        <div class="auth-toggle">
          <button type="button" class="btn" data-mode="login">Log in</button>
          <button type="button" class="btn" data-mode="register">Register</button>
        </div>
        <div data-role="form-host"></div>
      </div>
      <div class="card seed-creds">
        <h3>Seeded dev accounts</h3>
        <p class="muted small">This API has no self-service way to join an organization. Use one of these to see the full app.</p>
        <table>
          <tbody>
            ${SEEDED.map(
              (u) => `
              <tr>
                <td>${u.email}</td>
                <td class="muted">${u.role}</td>
                <td><button type="button" class="btn btn-sm" data-fill="${u.email}">Use</button></td>
              </tr>`
            ).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  const formHost = container.querySelector('[data-role="form-host"]');
  const toggleButtons = container.querySelectorAll(".auth-toggle button");

  function setMode(next) {
    mode = next;
    toggleButtons.forEach((b) => b.classList.toggle("btn-primary", b.dataset.mode === mode));
    renderForm();
  }

  toggleButtons.forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));

  container.querySelectorAll("[data-fill]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setMode("login");
      formHost.querySelector('[name="email"]').value = btn.dataset.fill;
      formHost.querySelector('[name="password"]').value = SEEDED_PASSWORD;
    });
  });

  function renderForm() {
    formHost.innerHTML =
      mode === "login"
        ? `
        <form data-role="login-form">
          <div class="form-group"><label>Email</label><input type="email" name="email" required /></div>
          <div class="form-group"><label>Password</label><input type="password" name="password" required /></div>
          <button type="submit" class="btn btn-primary">Log in</button>
        </form>`
        : `
        <form data-role="register-form">
          <div class="grid-2">
            <div class="form-group"><label>First name</label><input type="text" name="first_name" required /></div>
            <div class="form-group"><label>Last name</label><input type="text" name="last_name" required /></div>
          </div>
          <div class="form-group"><label>Email</label><input type="email" name="email" required /></div>
          <div class="form-group"><label>Password</label><input type="password" name="password" minlength="8" required /></div>
          <div class="form-group"><label>Confirm password</label><input type="password" name="password_confirmation" minlength="8" required /></div>
          <button type="submit" class="btn btn-primary">Register</button>
        </form>`;

    formHost.querySelector("form").addEventListener("submit", onSubmit);
  }

  async function onSubmit(e) {
    e.preventDefault();
    const form = e.target;
    const fd = Object.fromEntries(new FormData(form).entries());

    try {
      const { data, meta } =
        mode === "login" ? await Api.login(fd.email, fd.password) : await Api.register(fd);

      setSession({ token: meta.access_token, user: { id: data.id, ...data.attributes } });
      await afterAuth();
    } catch (err) {
      if (err.handled) return;
      if (err.code === "validation_error" && err.details) {
        applyFieldErrors(form, err.details);
      } else {
        showFormBanner(form, describeError(err));
      }
    }
  }

  async function afterAuth() {
    try {
      const { data, meta } = await Api.me();
      setSession({ token: state.token, user: { id: data.id, ...data.attributes } });
      setOrganizations(meta.organizations);

      if (meta.organizations.length === 0) {
        renderNoOrg();
      } else if (meta.organizations.length === 1) {
        selectOrg(meta.organizations[0].id);
        // Full reload (not just navigate()): the shell header/nav is only
        // rendered once at app boot from whatever session state existed
        // at that point, which was "logged out" a moment ago. Reloading
        // re-runs app.js against the now-populated session, the same way
        // it would on any other fresh page load with a valid session.
        window.location.hash = "#/clients";
        window.location.reload();
      } else {
        renderOrgPicker(meta.organizations);
      }
    } catch (err) {
      if (!err.handled) toast.error(describeError(err));
    }
  }

  function renderNoOrg() {
    container.innerHTML = `
      <div class="auth-wrap stack">
        <div class="card">
          <h2>You're logged in as ${state.user?.email ?? ""}</h2>
          <p class="muted">This account doesn't belong to any organization yet, so there's nothing else to do here
          -- registration only creates an account; joining an organization has to happen out-of-band (there's no
          self-service "create org" or "invite user" endpoint in this API). Use one of the seeded accounts below
          to see the rest of the app, or log out and try another account.</p>
          <button type="button" class="btn" data-role="logout">Log out</button>
        </div>
        <div class="card seed-creds">
          <h3>Seeded dev accounts</h3>
          <table>
            <tbody>
              ${SEEDED.map(
                (u) => `
                <tr>
                  <td>${u.email}</td>
                  <td class="muted">${u.role}</td>
                  <td><button type="button" class="btn btn-sm" data-fill="${u.email}">Use</button></td>
                </tr>`
              ).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
    container.querySelector('[data-role="logout"]').addEventListener("click", () => {
      clearSession();
      window.location.hash = "#/login";
      window.location.reload();
    });
    container.querySelectorAll("[data-fill]").forEach((btn) => {
      btn.addEventListener("click", () => {
        clearSession();
        window.location.hash = "#/login";
        window.location.reload();
      });
    });
  }

  function renderOrgPicker(organizations) {
    container.innerHTML = `
      <div class="auth-wrap">
        <div class="card">
          <h2>Choose an organization</h2>
          <p class="muted">${state.user?.email ?? ""} belongs to more than one organization.</p>
          <div class="form-group">
            <select data-role="org-select">
              ${organizations.map((o) => `<option value="${o.id}">${o.name} (${o.role})</option>`).join("")}
            </select>
          </div>
          <button type="button" class="btn btn-primary" data-role="continue">Continue</button>
        </div>
      </div>
    `;
    container.querySelector('[data-role="continue"]').addEventListener("click", () => {
      const id = container.querySelector('[data-role="org-select"]').value;
      selectOrg(id);
      navigate("#/clients");
      window.location.reload();
    });
  }

  setMode("login");
}
