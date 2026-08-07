import { escapeHtml } from "../../format.js";

function jsonBlock(value) {
  if (value == null) return "";
  return `<pre class="study-code">${escapeHtml(JSON.stringify(value, null, 2))}</pre>`;
}

// `lesson.request` is always-available static reference data (method,
// endpoint, documented parameters/headers). `activityEvent` is the real,
// redacted request/response captured by api.js for the action that
// actually opened this lesson -- absent when the lesson was opened by
// browsing rather than triggered live (see study/panel_controller.js).
export function renderRequestSummary(lesson, activityEvent) {
  const { request } = lesson;
  const live = activityEvent && !activityEvent.context; // org-selection's synthetic event carries `context` instead

  return `
    <div class="study-request-summary">
      <div class="study-request-line">
        <span class="http-method http-method-${(live ? activityEvent.method : request.method).toLowerCase()}">${escapeHtml(live ? activityEvent.method : request.method)}</span>
        <code>${escapeHtml(request.endpoint)}</code>
        ${live ? `<span class="badge ${activityEvent.status < 400 ? "badge-active" : "badge-checked-out"}">HTTP ${activityEvent.status}</span>` : `<span class="muted small">reference -- open a real action to see a live request</span>`}
      </div>

      ${request.parameters?.length ? `<div class="study-field"><h4>Parameters</h4><p class="muted small">${request.parameters.map(escapeHtml).join(", ")}</p></div>` : ""}
      ${request.headers?.length ? `<div class="study-field"><h4>Required headers</h4><p class="muted small">${request.headers.map(escapeHtml).join(", ")}</p></div>` : ""}

      ${
        live
          ? `
        <div class="study-field">
          <h4>Request headers <span class="muted small">(redacted)</span></h4>
          ${jsonBlock(activityEvent.requestHeaders)}
        </div>
        ${
          activityEvent.requestBody !== undefined
            ? `<div class="study-field"><h4>Request body <span class="muted small">(redacted)</span></h4>${
                typeof activityEvent.requestBody === "string"
                  ? `<pre class="study-code">${escapeHtml(activityEvent.requestBody)}</pre>`
                  : jsonBlock(activityEvent.requestBody)
              }</div>`
            : ""
        }
        <div class="study-field">
          <h4>Response</h4>
          ${jsonBlock(activityEvent.responseBody)}
        </div>
        <div class="study-field">
          <p class="muted small">Captured ${escapeHtml(activityEvent.timestamp)} &middot; ${activityEvent.durationMs}ms</p>
        </div>
      `
          : ""
      }
    </div>
  `;
}
