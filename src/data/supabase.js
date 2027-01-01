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

export async function updatePersonProfile(personId, { givenName, surname, notes, deceased, photoFile }) {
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
