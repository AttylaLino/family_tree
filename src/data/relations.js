function uniqueByPerson(items) {
  const seen = new Set();
  return items.filter((item) => {
    if (!item?.person || seen.has(item.person.id)) return false;
    seen.add(item.person.id);
    return true;
  });
}

/**
 * Monta um grafo em memória a partir do snapshot do GEDCOM/Supabase.
 * As relações são derivadas das famílias, então funcionam tanto para
 * famílias com um quanto com dois progenitores.
 */
export function buildGraph(snapshot) {
  const people = new Map();
  const families = new Map();

  for (const person of snapshot.people ?? []) {
    const fullName =
      person.displayName || [person.givenName, person.surname].filter(Boolean).join(' ').trim();

    people.set(person.id, {
      ...person,
      fullName: fullName || `Pessoa sem nome (${person.id})`,
    });
  }

  for (const family of snapshot.families ?? []) {
    families.set(family.id, family);
  }

  const childrenByFamily = new Map();
  const familiesByChild = new Map();
  const familiesBySpouse = new Map();

  for (const family of families.values()) {
    childrenByFamily.set(family.id, []);

    for (const spouseId of [family.husbandId, family.wifeId]) {
      if (!spouseId) continue;
      if (!familiesBySpouse.has(spouseId)) familiesBySpouse.set(spouseId, []);
      familiesBySpouse.get(spouseId).push(family.id);
    }
  }

  for (const link of snapshot.familyChildren ?? []) {
    if (!childrenByFamily.has(link.familyId)) childrenByFamily.set(link.familyId, []);
    childrenByFamily.get(link.familyId).push(link.childId);

    if (!familiesByChild.has(link.childId)) familiesByChild.set(link.childId, []);
    familiesByChild.get(link.childId).push(link.familyId);
  }

  function parentsOf(personId) {
    const result = [];

    for (const familyId of familiesByChild.get(personId) ?? []) {
      const family = families.get(familyId);
      if (!family) continue;

      for (const parentId of [family.husbandId, family.wifeId]) {
        if (parentId && people.has(parentId)) {
          result.push({ person: people.get(parentId), familyId });
        }
      }
    }

    return uniqueByPerson(result);
  }

  function siblingsOf(personId) {
    const result = [];

    for (const familyId of familiesByChild.get(personId) ?? []) {
      for (const childId of childrenByFamily.get(familyId) ?? []) {
        if (childId !== personId && people.has(childId)) {
          result.push({ person: people.get(childId), familyId });
        }
      }
    }

    return uniqueByPerson(result);
  }

  function spousesOf(personId) {
    const result = [];

    for (const familyId of familiesBySpouse.get(personId) ?? []) {
      const family = families.get(familyId);
      if (!family) continue;

      const spouseId = family.husbandId === personId ? family.wifeId : family.husbandId;
      if (spouseId && people.has(spouseId)) {
        result.push({
          person: people.get(spouseId),
          familyId,
          isSeparated: Boolean(family.isSeparated),
          isCurrent: family.isCurrent,
        });
      }
    }

    return uniqueByPerson(result);
  }

  function childrenOf(personId) {
    const result = [];

    for (const familyId of familiesBySpouse.get(personId) ?? []) {
      for (const childId of childrenByFamily.get(familyId) ?? []) {
        if (people.has(childId)) {
          result.push({ person: people.get(childId), familyId });
        }
      }
    }

    return uniqueByPerson(result);
  }

  const depthCache = new Map();

  function generationDepth(personId, visiting = new Set()) {
    if (depthCache.has(personId)) return depthCache.get(personId);
    if (visiting.has(personId)) return 0;

    visiting.add(personId);
    const parentIds = parentsOf(personId).map((parent) => parent.person.id);
    const depth = parentIds.length
      ? 1 + Math.max(...parentIds.map((parentId) => generationDepth(parentId, visiting)))
      : 0;
    visiting.delete(personId);

    depthCache.set(personId, depth);
    return depth;
  }

  let maxDepth = 0;
  for (const personId of people.keys()) {
    maxDepth = Math.max(maxDepth, generationDepth(personId));
  }

  return {
    meta: snapshot.meta ?? {},
    people,
    families,
    parentsOf,
    siblingsOf,
    spousesOf,
    childrenOf,
    stats: {
      people: people.size,
      families: families.size,
      generations: people.size ? maxDepth + 1 : 0,
      deceased: [...people.values()].filter((person) => person.deceased).length,
    },
  };
}
