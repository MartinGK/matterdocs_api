// Renders page controls from a list endpoint's `meta` object
// ({page, pages, count, limit}) into `container`, calling `onChange(page)`
// when the user moves. No-ops (renders nothing) if there's only one page.
export function renderPagination(container, meta, onChange) {
  container.innerHTML = "";
  if (!meta || meta.pages <= 1) return;

  const wrap = document.createElement("div");
  wrap.className = "pagination";

  const info = document.createElement("span");
  info.className = "muted";
  info.textContent = `Page ${meta.page} of ${meta.pages} (${meta.count} total)`;

  const prev = document.createElement("button");
  prev.className = "btn btn-sm";
  prev.textContent = "Previous";
  prev.disabled = meta.page <= 1;
  prev.addEventListener("click", () => onChange(meta.page - 1));

  const next = document.createElement("button");
  next.className = "btn btn-sm";
  next.textContent = "Next";
  next.disabled = meta.page >= meta.pages;
  next.addEventListener("click", () => onChange(meta.page + 1));

  wrap.append(prev, info, next);
  container.appendChild(wrap);
}
