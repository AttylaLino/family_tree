import { escapeHtml } from '../utils.js';

export function shell({ content, active, session, isDemo, appName }) {
  const email = session?.user?.email ?? '';

  return `
    <header class="topbar">
      <div class="topbar-inner">
        <a class="brand" href="#/">
          <span class="brand-name">${escapeHtml(appName)}</span>
          ${isDemo ? '<span class="badge">demo</span>' : ''}
        </a>
        <nav class="topnav" aria-label="Navegação principal">
          <a href="#/"${active === 'home' ? ' class="is-active" aria-current="page"' : ''}>Pessoas</a>
          ${email ? `<span class="user-email" title="${escapeHtml(email)}">${escapeHtml(email)}</span>` : ''}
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
