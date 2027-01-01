const PARTICLES = /^(de|da|do|das|dos|e)$/i;

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function initials(person) {
  const words = String(person?.displayName || '')
    .split(/\s+/)
    .filter((word) => word && !PARTICLES.test(word));

  if (person?.givenName && person?.surname) {
    return `${person.givenName[0] ?? ''}${person.surname[0] ?? ''}`.toUpperCase();
  }

  const letters = words.slice(0, 2).map((word) => word[0]).join('');
  return letters.toUpperCase() || '?';
}

function gendered(person, male, female, neutral) {
  if (person?.sex === 'M') return male;
  if (person?.sex === 'F') return female;
  return neutral;
}

export function statusLabel(person) {
  return person.deceased
    ? gendered(person, 'Falecido', 'Falecida', 'Falecido(a)')
    : gendered(person, 'Vivo', 'Viva', 'Vivo(a)');
}

export function statusLower(person) {
  return statusLabel(person).toLocaleLowerCase('pt-BR');
}

export function roleLabel(person, male, female, neutral) {
  return gendered(person, male, female, neutral);
}

export function safeExternalUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * Remove o ruído do WikiTree/Family Echo das notas do GEDCOM,
 * mantendo apenas o texto biográfico útil.
 */
export function cleanNote(raw) {
  if (!raw) return '';

  let text = raw.replace(/^Bio notes:\s*/i, '');

  text = text.replace(/<ref>[\s\S]*?<\/ref>/gi, '');
  text = text.replace(/<references\s*\/?>/gi, '');
  text = text.replace(/\[\[[^|\]]+\|([^\]]+)\]\]/g, '$1');
  text = text.replace(/\[\[([^\]]+)\]\]/g, '$1');
  text = text.replace(/^==+\s*Biography\s*==+\s*$/gim, '');
  text = text.replace(/^==+\s*Sources\s*==+\s*$/gim, '\n');

  text = text
    .split('\n')
    .filter((line) => {
      const trimmed = line.trim();
      if (!trimmed) return true;
      if (/^\*\s*First-hand information/i.test(trimmed)) return false;
      if (/^This person is (privacy-protected|Unlisted)/i.test(trimmed)) return false;
      if (/^The biography for .+ is empty\. What can you add\?$/i.test(trimmed)) return false;
      return true;
    })
    .join('\n');

  return text.replace(/\n{3,}/g, '\n\n').trim();
}

export function noteParagraphs(raw) {
  const clean = cleanNote(raw);
  if (!clean) return [];
  return clean
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean);
}

export async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Alguns navegadores/contextos bloqueiam a Clipboard API; tentamos o fallback.
    }
  }

  const activeElement = document.activeElement;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.append(textarea);
  textarea.select();
  textarea.setSelectionRange(0, text.length);

  const copied = document.execCommand('copy');
  textarea.remove();
  activeElement?.focus?.();

  if (!copied) throw new Error('Não foi possível copiar o link.');
}

export function pluralize(count, singular, plural) {
  return `${count} ${count === 1 ? singular : plural}`;
}
