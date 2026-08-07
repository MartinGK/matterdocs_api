import { escapeHtml } from "../../format.js";

const TYPE_LABELS = {
  route: "Route",
  controller: "Controller",
  middleware: "Middleware",
  policy: "Policy",
  policy_scope: "Policy scope",
  service: "Service",
  transaction: "Transaction",
  lock: "Lock",
  domain_rule: "Domain rule",
  model: "Model",
  constraint: "DB constraint",
  storage: "Storage",
  query: "Query",
  pagination: "Pagination",
  job: "Job",
  side_effect: "Side effect",
  serializer: "Serializer",
  response: "Response",
  client: "Frontend",
  params: "Params",
  validation: "Validation",
};

export function renderFlowStep(step, index) {
  const typeLabel = TYPE_LABELS[step.type] ?? step.type;
  return `
    <li class="flow-step flow-step-${escapeHtml(step.type)}" data-flow-index="${index}">
      <span class="flow-step-index">${index + 1}</span>
      <div class="flow-step-body">
        <div class="flow-step-head">
          <span class="flow-step-type">${escapeHtml(typeLabel)}</span>
          ${step.file ? `<code class="flow-step-file" data-role="file-path" title="Click to copy">${escapeHtml(step.file)}</code>` : ""}
        </div>
        <p class="flow-step-label">${escapeHtml(step.label)}</p>
      </div>
    </li>
  `;
}
