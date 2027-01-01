import './styles.css';
import { auth, isDemo } from './auth/index.js';
import { clearFamilyCache, isRemoteBackend, loadFamily } from './data/index.js';
import { APP_NAME, APP_SUBTITLE } from './config.js';
import { escapeHtml } from './utils.js';
import { renderLogin } from './views/login.js';
import { mountShell, shell } from './views/layout.js';
import { getHomeView } from './views/home.js';
import { getPersonView } from './views/person.js';
import { getNotFoundView } from './views/notfound.js';
import { renderIdentify } from './views/identify.js';
import { getAboutView } from './views/about.js';
import { getTreePageView } from './views/treepage.js';

const root = document.getElementById('app');

let graph = null;
let session = null;
let currentPerson = null;
let viewAbort = null;

init();

function findPersonByEmail(g, email) {
  const target = String(email ?? '').trim().toLowerCase();
  if (!target || !g) return null;
  for (const person of g.people.values()) {
    if (String(person.email ?? '').trim().toLowerCase() === target) return person;
  }
  return null;
}

function syncCurrentPerson() {
  currentPerson = findPersonByEmail(graph, session?.user?.email);
  return currentPerson;
}

async function init() {
  window.addEventListener('hashchange', () => {
    if (!session) return;
    if (!graph) {
      enterApp();
      return;
    }
    renderRoute({ scroll: true });
  });

  try {
    session = await auth.getSession();
  } catch (error) {
    console.error('Falha ao verificar a sessão:', error);
    session = null;
  }

  if (!session) {
    showLogin();
    return;
  }

  await enterApp();
}

async function enterApp() {
  if (!graph) {
    root.innerHTML = '<div class="boot">Carregando o arquivo...</div>';

    try {
      graph = await loadFamily();
    } catch (error) {
      showFatalError(error);
      return;
    }
  }

  syncCurrentPerson();

  // Novo usuário autenticado precisa se identificar na árvore
  if (!currentPerson && isRemoteBackend()) {
    showIdentify();
    return;
  }

  renderRoute({ scroll: true });
}

function showIdentify() {
  viewAbort?.abort();
  viewAbort = new AbortController();
  document.title = `Quem é você? - ${APP_NAME}`;

  renderIdentify({
    root,
    graph,
    session,
    appName: APP_NAME,
    onLinked: (personId) => {
      // refresh graph cache so email mapping is present and rerender
      syncCurrentPerson();
      if (!currentPerson && graph?.people?.has(personId)) {
        // fallback: set directly
        currentPerson = graph.people.get(personId);
      }
      if (!currentPerson) {
        // force reload to get fresh data
        clearFamilyCache();
        graph = null;
        enterApp();
        return;
      }
      renderRoute({ scroll: true });
    },
  });
}

function renderRoute({ scroll }) {
  if (!session) {
    showLogin();
    return;
  }

  if (!graph) {
    enterApp();
    return;
  }

  // gate: if remote and not identified
  if (!currentPerson && isRemoteBackend()) {
    showIdentify();
    return;
  }

  const path = location.hash.replace(/^#/, '') || '/';
  const personMatch = path.match(/^\/pessoa\/([^/]+)\/?$/);

  let view;
  let active = 'home';

  if (personMatch) {
    const id = safeDecode(personMatch[1]);
    const person = id ? graph.people.get(id) : null;
    active = 'person';

    if (person) {
      view = getPersonView({ graph, person, session, isRemote: isRemoteBackend(), currentPerson });
      document.title = `${person.fullName} - ${APP_NAME}`;
    } else {
      view = getNotFoundView();
      document.title = `Perfil não encontrado - ${APP_NAME}`;
    }
  } else if (path === '/sobre') {
    view = getAboutView();
    active = 'about';
    document.title = `Sobre - ${APP_NAME}`;
  } else {
    const arvoreMatch = path.match(/^\/arvore(?:\/([^/]+))?\/?$/);
    if (arvoreMatch) {
      const id = arvoreMatch[1] ? safeDecode(arvoreMatch[1]) : null;
      const p = id ? graph.people.get(id) : null;
      view = getTreePageView({ graph, person: p, currentPerson });
      active = 'tree';
      document.title = (p ? p.fullName + ' - Árvore - ' : 'Árvore - ') + APP_NAME;
    } else if (path === '/sobre') {
      view = getAboutView();
      active = 'about';
      document.title = `Sobre - ${APP_NAME}`;
    } else if (path !== '/') {
      view = getNotFoundView();
      document.title = `Página não encontrada - ${APP_NAME}`;
    } else {
      view = getHomeView({ graph, currentPerson });
      document.title = APP_NAME;
    }
  }
  viewAbort?.abort();
  viewAbort = new AbortController();

  root.innerHTML = shell({
    content: view.html,
    active,
    session,
    isDemo,
    appName: APP_NAME,
    currentPerson,
  });

  mountShell(root, { signal: viewAbort.signal, onLogout: handleLogout });
  view.mount?.(root.querySelector('#view'), { signal: viewAbort.signal });

  root.querySelector('#view')?.focus({ preventScroll: true });
  if (scroll) window.scrollTo(0, 0);
}

function showLogin() {
  viewAbort?.abort();
  viewAbort = new AbortController();

  document.title = `Entrar - ${APP_NAME}`;

  renderLogin({
    root,
    appName: APP_NAME,
    subtitle: APP_SUBTITLE,
    isDemo,
    signal: viewAbort.signal,
    onSubmit: async (email, password) => {
      try {
        session = await auth.signIn(email, password);
      } catch (error) {
        return error?.message || 'Não foi possível entrar.';
      }

      await enterApp();
      return null;
    },
  });
}

function showFatalError(error) {
  viewAbort?.abort();
  viewAbort = new AbortController();
  document.title = `Erro - ${APP_NAME}`;

  root.innerHTML = `
    <main class="login-page">
      <div class="login-card">
        <p class="eyebrow">Não foi possível carregar</p>
        <h1>Ops.</h1>
        <p class="login-lede">${escapeHtml(error?.message || 'Erro desconhecido.')}</p>
        <button class="btn btn-primary" type="button" data-retry>Tentar novamente</button>
        <button class="link-button fatal-signout" type="button" data-signout>Sair desta conta</button>
      </div>
    </main>
  `;

  root.querySelector('[data-retry]')?.addEventListener(
    'click',
    () => {
      clearFamilyCache();
      graph = null;
      enterApp();
    },
    { signal: viewAbort.signal },
  );

  root
    .querySelector('[data-signout]')
    ?.addEventListener('click', handleLogout, { signal: viewAbort.signal });
}

async function handleLogout() {
  try {
    await auth.signOut();
  } catch (error) {
    console.error('Falha ao sair:', error);
  }

  session = null;
  graph = null;
  currentPerson = null;
  clearFamilyCache();

  if (location.hash && location.hash !== '#/') {
    history.replaceState(null, '', '#/');
  }

  showLogin();
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
