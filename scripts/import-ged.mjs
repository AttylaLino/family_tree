import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Parser GEDCOM 5.5.1 enxuto, focado nos dados usados pelo app.
 * Também gera o snapshot JSON usado pelo backend "mock".
 *
 * Uso:
 *   node scripts/import-ged.mjs data/family.ged --json src/data/family.json
 *   node scripts/import-ged.mjs data/family.ged --supabase
 */

const XREF = /^@([^@]+)@$/;

function stripXref(value) {
  if (!value) return null;
  const match = value.trim().match(XREF);
  return match ? match[1] : value.trim() || null;
}

function parseBoolean(value) {
  if (value == null || value === '') return null;
  return /^y(es)?$/i.test(value.trim()) ? true : /^n(o)?$/i.test(value.trim()) ? false : null;
}

/** Converte a saída de um nó NOTE em texto (trata CONT e CONC). */
function noteText(node) {
  let text = node.value || '';
  for (const child of node.children) {
    if (child.tag === 'CONT') text += `\n${child.value}`;
    else if (child.tag === 'CONC') text += child.value;
  }
  return text;
}

function parseGedcom(source) {
  const lines = source.replace(/^\uFEFF/, '').split(/\r?\n/);
  const records = [];
  const stack = [];
  let current = null;

  for (const rawLine of lines) {
    if (!rawLine.trim()) continue;

    const match = rawLine.match(
      /^(\d+)\s+(?:(@[^@]+@)\s+)?([A-Za-z0-9_]+)(?:\s(.*))?$/,
    );
    if (!match) continue;

    const level = Number(match[1]);
    const xref = match[2] || null;
    const tag = match[3];
    const value = (match[4] ?? '').trimEnd();

    if (level === 0) {
      current = { xref, tag, value, children: [] };
      records.push(current);
      stack.length = 0;
      stack[0] = current;
      continue;
    }

    const parent = stack[level - 1];
    if (!parent || !current) continue;

    const node = { level, tag, value, children: [] };
    parent.children.push(node);
    stack[level] = node;
    stack.length = level + 1;
  }

  return records;
}

function childrenWithTag(node, tag) {
  return node.children.filter((child) => child.tag === tag);
}

function firstWithTag(node, tag) {
  return node.children.find((child) => child.tag === tag) || null;
}

function collectTag(node, tag) {
  const found = [];
  const walk = (current) => {
    for (const child of current.children) {
      if (child.tag === tag) found.push(child);
      walk(child);
    }
  };
  walk(node);
  return found;
}

