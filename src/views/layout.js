import { escapeHtml } from '../utils.js';

export function shell({ content, active, session, isDemo, appName, currentPerson }) {
  const email = session?.user?.email ?? '';
  const label = currentPerson?.fullName || email;

  return `
    <header class="topbar">
      <div class="topbar-inner">
        <a class="brand" href="#/">
          <span class="brand-name">${escapeHtml(appName)}</span>
          ${isDemo ? '<span class="badge">demo</span>' : ''}
        </a>
        <nav class="topnav" aria-label="Navegação principal">
          <a href="#/"${active === 'home' ? ' class="is-active" aria-current="page"' : ''}>Pessoas</a>
          <a href="#/arvore"${active === 'tree' ? ' class="is-active" aria-current="page"' : ''}>Árvore</a>
          <a href="#/sobre"${active === 'about' ? ' class="is-active" aria-current="page"' : ''}>Sobre</a>
          ${label ? `<span class="user-email" title="${escapeHtml(email || label)}">${escapeHtml(label)}</span>` : ''}
          <button class="btn btn-ghost" type="button" data-logout>Sair</button>
        </nav>
      </div>
    </header>

    <main id="view" class="view" tabindex="-1">${content}</main>

    <footer class="site-footer">
      <span>${escapeHtml(appName)}</span>
      <span>Arquivo de família · GEDCOM</span>
    </footer>
  `;
}

export function mountShell(root, { signal, onLogout }) {
  root.querySelector('[data-logout]')?.addEventListener('click', onLogout, { signal });
}
