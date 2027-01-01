import { APP_NAME } from '../config.js';
import {
  escapeHtml,
  initials,
  normalizeText,
  pluralize,
  statusLabel,
} from '../utils.js';

function letterFor(person) {
  if (!person.displayName) return '#';

  const first = normalizeText(person.displayName).charAt(0).toUpperCase();
  return /[A-Z]/.test(first) ? first : '#';
}

function groupByLetter(people) {
  const groups = new Map();

  for (const person of people) {
    const letter = letterFor(person);
    if (!groups.has(letter)) groups.set(letter, []);
    groups.get(letter).push(person);
  }

  return [...groups.entries()].sort(([a], [b]) => {
    if (a === '#') return 1;
    if (b === '#') return -1;
    return a.localeCompare(b, 'pt-BR');
  });
}

function personRow(person) {
  const search = normalizeText(
    [person.fullName, person.nickname, person.marriedName, person.id]
      .filter(Boolean)
      .join(' '),
  );

  const avatarInner = person.photoUrl
    ? `<img src="${escapeHtml(person.photoUrl)}" alt="" loading="lazy" />`
    : escapeHtml(initials(person));

  return `
    <a
      class="person-row"
      href="#/pessoa/${encodeURIComponent(person.id)}"
      data-person-row
      data-search="${escapeHtml(search)}"
    >
      <span class="avatar${person.deceased ? ' is-deceased' : ''}${person.photoUrl ? ' has-photo' : ''}" aria-hidden="true">${avatarInner}</span>
      <span class="person-row-name">${escapeHtml(person.fullName)}</span>
      <span class="status">
        <span class="dot${person.deceased ? '' : ' is-alive'}"></span>${escapeHtml(statusLabel(person))}
      </span>
    </a>
  `;
}

export function getHomeView({ graph, currentPerson }) {
  const people = [...graph.people.values()].sort((a, b) => {
    const aUnnamed = !a.displayName;
    const bUnnamed = !b.displayName;
    if (aUnnamed !== bUnnamed) return aUnnamed ? 1 : -1;
    return a.fullName.localeCompare(b.fullName, 'pt-BR', { sensitivity: 'base' });
  });
  const groups = groupByLetter(people);
  const total = people.length;

  const groupsHtml = groups
    .map(
      ([letter, groupPeople]) => `
        <section class="letter-group" data-letter-group>
          <h2 class="letter" aria-label="${letter === '#' ? 'Pessoas sem nome' : `Nomes com ${escapeHtml(letter)}`}">${escapeHtml(letter)}</h2>
          <div class="people-grid">
            ${groupPeople.map(personRow).join('')}
          </div>
        </section>
      `,
    )
    .join('');

  const youBlock = currentPerson
    ? `
      <section class="you-card" aria-label="Seu perfil">
        <p class="section-label">Você</p>
        <a class="person-card you-card-link" href="#/pessoa/${encodeURIComponent(currentPerson.id)}">
          <span class="avatar${currentPerson.deceased ? ' is-deceased' : ''}${currentPerson.photoUrl ? ' has-photo' : ''}" aria-hidden="true">${
            currentPerson.photoUrl
              ? `<img src="${escapeHtml(currentPerson.photoUrl)}" alt="" loading="lazy" />`
              : escapeHtml(initials(currentPerson))
          }</span>
          <span class="person-card-body">
            <span class="person-card-name">${escapeHtml(currentPerson.fullName)}</span>
            <span class="person-card-role">Seu perfil · ${escapeHtml(statusLabel(currentPerson))}</span>
          </span>
        </a>
      </section>
    `
    : '';

  const html = `
    <section class="home">
      <header class="hero">
        <p class="eyebrow">Arquivo de família</p>
        <h1>${escapeHtml(APP_NAME)}</h1>
        <p class="lede">
          ${pluralize(graph.stats.people, 'pessoa', 'pessoas')} em
          ${pluralize(graph.stats.families, 'família', 'famílias')} e
          ${pluralize(graph.stats.generations, 'geração', 'gerações')}.
          Explore os perfis e siga as relações.
        </p>
      </header>

      ${youBlock}

      <div class="search" role="search">
        <svg class="search-icon" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="7"></circle>
          <path d="m20 20-3.5-3.5"></path>
        </svg>
        <label class="sr-only" for="person-search">Buscar por nome</label>
        <input
          id="person-search"
          type="search"
          placeholder="Buscar por nome..."
          autocomplete="off"
          spellcheck="false"
          aria-describedby="search-count"
        />
        <kbd aria-hidden="true">/</kbd>
      </div>

      <div class="directory-head">
        <p class="result-count" id="search-count" aria-live="polite">
          ${pluralize(total, 'pessoa', 'pessoas')}
        </p>
        <p class="directory-hint">Toque em um nome para abrir o perfil</p>
      </div>

      <div class="directory">
        ${groupsHtml}
      </div>

      <p class="empty-search" id="empty-search" hidden>
        Nenhuma pessoa encontrada.
        <button class="link-button" type="button" id="clear-search">Limpar busca</button>
      </p>
    </section>
  `;

  function mount(root, { signal }) {
    const input = root.querySelector('#person-search');
    const rows = [...root.querySelectorAll('[data-person-row]')];
    const letterGroups = [...root.querySelectorAll('[data-letter-group]')];
    const count = root.querySelector('#search-count');
    const empty = root.querySelector('#empty-search');
    const clear = root.querySelector('#clear-search');
    const totalText = pluralize(total, 'pessoa', 'pessoas');

    function applyFilter() {
      const query = normalizeText(input.value);
      let visible = 0;

      for (const row of rows) {
        const matches = !query || row.dataset.search.includes(query);
        row.hidden = !matches;
        if (matches) visible += 1;
      }

      for (const group of letterGroups) {
        group.hidden = !group.querySelector('[data-person-row]:not([hidden])');
      }

      count.textContent = query
        ? `${visible} ${visible === 1 ? 'resultado' : 'resultados'}`
        : totalText;
      empty.hidden = visible > 0;
    }

    input.addEventListener('input', applyFilter, { signal });
    input.addEventListener('search', applyFilter, { signal });

    input.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Enter' && input.value.trim()) {
          const firstMatch = rows.find((row) => !row.hidden);
          if (firstMatch) {
            event.preventDefault();
            firstMatch.click();
          }
          return;
        }

        if (event.key === 'Escape') {
          input.value = '';
          applyFilter();
          input.blur();
        }
      },
      { signal },
    );

    clear.addEventListener(
      'click',
      () => {
        input.value = '';
        applyFilter();
        input.focus();
      },
      { signal },
    );

    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;

        const target = event.target;
        if (
          target instanceof HTMLElement &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.isContentEditable)
        ) {
          return;
        }

        event.preventDefault();
        input.focus();
      },
      { signal },
    );
  }

  return { html, mount };
}
