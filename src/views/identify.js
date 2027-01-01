import { escapeHtml, initials, normalizeText, statusLabel } from '../utils.js';
import { linkEmailToPerson } from '../data/index.js';

export function renderIdentify({ root, graph, session, appName, onLinked }) {
  const people = [...graph.people.values()].sort((a, b) => {
    const aUnnamed = !a.displayName;
    const bUnnamed = !b.displayName;
    if (aUnnamed !== bUnnamed) return aUnnamed ? 1 : -1;
    return a.fullName.localeCompare(b.fullName, 'pt-BR', { sensitivity: 'base' });
  });

  const email = session?.user?.email ?? '';

  root.innerHTML = `
    <main class="login-page">
      <div class="login-card identify-card">
        <p class="eyebrow">Primeiro acesso</p>
        <h1>Quem é você?</h1>
        <p class="login-lede">Antes de usar o ${escapeHtml(appName)}, selecione o seu nome na árvore. Isso vincula sua conta (${escapeHtml(email)}) ao seu perfil.</p>

        <label class="field">
          <span>Buscar seu nome</span>
          <input id="identify-search" type="search" placeholder="Digite seu nome..." autocomplete="off" />
        </label>

        <div class="identify-list" id="identify-list">
          ${people.map((person) => `
            <button type="button" class="identify-item" data-person-id="${escapeHtml(person.id)}" data-search="${escapeHtml(normalizeText([person.fullName, person.nickname, person.id].join(' ')))}">
              <span class="avatar${person.deceased ? ' is-deceased' : ''}${person.photoUrl ? ' has-photo' : ''}" aria-hidden="true">${person.photoUrl ? `<img src="${escapeHtml(person.photoUrl)}" alt="" loading="lazy" />` : escapeHtml(initials(person))}</span>
              <span class="identify-item-body">
                <span class="person-row-name">${escapeHtml(person.fullName)}</span>
                <span class="person-card-role">${escapeHtml(statusLabel(person))}</span>
              </span>
            </button>
          `).join('')}
        </div>

        <p class="form-error" id="identify-error" role="alert" aria-live="polite"></p>
        <p class="demo-note">Não encontrou seu nome? Peça para alguém da família adicionar você na árvore e depois volte aqui.</p>
      </div>
    </main>
  `;

  const search = root.querySelector('#identify-search');
  const list = root.querySelector('#identify-list');
  const errorBox = root.querySelector('#identify-error');
  const items = [...root.querySelectorAll('[data-person-id]')];

  search?.addEventListener('input', () => {
    const q = normalizeText(search.value);
    for (const item of items) {
      const match = !q || (item.dataset.search || '').includes(q);
      item.hidden = !match;
    }
  });

  list?.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-person-id]');
    if (!btn) return;
    const personId = btn.dataset.personId;
    if (!personId) return;

    const person = graph.people.get(personId);
    const ok = window.confirm(`Confirmar: você é "${person?.fullName || personId}"?`);
    if (!ok) return;

    errorBox.textContent = '';
    btn.disabled = true;
    btn.classList.add('is-selected');

    try {
      await linkEmailToPerson(personId, email);
      onLinked(personId);
    } catch (err) {
      errorBox.textContent = err?.message || 'Não foi possível vincular sua conta.';
      btn.disabled = false;
      btn.classList.remove('is-selected');
    }
  });
}
