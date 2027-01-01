import { getSupabase } from '../lib/supabase.js';

function mapPerson(row) {
  return {
    id: row.id,
    givenName: row.given_name ?? '',
    surname: row.surname ?? '',
    displayName: row.display_name ?? '',
    nickname: row.nickname,
    sex: row.sex,
    deceased: Boolean(row.deceased),
    notes: row.notes,
    email: row.email,
    externalUrl: row.external_url,
    marriedName: row.married_name,
    photoUrl: row.photo_url ?? null,
  };
}

function mapFamily(row) {
  return {
    id: row.id,
    husbandId: row.husband_id,
    wifeId: row.wife_id,
    hasMarriage: Boolean(row.has_marriage),
    isCurrent: row.is_current,
    isPrimary: row.is_primary,
    isSeparated: Boolean(row.is_separated),
  };
}

export async function loadFamilySnapshot() {
  const supabase = getSupabase();

  const [people, families, familyChildren] = await Promise.all([
    supabase.from('people').select('*'),
    supabase.from('families').select('*'),
    supabase.from('family_children').select('*').order('position', { ascending: true }),
  ]);

  for (const [table, result] of [
    ['people', people],
    ['families', families],
    ['family_children', familyChildren],
  ]) {
    if (result.error) throw new Error(`Falha ao carregar ${table}: ${result.error.message}`);
  }

  return {
    meta: { source: 'Supabase' },
    people: (people.data ?? []).map(mapPerson),
    families: (families.data ?? []).map(mapFamily),
    familyChildren: (familyChildren.data ?? []).map((row) => ({
      familyId: row.family_id,
      childId: row.child_id,
      position: row.position ?? 0,
    })),
  };
}

function fileExt(file) {
  const name = String(file?.name || '');
  const dot = name.lastIndexOf('.');
  if (dot > -1 && dot < name.length - 1) return name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '');
  const type = String(file?.type || '');
  if (type === 'image/png') return 'png';
  if (type === 'image/webp') return 'webp';
  if (type === 'image/gif') return 'gif';
  return 'jpg';
}

