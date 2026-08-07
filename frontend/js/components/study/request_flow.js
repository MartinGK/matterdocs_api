import { escapeHtml } from "../../format.js";
import { renderFlowStep } from "./flow_step.js";

// The generic Rails request lifecycle, always shown in full -- individual
// lessons only ever light up a subset of it, which is the point: seeing
// what *didn't* run (e.g. no Active Job for a simple client read) is as
// informative as seeing what did.
const GENERIC_LAYERS = [
  { key: "client", label: "Frontend action" },
  { key: "http", label: "HTTP client" },
  { key: "route", label: "Rails router" },
  { key: "controller", label: "Controller" },
  { key: "middleware", label: "Authentication / Current organization" },
  { key: "policy", label: "Pundit policy" },
  { key: "service", label: "Service object" },
  { key: "model", label: "Active Record models" },
  { key: "job", label: "Active Job" },
  { key: "side_effect", label: "Audit event" },
  { key: "serializer", label: "Serializer" },
  { key: "response", label: "HTTP response" },
];

const TYPE_TO_LAYER = {
  client: "client",
  route: "route",
  controller: "controller",
  middleware: "middleware",
  policy: "policy",
  policy_scope: "policy",
  service: "service",
  transaction: "model",
  lock: "model",
  domain_rule: "model",
  model: "model",
  constraint: "model",
  storage: "model",
  query: "model",
  pagination: "model",
  params: "controller",
  validation: "model",
  job: "job",
  side_effect: "side_effect",
  serializer: "serializer",
  response: "response",
};

function activeLayerKeys(steps) {
  return new Set(steps.map((step) => TYPE_TO_LAYER[step.type]).filter(Boolean));
}

function renderLifecycleStrip(steps) {
  const active = activeLayerKeys(steps);
  return `
    <ol class="lifecycle-strip" aria-label="Rails request lifecycle -- highlighted layers were involved in this request">
      ${GENERIC_LAYERS.map(
        (layer) => `
        <li class="lifecycle-node ${active.has(layer.key) ? "lifecycle-node-active" : "lifecycle-node-inactive"}">
          ${escapeHtml(layer.label)}
        </li>`
      ).join('<li class="lifecycle-arrow" aria-hidden="true">&darr;</li>')}
    </ol>
  `;
}

// `steps` is either the live backend study_trace (real, request-specific)
// or the lesson's own static `flow` fallback -- both share the same shape,
// see lessons/index.js's shape comment.
export function renderRequestFlow(steps, { source } = {}) {
  return `
    <div class="study-request-flow">
      ${renderLifecycleStrip(steps)}
      ${source ? `<p class="muted small">${escapeHtml(source)}</p>` : ""}
      <ol class="flow-step-list">
        ${steps.map((step, i) => renderFlowStep(step, i)).join("")}
      </ol>
    </div>
  `;
}
