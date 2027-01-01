import { mockAuth } from './mock.js';
import { supabaseAuth } from './supabase.js';

const useSupabase = import.meta.env.VITE_BACKEND === 'supabase';

export const auth = useSupabase ? supabaseAuth : mockAuth;
export const isDemo = !useSupabase;
