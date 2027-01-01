import { escapeHtml } from '../utils.js';

export function renderLogin({ root, appName, subtitle, isDemo, onSubmit, signal }) {
  root.innerHTML = `
    <main class="login-page">
      <div class="login-card">
        <p class="eyebrow">${escapeHtml(subtitle)}</p>
        <h1>${escapeHtml(appName)}</h1>
        <p class="login-lede">Entre para acessar os perfis da família.</p>

        <form class="login-form" novalidate>
          <label class="field">
            <span>E-mail</span>
            <input
              name="email"
              type="email"
              autocomplete="email"
              inputmode="email"
              placeholder="voce@exemplo.com"
              autofocus
              required
            />
          </label>

          <label class="field">
            <span>Senha</span>
            <input
              name="password"
              type="password"
              autocomplete="current-password"
              placeholder="Sua senha"
              required
            />
          </label>

          <p class="form-error" role="alert" hidden></p>
          <button class="btn btn-primary" type="submit">Entrar</button>
        </form>

        ${
          isDemo
            ? `<p class="demo-note"><strong>Demonstração.</strong> Use qualquer e-mail válido e uma senha com 4 ou mais caracteres. Os dados vêm do GEDCOM da família.</p>`
            : ''
        }
      </div>
    </main>
  `;

  const form = root.querySelector('.login-form');
  const errorBox = root.querySelector('.form-error');
  const submit = root.querySelector('button[type="submit"]');

  form.addEventListener(
    'submit',
    async (event) => {
      event.preventDefault();
      errorBox.hidden = true;

      const data = new FormData(form);
      const email = String(data.get('email') ?? '').trim();
      const password = String(data.get('password') ?? '');

      submit.disabled = true;
      submit.textContent = 'Entrando…';

      try {
        const error = await onSubmit(email, password);
        if (error) {
          errorBox.textContent = error;
          errorBox.hidden = false;
        }
      } catch (submitError) {
        errorBox.textContent = submitError?.message || 'Não foi possível entrar.';
        errorBox.hidden = false;
      } finally {
        submit.disabled = false;
        submit.textContent = 'Entrar';
      }
    },
    { signal },
  );
}