function parseNames(nameNode) {
  const given = firstWithTag(nameNode, 'GIVN')?.value?.trim() || '';
  const surname = firstWithTag(nameNode, 'SURN')?.value?.trim() || '';
  const raw = (nameNode.value || '').replace(/\//g, ' ').replace(/\s+/g, ' ').trim();
  const nickname = firstWithTag(nameNode, 'NICK')?.value?.trim() || '';

  let resolvedGiven = given;
  let resolvedSurname = surname;

  if (!resolvedGiven || !resolvedSurname) {
    const slashMatch = (nameNode.value || '').match(/^(.*?)\/(.*?)\//);
    if (slashMatch) {
      resolvedGiven = resolvedGiven || slashMatch[1].replace(/\s+/g, ' ').trim();
      resolvedSurname = resolvedSurname || slashMatch[2].replace(/\s+/g, ' ').trim();
    } else if (!resolvedGiven) {
      resolvedGiven = raw;
    }
  }

  return {
    givenName: resolvedGiven,
    surname: resolvedSurname,
    nickname,
    displayName: [resolvedGiven, resolvedSurname].filter(Boolean).join(' ').trim() || raw,
  };
}

function parseIndividual(record, noteRecords) {
  const nameNode = firstWithTag(record, 'NAME');
  const names = nameNode
    ? parseNames(nameNode)
    : { givenName: '', surname: '', nickname: '', displayName: '' };

  const notes = [];
  for (const noteNode of childrenWithTag(record, 'NOTE')) {
    const ref = noteNode.value?.trim().match(XREF);
    if (ref) {
      const target = noteRecords.get(ref[1]);
      if (target) notes.push(noteText(target));
    } else {
      notes.push(noteText(noteNode));
    }
  }

  let email = null;
  let externalUrl = null;
  for (const resi of childrenWithTag(record, 'RESI')) {
    email ||= firstWithTag(resi, 'EMAIL')?.value?.trim() || null;
    externalUrl ||= firstWithTag(resi, 'WWW')?.value?.trim() || null;
  }

  const marriedName = firstWithTag(record, '_MARNM')?.value?.trim() || null;

  return {
    id: stripXref(record.xref),
    givenName: names.givenName,
    surname: names.surname,
    displayName: names.displayName,
    nickname: names.nickname || null,
    sex: firstWithTag(record, 'SEX')?.value?.trim().toUpperCase() || null,
    deceased: childrenWithTag(record, 'DEAT').length > 0,
    notes: notes.map((note) => note.trim()).filter(Boolean).join('\n\n') || null,
    email,
    externalUrl,
    marriedName,
    famc: childrenWithTag(record, 'FAMC').map((node) => stripXref(node.value)).filter(Boolean),
    fams: childrenWithTag(record, 'FAMS').map((node) => stripXref(node.value)).filter(Boolean),
  };
}

function parseFamily(record) {
  const husbandId = stripXref(firstWithTag(record, 'HUSB')?.value || '');
  const wifeId = stripXref(firstWithTag(record, 'WIFE')?.value || '');
  const children = childrenWithTag(record, 'CHIL')
    .map((node) => stripXref(node.value))
    .filter(Boolean);

  const marriage = firstWithTag(record, 'MARR');
  const separatedInMarriage = marriage
    ? firstWithTag(marriage, '_SEPR')?.value ?? null
    : null;

  const isCurrent =
    parseBoolean(firstWithTag(record, '_CURRENT')?.value) ??
    (marriage ? parseBoolean(firstWithTag(marriage, '_CURRENT')?.value) : null);
  const isPrimary =
    parseBoolean(firstWithTag(record, '_PRIMARY')?.value) ??
    (marriage ? parseBoolean(firstWithTag(marriage, '_PRIMARY')?.value) : null);
  const isSeparated =
    parseBoolean(firstWithTag(record, '_SEPR')?.value ?? separatedInMarriage) ?? false;

  return {
    id: stripXref(record.xref),
    husbandId,
    wifeId,
    children,
    hasMarriage: Boolean(marriage),
    isCurrent,
    isPrimary,
    isSeparated,
  };
}

export function parseGedcomFile(path) {
  const source = readFileSync(path, 'utf8');
  const records = parseGedcom(source);

  const noteRecords = new Map();
  for (const record of records) {
    if (record.tag === 'NOTE' && record.xref) noteRecords.set(stripXref(record.xref), record);
  }

  const people = [];
  const families = [];
  const familyChildren = [];

  for (const record of records) {
    if (record.tag === 'INDI') {
      people.push(parseIndividual(record, noteRecords));
      continue;
    }

    if (record.tag === 'FAM') {
      const family = parseFamily(record);
      families.push(family);
      family.children.forEach((childId, position) => {
        familyChildren.push({ familyId: family.id, childId, position });
      });
    }
  }

  const head = records.find((record) => record.tag === 'HEAD');
  const headSubmitter = head ? firstWithTag(head, 'SUBM') : null;
  const submitterRecord = records.find((record) => record.tag === 'SUBM');
  const submitterName =
    (headSubmitter ? firstWithTag(headSubmitter, 'NAME')?.value : null) ??
    (submitterRecord ? firstWithTag(submitterRecord, 'NAME')?.value : null);

  const meta = {
    source: head ? firstWithTag(head, 'SOUR')?.value?.trim() || null : null,
    file: head ? firstWithTag(head, 'FILE')?.value?.trim() || null : null,
    exportedAt: head ? firstWithTag(head, 'DATE')?.value?.trim() || null : null,
    submitter: submitterName?.trim() || null,
  };

  return { meta, people, families, familyChildren };
}

function summarize(snapshot, path) {
  const deceased = snapshot.people.filter((person) => person.deceased).length;
  const withNotes = snapshot.people.filter((person) => person.notes).length;
  const withoutSurname = snapshot.people.filter((person) => !person.surname).length;

  console.log(`GEDCOM: ${path}`);
  console.log(`  Pessoas:   ${snapshot.people.length}`);
  console.log(`  Famílias:  ${snapshot.families.length}`);
  console.log(`  Vínculos:  ${snapshot.familyChildren.length}`);
  console.log(`  Falecidos: ${deceased} | Vivos: ${snapshot.people.length - deceased}`);
  console.log(`  Com nota:  ${withNotes} | Sem sobrenome: ${withoutSurname}`);
}

function writeJson(snapshot, outputPath) {
  const absolute = resolve(outputPath);
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(absolute, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
  console.log(`\nSnapshot JSON gravado em ${absolute}`);
}

/** Carrega .env.local sem sobrescrever variáveis já definidas no ambiente. */
function loadLocalEnv(path = '.env.local') {
  if (!existsSync(path)) return;

  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const separator = trimmed.indexOf('=');
    if (separator <= 0) continue;

    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (!(key in process.env)) process.env[key] = value;
  }
}

async function importToSupabase(snapshot) {
  loadLocalEnv();

  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;

  if (!url || !serviceRoleKey) {
    console.error(
      '\nFaltam variáveis de ambiente para o Supabase.\n' +
        'Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (ou SUPABASE_SECRET_KEY) no .env.local (veja .env.example).\n' +
        'Depois rode: npm run import:supabase',
    );
    process.exitCode = 1;
    return;
  }

  const { createClient } = await import('@supabase/supabase-js');
  const supabase = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const peopleRows = snapshot.people.map((person) => ({
    id: person.id,
    given_name: person.givenName,
    surname: person.surname,
    display_name: person.displayName,
    nickname: person.nickname,
    sex: person.sex,
    deceased: person.deceased,
    notes: person.notes,
    email: person.email,
    external_url: person.externalUrl,
    married_name: person.marriedName,
  }));

  const familyRows = snapshot.families.map((family) => ({
    id: family.id,
    husband_id: family.husbandId,
    wife_id: family.wifeId,
    has_marriage: family.hasMarriage,
    is_current: family.isCurrent,
    is_primary: family.isPrimary,
    is_separated: family.isSeparated,
  }));

  const childRows = snapshot.familyChildren.map((link) => ({
    family_id: link.familyId,
    child_id: link.childId,
    position: link.position,
  }));

  const steps = [
    ['people', peopleRows, 'id'],
    ['families', familyRows, 'id'],
    ['family_children', childRows, 'family_id,child_id'],
  ];

  for (const [table, rows, onConflict] of steps) {
    if (!rows.length) continue;
    const { error } = await supabase.from(table).upsert(rows, { onConflict });
    if (error) throw new Error(`${table}: ${error.message}`);
    console.log(`  ${table}: ${rows.length} registros importados`);
  }

  console.log('\nImportação concluída.');
}

async function main() {
  const args = process.argv.slice(2);
  const gedPath = args.find((arg) => !arg.startsWith('--') && arg.endsWith('.ged'));
  const jsonIndex = args.indexOf('--json');
  const jsonPath = jsonIndex >= 0 ? args[jsonIndex + 1] : null;
  const toSupabase = args.includes('--supabase');

  if (!gedPath) {
    console.error('Uso: node scripts/import-ged.mjs <arquivo.ged> [--json saida.json] [--supabase]');
    process.exitCode = 1;
    return;
  }

  const snapshot = parseGedcomFile(gedPath);
  summarize(snapshot, gedPath);

  if (jsonPath) writeJson(snapshot, jsonPath);
  if (toSupabase) await importToSupabase(snapshot);
}

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (invokedDirectly) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