async function uploadPhoto(file, pathPrefix) {
  const supabase = getSupabase();
  const ext = fileExt(file);
  const path = `${pathPrefix}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from('photos').upload(path, file, {
    upsert: true,
    contentType: file.type || undefined,
  });
  if (error) throw new Error(`Falha ao enviar foto: ${error.message}`);
  const { data } = supabase.storage.from('photos').getPublicUrl(path);
  return data.publicUrl;
}

export async function updatePersonProfile(personId, { givenName, surname, notes, deceased, email, photoFile }) {
  const supabase = getSupabase();

  let photoUrl;
  if (photoFile) {
    photoUrl = await uploadPhoto(photoFile, `people/${personId}`);
  }

  const displayName = [givenName, surname].filter(Boolean).join(' ').trim() || `Pessoa sem nome (${personId})`;
  const payload = {
    given_name: givenName ?? '',
    surname: surname ?? '',
    display_name: displayName,
    notes: notes ?? null,
  };
  if (typeof deceased === 'boolean') payload.deceased = deceased;
  if (email !== undefined) payload.email = email ? String(email).trim().toLowerCase() : null;
  if (photoUrl !== undefined) payload.photo_url = photoUrl;

  const { data, error } = await supabase
    .from('people')
    .update(payload)
    .eq('id', personId)
    .select('*')
    .single();

  if (error) throw new Error(`Falha ao salvar: ${error.message}`);
  return mapPerson(data);
}

export async function listComments(personId) {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('comments')
    .select('*')
    .eq('person_id', personId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(`Falha ao carregar coment?rios: ${error.message}`);
  return (data ?? []).map((row) => ({
    id: row.id,
    personId: row.person_id,
    authorEmail: row.author_email ?? '',
    authorName: row.author_name ?? '',
    body: row.body ?? '',
    photoUrl: row.photo_url ?? null,
    createdAt: row.created_at,
  }));
}

export async function addComment({ personId, authorEmail, authorName, body, photoFile }) {
  const supabase = getSupabase();

  let photoUrl = null;
  if (photoFile) {
    photoUrl = await uploadPhoto(photoFile, `comments/${personId}`);
  }

  const payload = {
    person_id: personId,
    author_email: authorEmail ?? '',
    author_name: authorName ?? null,
    body: String(body ?? '').trim(),
    photo_url: photoUrl,
  };

  const { data, error } = await supabase
    .from('comments')
    .insert(payload)
    .select('*')
    .single();

  if (error) throw new Error(`Falha ao publicar coment?rio: ${error.message}`);

  return {
    id: data.id,
    personId: data.person_id,
    authorEmail: data.author_email ?? '',
    authorName: data.author_name ?? '',
    body: data.body ?? '',
    photoUrl: data.photo_url ?? null,
    createdAt: data.created_at,
  };
}

function newPersonId() {
  return 'P' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function newFamilyId() {
  return 'F' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}


export async function linkEmailToPerson(personId, email) {
  const supabase = getSupabase();
  const normalized = String(email ?? '').trim().toLowerCase();
  if (!normalized) throw new Error('E-mail inv?lido.');
  const { data, error } = await supabase
    .from('people')
    .update({ email: normalized })
    .eq('id', personId)
    .select('*')
    .single();
  if (error) throw new Error('Falha ao vincular e-mail: ' + error.message);
  return mapPerson(data);
}

export async function updateFamilySpouseStatus(familyId, { isCurrent }) {
  const supabase = getSupabase();
  const payload = {
    is_current: Boolean(isCurrent),
    is_separated: !Boolean(isCurrent),
  };
  const { data, error } = await supabase
    .from('families')
    .update(payload)
    .eq('id', familyId)
    .select('*')
    .single();
  if (error) throw new Error('Falha ao atualizar estado do relacionamento: ' + error.message);
  return {
    id: data.id,
    husbandId: data.husband_id ?? null,
    wifeId: data.wife_id ?? null,
    isSeparated: Boolean(data.is_separated),
    isCurrent: data.is_current,
  };
}
export async function addRelative({ personId, relationType, givenName, surname, sex, deceased }) {
  const supabase = getSupabase();
  const gName = String(givenName ?? '').trim();
  const sName = String(surname ?? '').trim();
  if (!gName && !sName) throw new Error('Informe ao menos o nome do parente.');

  const displayName = [gName, sName].filter(Boolean).join(' ').trim();
  const newId = newPersonId();

  const personPayload = {
    id: newId,
    given_name: gName,
    surname: sName,
    display_name: displayName,
    sex: sex || null,
    deceased: Boolean(deceased),
    notes: null,
  };

  const { data: createdPerson, error: personError } = await supabase
    .from('people')
    .insert(personPayload)
    .select('*')
    .single();
  if (personError) throw new Error('Falha ao criar pessoa: ' + personError.message);

  // helper: find existing family where person is a child
  async function findChildFamily(childId) {
    const { data, error } = await supabase
      .from('family_children')
      .select('family_id')
      .eq('child_id', childId)
      .limit(1);
    if (error) throw new Error('Falha ao buscar família: ' + error.message);
    return data && data[0] ? data[0].family_id : null;
  }

  // helper: find existing family where person is a spouse
  async function findSpouseFamily(spouseId) {
    const { data: asHusband, error: e1 } = await supabase
      .from('families')
      .select('id')
      .eq('husband_id', spouseId)
      .limit(1);
    if (e1) throw new Error('Falha ao buscar família: ' + e1.message);
    if (asHusband && asHusband[0]) return asHusband[0].id;

    const { data: asWife, error: e2 } = await supabase
      .from('families')
      .select('id')
      .eq('wife_id', spouseId)
      .limit(1);
    if (e2) throw new Error('Falha ao buscar família: ' + e2.message);
    if (asWife && asWife[0]) return asWife[0].id;
    return null;
  }

  async function createFamily(fields = {}) {
    const fid = newFamilyId();
    const payload = {
      id: fid,
      husband_id: fields.husbandId ?? null,
      wife_id: fields.wifeId ?? null,
      has_marriage: Boolean(fields.hasMarriage),
      is_current: fields.isCurrent ?? null,
      is_primary: fields.isPrimary ?? null,
      is_separated: Boolean(fields.isSeparated),
    };
    const { data, error } = await supabase.from('families').insert(payload).select('*').single();
    if (error) throw new Error('Falha ao criar família: ' + error.message);
    return data;
  }

  async function addChildLink(familyId, childId) {
    // get next position
    const { data: existing } = await supabase
      .from('family_children')
      .select('position')
      .eq('family_id', familyId)
      .order('position', { ascending: false })
      .limit(1);
    const nextPos = existing && existing[0] ? (Number(existing[0].position) || 0) + 1 : 0;
    const { error } = await supabase
      .from('family_children')
      .insert({ family_id: familyId, child_id: childId, position: nextPos });
    if (error) throw new Error('Falha ao vincular filho(a): ' + error.message);
  }

  async function setParentOnFamily(familyId, parentId, parentSex) {
    // read family to see empty slot
    const { data: fam, error } = await supabase.from('families').select('*').eq('id', familyId).single();
    if (error) throw new Error('Falha ao ler família: ' + error.message);
    const updates = {};
    if (parentSex === 'F') {
      if (!fam.wife_id) updates.wife_id = parentId;
      else if (!fam.husband_id) updates.husband_id = parentId;
      else throw new Error('Esta família já possui dois responsáveis cadastrados.');
    } else {
      if (!fam.husband_id) updates.husband_id = parentId;
      else if (!fam.wife_id) updates.wife_id = parentId;
      else throw new Error('Esta família já possui dois responsáveis cadastrados.');
    }
    const { error: upErr } = await supabase.from('families').update(updates).eq('id', familyId);
    if (upErr) throw new Error('Falha ao vincular responsável: ' + upErr.message);
  }

  // link according to relation type
  if (relationType === 'spouse') {
    // create a new family linking both; place by sex when known
    const fields = { hasMarriage: true, isCurrent: true };
    if (sex === 'F') { fields.wifeId = newId; fields.husbandId = personId; }
    else { fields.husbandId = newId; fields.wifeId = personId; }
    // but we need to respect the current person's slot too; easier to inspect current person
    const { data: current } = await supabase.from('people').select('sex').eq('id', personId).single();
    const currentSex = current?.sex;
    if (currentSex === 'F') { fields.wifeId = personId; fields.husbandId = newId; }
    else if (currentSex === 'M') { fields.husbandId = personId; fields.wifeId = newId; }
    // else keep default based on new person's sex
    await createFamily(fields);
  } else if (relationType === 'child') {
    let familyId = await findSpouseFamily(personId);
    if (!familyId) {
      // create family with current person as parent
      const { data: current } = await supabase.from('people').select('sex').eq('id', personId).single();
      const currentSex = current?.sex;
      const fields = {};
      if (currentSex === 'F') fields.wifeId = personId; else fields.husbandId = personId;
      const fam = await createFamily(fields);
      familyId = fam.id;
    }
    await addChildLink(familyId, newId);
  } else if (relationType === 'parent') {
    let familyId = await findChildFamily(personId);
    if (!familyId) {
      const fam = await createFamily({});
      familyId = fam.id;
      await addChildLink(familyId, personId);
    }
    await setParentOnFamily(familyId, newId, sex);
  } else if (relationType === 'sibling') {
    let familyId = await findChildFamily(personId);
    if (!familyId) {
      const fam = await createFamily({});
      familyId = fam.id;
      await addChildLink(familyId, personId);
    }
    await addChildLink(familyId, newId);
  } else {
    throw new Error('Tipo de parentesco inválido.');
  }

  return mapPerson(createdPerson);
}
