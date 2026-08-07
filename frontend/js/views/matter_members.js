import { Api, describeError } from "../api.js";
import { escapeHtml, formatDate } from "../format.js";
import { toast } from "../components/toast.js";
import { applyFieldErrors, showFormBanner } from "../components/form_errors.js";

// Only owners (or org admins) can add/edit/remove members -- enforced
// server-side; this view shows the controls to everyone with matter
// access and surfaces a clear toast if the server rejects the action, per
// the app's overall approach of not duplicating role logic client-side.
export function render(container, matterId) {
  container.innerHTML = `
    <form class="card mb" data-role="add-form">
      <h3>Add a member</h3>
      <div class="grid-2">
        <div class="form-group"><label>User ID</label><input type="text" name="user_id" required /></div>
        <div class="form-group">
          <label>Role</label>
          <select name="role">
            <option value="viewer">Viewer</option>
            <option value="editor">Editor</option>
            <option value="owner">Owner</option>
          </select>
        </div>
      </div>
      <button type="submit" class="btn btn-primary btn-sm">Add member</button>
    </form>
    <div data-role="table"></div>
  `;

  const addForm = container.querySelector('[data-role="add-form"]');
  const tableHost = container.querySelector('[data-role="table"]');

  addForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = Object.fromEntries(new FormData(addForm).entries());
    try {
      await Api.addMatterMember(matterId, payload);
      toast.success("Member added");
      addForm.reset();
      load();
    } catch (err) {
      if (err.handled) return;
      if (err.code === "validation_error" && err.details) {
        applyFieldErrors(addForm, err.details);
      } else {
        showFormBanner(addForm, describeError(err));
      }
    }
  });

  async function load() {
    tableHost.innerHTML = `<p class="muted">Loading…</p>`;
    try {
      const { data } = await Api.listMatterMembers(matterId);
      renderTable(data);
    } catch (err) {
      if (err.handled) return;
      tableHost.innerHTML = "";
      toast.error(describeError(err));
    }
  }

  function renderTable(members) {
    if (!members.length) {
      tableHost.innerHTML = `<div class="table-empty">No members yet.</div>`;
      return;
    }

    tableHost.innerHTML = `
      <table class="table">
        <thead><tr><th>User</th><th>Role</th><th>Since</th><th></th></tr></thead>
        <tbody>
          ${members
            .map(
              (m) => `
            <tr>
              <td>${escapeHtml(m.attributes.user_full_name)}<br /><span class="muted small">${escapeHtml(m.attributes.user_email)}</span></td>
              <td>
                <select data-role-select="${m.id}">
                  ${["viewer", "editor", "owner"]
                    .map((r) => `<option value="${r}" ${m.attributes.role === r ? "selected" : ""}>${r}</option>`)
                    .join("")}
                </select>
              </td>
              <td class="muted">${formatDate(m.attributes.created_at)}</td>
              <td>
                <button type="button" class="btn btn-sm" data-save="${m.id}">Save</button>
                <button type="button" class="btn btn-sm btn-danger" data-remove="${m.id}">Remove</button>
              </td>
            </tr>`
            )
            .join("")}
        </tbody>
      </table>
    `;

    tableHost.querySelectorAll("[data-save]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.save;
        const role = tableHost.querySelector(`[data-role-select="${id}"]`).value;
        try {
          await Api.updateMatterMember(matterId, id, { role });
          toast.success("Role updated");
          load();
        } catch (err) {
          if (!err.handled) toast.error(describeError(err));
        }
      });
    });

    tableHost.querySelectorAll("[data-remove]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await Api.removeMatterMember(matterId, btn.dataset.remove);
          toast.success("Member removed");
          load();
        } catch (err) {
          if (!err.handled) toast.error(describeError(err));
        }
      });
    });
  }

  load();
}
