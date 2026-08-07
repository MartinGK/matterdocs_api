export function render(container) {
  container.innerHTML = `
    <div class="card">
      <h1>Not found</h1>
      <p class="muted">Nothing here. <a href="#/clients">Go to clients</a>.</p>
    </div>
  `;
}
