import { buildGraph } from './relations.js';

let cachedGraph = null;
const useSupabase = import.meta.env.VITE_BACKEND === 'supabase';

export function isRemoteBackend() {
  return useSupabase;
}

/**
 * Backend selecionado por VITE_BACKEND.
 * - mock (padrao): snapshot JSON gerado a partir do GEDCOM
 * - supabase: tabelas people/families/family_children
 */
export async function loadFamily() {
  if (cachedGraph) return cachedGraph;

  const snapshot = useSupabase
    ? await import('./supabase.js').then((module) => module.loadFamilySnapshot())
    : (await import('./family.json')).default;

  cachedGraph = buildGraph(snapshot);
  return cachedGraph;
}

export function clearFamilyCache() {
  cachedGraph = null;
}

export async function updatePersonProfile(personId, payload) {
  if (!useSupabase) throw new Error('Edi??o dispon?vel apenas na vers?o conectada ao Supabase.');
  const mod = await import('./supabase.js');
  const updated = await mod.updatePersonProfile(personId, payload);
  // atualiza o cache em memoria para refletir na UI sem recarregar tudo
  if (cachedGraph?.people?.has(personId)) {
    const current = cachedGraph.people.get(personId);
    const merged = {
      ...current,
      ...updated,
      fullName:
        updated.displayName ||
        [updated.givenName, updated.surname].filter(Boolean).join(' ').trim() ||
        current.fullName,
    };
    cachedGraph.people.set(personId, merged);
  }
  return cachedGraph?.people?.get(personId) ?? updated;
}

export async function listComments(personId) {
  if (!useSupabase) return [];
  const mod = await import('./supabase.js');
  return mod.listComments(personId);
}

export async function addComment(payload) {
  if (!useSupabase) throw new Error('Coment?rios dispon?veis apenas na vers?o conectada ao Supabase.');
  const mod = await import('./supabase.js');
  return mod.addComment(payload);
}

export async function addRelative(payload) {
  if (!useSupabase) throw new Error('Edi??o dispon?vel apenas na vers?o conectada ao Supabase.');
  const mod = await import('./supabase.js');
  const created = await mod.addRelative(payload);
  // relacionamentos mudam (familias/vinculos); recarregar grafo na pr?xima leitura
  clearFamilyCache();
  return created;
}

export async function linkEmailToPerson(personId, email) {
  if (!useSupabase) throw new Error('Dispon?vel apenas na vers?o conectada ao Supabase.');
  const mod = await import('./supabase.js');
  const updated = await mod.linkEmailToPerson(personId, email);
  if (cachedGraph?.people?.has(personId)) {
    const current = cachedGraph.people.get(personId);
    cachedGraph.people.set(personId, { ...current, ...updated });
  }
  return cachedGraph?.people?.get(personId) ?? updated;
}

export async function updateFamilySpouseStatus(familyId, payload) {
  if (!useSupabase) throw new Error('Edi??o dispon?vel apenas na vers?o conectada ao Supabase.');
  const mod = await import('./supabase.js');
  const updated = await mod.updateFamilySpouseStatus(familyId, payload);
  if (cachedGraph?.families?.has(familyId)) {
    const current = cachedGraph.families.get(familyId);
    cachedGraph.families.set(familyId, { ...current, ...updated });
  }
  // spousesOf reads from families map; cached graph object is mutated, so reload not strictly needed
  return updated;
}
