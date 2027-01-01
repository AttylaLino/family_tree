import { getSupabase } from '../lib/supabase.js';

function translateError(message) {
  const dictionary = {
    'Invalid login credentials': 'E-mail ou senha incorretos.',
    'Email not confirmed': 'Confirme seu e-mail antes de entrar.',
    'Too many requests': 'Muitas tentativas. Aguarde um pouco e tente novamente.',
  };
  return dictionary[message] || message;
}

export const supabaseAuth = {
  async getSession() {
    const supabase = getSupabase();
    const { data, error } = await supabase.auth.getSession();
    if (error) throw new Error(translateError(error.message));
    return data.session;
  },

  async signIn(email, password) {
    const supabase = getSupabase();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: String(email ?? '').trim(),
      password: String(password ?? ''),
    });
    if (error) throw new Error(translateError(error.message));
    return data.session;
  },

  async signOut() {
    const supabase = getSupabase();
    await supabase.auth.signOut();
  },
};
