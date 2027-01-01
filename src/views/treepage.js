import { escapeHtml, normalizeText } from '../utils.js';
import { renderFocusTree } from './tree.js';

export function getTreePageView({ graph, person, currentPerson }) {
  const selected = person || currentPerson || [...graph.people.values()][0] || null;
  const people = [...graph.people.values()].sort((a, b) => {
    const aUnnamed = !a.displayName;
    const bUnnamed = !b.displayName;
    if (aUnnamed !== bUnnamed) return aUnnamed ? 1 : -1;
    return a.fullName.localeCompare(b.fullName, 'pt-BR', { sensitivity: 'base' });
  });

  const options = people.map((p) => {
    const sel = selected && p.id === selected.id ? ' selected' : '';
    return `<option value="${escapeHtml(p.id)}"${sel}>${escapeHtml(p.fullName)}</option>`;
  }).join('');

  const treeHtml = selected
    ? renderFocusTree(graph, selected.id, { radius: 3, compact: false })
    : '<p class="muted">Nenhuma pessoa selecionada.</p>';

  const html = `
    <section class="tree-page">
      <header class="hero">
        <p class="eyebrow">Visualização</p>
        <h1>Árvore da família</h1>
        <p class="lede">Veja as conexões ao redor de uma pessoa: avós, pais, tios, irmãos, cônjuges, filhos, sobrinhos e netos.</p>
      </header>

      <div class="tree-toolbar">
        <label class="field tree-picker">
          <span>Pessoa em foco</span>
          <select id="tree-person-select">
            ${options}
          </select>
        </label>
        <p class="muted tree-hint">Dica: clique em qualquer pessoa na árvore para centralizar nela.</p>
      </div>

      <div class="tree-canvas" id="tree-canvas">
        ${treeHtml}
      </div>
    </section>
  `;

  function mount(root) {
    const select = root.querySelector('#tree-person-select');
    select?.addEventListener('change', () => {
      const id = select.value;
      if (id) window.location.hash = '#/arvore/' + encodeURIComponent(id);
    });
  }

  return { html, mount };
}
