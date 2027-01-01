const SESSION_KEY = 'familia.session.v1';
const DEMO_DELAY = 350;

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Autenticação simulada para a fase de demonstração.
 * Aceita qualquer e-mail válido e senha com 4+ caracteres.
 */
export const mockAuth = {
  async getSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  async signIn(email, password) {
    await wait(DEMO_DELAY);

    const normalizedEmail = String(email ?? '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw new Error('Informe um e-mail válido.');
    }
    if (String(password ?? '').length < 4) {
      throw new Error('A senha precisa ter pelo menos 4 caracteres.');
    }

    const session = {
      demo: true,
      user: { email: normalizedEmail },
      createdAt: new Date().toISOString(),
    };

    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  },

  async signOut() {
    localStorage.removeItem(SESSION_KEY);
  },
};
