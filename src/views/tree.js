import { escapeHtml, initials, statusLabel } from '../utils.js';

function personLabel(p) {
  return p?.fullName || '—';
}

function uniqPeople(items) {
  const seen = new Set();
  const out = [];
  for (const p of items) {
    if (!p || seen.has(p.id)) continue;
    seen.add(p.id);
    out.push(p);
  }
  return out;
}

export function collectNeighborhood(graph, personId, radius = 3) {
  // radius in "generations/steps": 1 parents/children/siblings/spouses, 2 grandparents/grandchildren/aunts-uncles/nephews-nieces, 3 great-...
  const center = graph.people.get(personId);
  if (!center) return null;

  const parents = graph.parentsOf(personId).map((x) => x.person);
  const spouses = graph.spousesOf(personId).map((x) => ({ ...x.person, _isEx: Boolean(x.isSeparated) || x.isCurrent === false, _familyId: x.familyId }));
  const children = graph.childrenOf(personId).map((x) => x.person);
  const siblings = graph.siblingsOf(personId).map((x) => x.person);

  const grandparents = uniqPeople(parents.flatMap((p) => graph.parentsOf(p.id).map((x) => x.person)));
  const grandchildren = uniqPeople(children.flatMap((c) => graph.childrenOf(c.id).map((x) => x.person)));

  // tios/tias: siblings of parents
  const unclesAunts = uniqPeople(
    parents.flatMap((p) => graph.siblingsOf(p.id).map((x) => x.person))
  );

  // sobrinhos: children of siblings
  const nephewsNieces = uniqPeople(
    siblings.flatMap((s) => graph.childrenOf(s.id).map((x) => x.person))
  );

  // great-grandparents / great-grandchildren for radius >=3
  let greatGrandparents = [];
  let greatGrandchildren = [];
  if (radius >= 3) {
    greatGrandparents = uniqPeople(grandparents.flatMap((p) => graph.parentsOf(p.id).map((x) => x.person)));
    greatGrandchildren = uniqPeople(grandchildren.flatMap((c) => graph.childrenOf(c.id).map((x) => x.person)));
  }

  return {
    center,
    spouses,
    parents,
    siblings,
    children,
    grandparents,
    grandchildren,
    unclesAunts,
    nephewsNieces,
    greatGrandparents,
    greatGrandchildren,
  };
}

function card(person, { highlight = false, small = false, muted = false, role = '' } = {}) {
  if (!person) return '';
  const classes = ['tree-node', highlight ? 'is-center' : '', small ? 'is-small' : '', muted ? 'is-muted' : '', person.deceased ? 'is-deceased' : ''].filter(Boolean).join(' ');
  const photo = person.photoUrl
    ? `<span class="tree-avatar has-photo"><img src="${escapeHtml(person.photoUrl)}" alt="" loading="lazy" /></span>`
    : `<span class="tree-avatar">${escapeHtml(initials(person))}</span>`;
  const sub = role ? `<span class="tree-node-role">${escapeHtml(role)}</span>` : `<span class="tree-node-role">${escapeHtml(statusLabel(person))}</span>`;
  return `
    <a class="${classes}" href="#/pessoa/${encodeURIComponent(person.id)}" title="${escapeHtml(personLabel(person))}">
      ${photo}
      <span class="tree-node-body">
        <span class="tree-node-name">${escapeHtml(personLabel(person))}</span>
        ${sub}
      </span>
    </a>
  `;
}

function row(label, people, opts = {}) {
  if (!people.length) return '';
  return `
    <div class="tree-row">
      <div class="tree-row-label">${escapeHtml(label)}</div>
      <div class="tree-row-nodes">
        ${people.map((p) => card(p, opts)).join('')}
      </div>
    </div>
  `;
}

export function renderFocusTree(graph, personId, { radius = 3, compact = false } = {}) {
  const n = collectNeighborhood(graph, personId, radius);
  if (!n) return '<p class="muted">Pessoa não encontrada.</p>';

  const spouseCards = n.spouses.map((s) => card(s, { role: s._isEx ? 'Ex-cônjuge' : 'Cônjuge', muted: s._isEx }));

  return `
    <div class="tree-focus ${compact ? 'is-compact' : ''}">
      ${row('Bisavós', n.greatGrandparents, { small: true, muted: true })}
      ${row('Avós', n.grandparents, { small: true })}
      ${row('Tios / Tias', n.unclesAunts, { small: true, muted: true })}
      ${row('Pais', n.parents, {})}

      <div class="tree-row tree-row-center">
        <div class="tree-row-label">Foco</div>
        <div class="tree-row-nodes tree-row-nodes-center">
          ${n.siblings.length ? `<div class="tree-siblings">${n.siblings.map((p) => card(p, { small: true, role: 'Irmão(ã)' })).join('')}</div>` : ''}
          <div class="tree-center-block">
            ${card(n.center, { highlight: true })}
            ${spouseCards.length ? `<div class="tree-spouses">${spouseCards.join('')}</div>` : ''}
          </div>
        </div>
      </div>

      ${row('Filhos', n.children, {})}
      ${row('Sobrinhos / Sobrinhas', n.nephewsNieces, { small: true, muted: true })}
      ${row('Netos', n.grandchildren, { small: true })}
      ${row('Bisnetos', n.greatGrandchildren, { small: true, muted: true })}
    </div>
  `;
}
