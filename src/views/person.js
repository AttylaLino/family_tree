import {
  copyText,
  escapeHtml,
  initials,
  noteParagraphs,
  roleLabel,
  safeExternalUrl,
  statusLabel,
  statusLower,
} from '../utils.js';
import { addComment, addRelative, listComments, updateFamilySpouseStatus, updatePersonProfile } from '../data/index.js';
import { renderFocusTree } from './tree.js';

function relativeRole(kind, person, context = {}) {
  switch (kind) {
    case 'parent':
      return roleLabel(person, 'Pai', 'Mãe', 'Progenitor(a)');
    case 'sibling':
      return roleLabel(person, 'Irmão', 'Irmã', 'Irmão(ã)');
    case 'child':
      return roleLabel(person, 'Filho', 'Filha', 'Filho(a)');
    case 'spouse':
      return context.isSeparated || context.isCurrent === false ? 'Ex-cônjuge' : 'Cônjuge';
    default:
      return 'Parente';
  }
}

function avatarMarkup(person, sizeClass = '') {
  const cls = ['avatar', sizeClass, person.deceased ? 'is-deceased' : ''].filter(Boolean).join(' ');
  if (person.photoUrl) {
    return `<span class="${cls} has-photo" aria-hidden="true"><img src="${escapeHtml(person.photoUrl)}" alt="" loading="lazy" /></span>`;
  }
  return `<span class="${cls}" aria-hidden="true">${escapeHtml(initials(person))}</span>`;
}

function relativeCard(person, role) {
  return `
    <a class="person-card" href="#/pessoa/${encodeURIComponent(person.id)}">
      ${avatarMarkup(person)}
      <span class="person-card-body">
        <span class="person-card-name">${escapeHtml(person.fullName)}</span>
        <span class="person-card-role">${escapeHtml(role)} · ${escapeHtml(statusLower(person))}</span>
      </span>
    </a>
  `;
}

function sectionTitle(singular, plural, count) {
  return count === 1 ? singular : plural;
}

function relationSection(title, items) {
  if (!items.length) return '';
  return `
    <section class="relation-section">
      <h2 class="section-label">${escapeHtml(title)}</h2>
      <div class="relation-grid">
        ${items.map(({ person, role }) => relativeCard(person, role)).join('')}
      </div>
    </section>
  `;
}

function formatDate(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function commentItem(comment) {
  const author = comment.authorName || comment.authorEmail || 'Membro da família';
  const photo = comment.photoUrl
    ? `<a class="comment-photo-link" href="${escapeHtml(comment.photoUrl)}" target="_blank" rel="noopener noreferrer"><img class="comment-photo" src="${escapeHtml(comment.photoUrl)}" alt="Foto do comentário" loading="lazy" /></a>`
    : '';
  return `
    <article class="comment">
      <div class="comment-head">
        <span class="comment-author">${escapeHtml(author)}</span>
        <span class="comment-date">${escapeHtml(formatDate(comment.createdAt))}</span>
      </div>
      <p class="comment-body">${escapeHtml(comment.body)}</p>
      ${photo}
    </article>
  `;
}

export function getPersonView({ graph, person, session, isRemote }) {
  const parents = graph
    .parentsOf(person.id)
    .map(({ person: relative }) => ({ person: relative, role: relativeRole('parent', relative) }));

  const spouseEntries = graph.spousesOf(person.id).map((entry) => {
    const isEx = Boolean(entry.isSeparated) || entry.isCurrent === false;
    return {
      person: entry.person,
      familyId: entry.familyId,
      isEx,
      role: relativeRole('spouse', entry.person, entry),
    };
  });
  const currentSpouses = spouseEntries.filter((s) => !s.isEx);
  const exSpouses = spouseEntries.filter((s) => s.isEx);

  const children = graph
    .childrenOf(person.id)
    .map(({ person: relative }) => ({ person: relative, role: relativeRole('child', relative) }));

  const siblings = graph
    .siblingsOf(person.id)
    .map(({ person: relative }) => ({ person: relative, role: relativeRole('sibling', relative) }));

  const hasRelations = parents.length + spouseEntries.length + children.length + siblings.length > 0;

  const bioParagraphs = noteParagraphs(person.notes);
  const source = safeExternalUrl(person.externalUrl);
  const sourceHost = source ? new URL(source).hostname.replace(/^www\./, '') : null;

  function spouseCard(item) {
    const toggleLabel = item.isEx ? 'Marcar como atual' : 'Marcar como ex-cônjuge';
    const toggle = isRemote
      ? `<button class="btn btn-ghost btn-compact spouse-toggle" type="button" data-spouse-toggle data-family-id="${escapeHtml(item.familyId)}" data-make-current="${item.isEx ? 'true' : 'false'}">${toggleLabel}</button>`
      : '';
    return `
      <div class="person-card spouse-card">
        <a class="spouse-card-main" href="#/pessoa/${encodeURIComponent(item.person.id)}">
          ${avatarMarkup(item.person)}
          <span class="person-card-body">
            <span class="person-card-name">${escapeHtml(item.person.fullName)}</span>
            <span class="person-card-role">${escapeHtml(item.role)} · ${escapeHtml(statusLower(item.person))}</span>
          </span>
        </a>
        ${toggle}
      </div>
    `;
  }

  function spouseSection(title, items) {
    if (!items.length) return '';
    return `
      <section class="relation-section">
        <h2 class="section-label">${escapeHtml(title)}</h2>
        <div class="relation-grid">
          ${items.map(spouseCard).join('')}
        </div>
      </section>
    `;
  }

  const exSpousesBlock = exSpouses.length
    ? `
      <details class="relation-section relation-collapsed">
        <summary class="section-label section-label-toggle">Ex-cônjuges (${exSpouses.length})</summary>
        <div class="relation-grid">
          ${exSpouses.map(spouseCard).join('')}
        </div>
      </details>
    `
    : '';

  const relationsHtml = [
    spouseSection(sectionTitle('Cônjuge', 'Cônjuges', currentSpouses.length), currentSpouses),
    relationSection('Pais', parents),
    relationSection(sectionTitle('Filho', 'Filhos', children.length), children),
    relationSection(sectionTitle('Irmão', 'Irmãos', siblings.length), siblings),
    exSpousesBlock,
  ].join('');

  const editBlock = isRemote
    ? `
      <div class="profile-actions">
        <button class="btn btn-outline" type="button" data-edit-toggle>Editar perfil</button>
        <button class="btn btn-outline" type="button" data-relative-toggle>Adicionar parente</button>
      </div>

      <section class="edit-panel" data-edit-panel hidden>
        <h2 class="section-label">Editar perfil</h2>
        <form class="edit-form" data-edit-form>
          <div class="edit-grid">
            <label class="field">
              <span>Nome</span>
              <input name="givenName" type="text" value="${escapeHtml(person.givenName || '')}" autocomplete="off" />
            </label>
            <label class="field">
              <span>Sobrenome</span>
              <input name="surname" type="text" value="${escapeHtml(person.surname || '')}" autocomplete="off" />
            </label>
          </div>

          <label class="field">
            <span>Situação</span>
            <select name="deceased">
              <option value="false"${!person.deceased ? ' selected' : ''}>Vivo(a)</option>
              <option value="true"${person.deceased ? ' selected' : ''}>Falecido(a)</option>
            </select>
          </label>

          <label class="field">
            <span>E-mail (para vincular conta de acesso)</span>
            <input name="email" type="email" value="${escapeHtml(person.email || '')}" autocomplete="off" placeholder="nome@exemplo.com" />
            <span class="field-hint">Use o mesmo e-mail de login para esta pessoa ser reconhecida automaticamente.</span>
          </label>

          <label class="field">
            <span>Biografia</span>
            <textarea name="notes" rows="5" placeholder="Escreva uma breve biografia...">${escapeHtml(person.notes || '')}</textarea>
          </label>

          <label class="field">
            <span>Foto do perfil</span>
            <input name="photo" type="file" accept="image/*" />
            <span class="field-hint">JPG, PNG ou WEBP. A foto será exibida no perfil.</span>
          </label>

          <p class="form-error" data-edit-error role="alert" aria-live="polite"></p>

          <div class="edit-actions">
            <button class="btn btn-primary btn-compact" type="submit" data-edit-save>Salvar alterações</button>
            <button class="btn btn-ghost" type="button" data-edit-cancel>Cancelar</button>
          </div>
        </form>
      </section>

      <section class="edit-panel" data-relative-panel hidden>
        <h2 class="section-label">Adicionar parente</h2>
        <form class="edit-form" data-relative-form>
          <label class="field">
            <span>Tipo de parentesco</span>
            <select name="relationType" required>
              <option value="father">Pai</option>
              <option value="mother">Mãe</option>
              <option value="son">Filho</option>
              <option value="daughter">Filha</option>
              <option value="spouse">Cônjuge / companheiro(a)</option>
              <option value="brother">Irmão</option>
              <option value="sister">Irmã</option>
            </select>
          </label>

          <div class="edit-grid">
            <label class="field">
              <span>Nome *</span>
              <input name="givenName" type="text" autocomplete="off" required />
            </label>
            <label class="field">
              <span>Sobrenome</span>
              <input name="surname" type="text" autocomplete="off" />
            </label>
          </div>

          <div class="edit-grid">
            <label class="field">
              <span>Sexo</span>
              <select name="sex" data-relative-sex>
                <option value="">Não informado</option>
                <option value="M">Masculino</option>
                <option value="F">Feminino</option>
              </select>
            </label>
            <label class="field">
              <span>Situação</span>
              <select name="deceased">
                <option value="false">Vivo(a)</option>
                <option value="true">Falecido(a)</option>
              </select>
            </label>
          </div>

          <p class="form-error" data-relative-error role="alert" aria-live="polite"></p>

          <div class="edit-actions">
            <button class="btn btn-primary btn-compact" type="submit" data-relative-save>Adicionar</button>
            <button class="btn btn-ghost" type="button" data-relative-cancel>Cancelar</button>
          </div>
        </form>
      </section>
    `
    : '';

  const commentsBlock = isRemote
    ? `
      <section class="comments" aria-labelledby="comments-title">
        <div class="comments-head">
          <h2 class="section-label" id="comments-title">Comentários</h2>
          <p class="comments-sub">Mensagens visíveis para quem faz parte do arquivo.</p>
        </div>

        <form class="comment-form" data-comment-form>
          <label class="field">
            <span>Deixe um comentário</span>
            <textarea name="body" rows="3" placeholder="Escreva uma lembrança, homenagem ou informação..." required></textarea>
          </label>
          <label class="field">
            <span>Foto (opcional)</span>
            <input name="photo" type="file" accept="image/*" />
          </label>
          <p class="form-error" data-comment-error role="alert" aria-live="polite"></p>
          <button class="btn btn-primary btn-compact" type="submit" data-comment-submit>Publicar comentário</button>
        </form>

        <div class="comment-list" data-comment-list>
          <p class="comment-loading">Carregando comentários...</p>
        </div>
      </section>
    `
    : '';

  const html = `
    <article class="profile">
      <a class="back-link" href="#/">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m15 18-6-6 6-6"></path>
        </svg>
        Todas as pessoas
      </a>

      <header class="profile-header">
        <div class="profile-avatar-wrap" data-avatar-wrap>
          ${avatarMarkup(person, 'avatar-lg')}
        </div>

        <div class="profile-title">
          <h1 data-profile-name>${escapeHtml(person.fullName)}</h1>
          <p class="profile-meta">
            <span class="status" data-profile-status>
              <span class="dot${person.deceased ? '' : ' is-alive'}"></span>${escapeHtml(statusLabel(person))}
            </span>
            ${
              person.nickname
                ? `<span class="meta-sep">·</span><span>"${escapeHtml(person.nickname)}"</span>`
                : ''
            }
          </p>
        </div>

        <div class="profile-header-actions">
          <button class="btn btn-outline copy-btn" type="button" data-copy-link aria-live="polite">
            Copiar link
          </button>
        </div>
      </header>

      ${editBlock}

      <section class="profile-tree" data-profile-tree>
        <div class="profile-tree-head">
          <h2 class="section-label">Árvore (3 graus)</h2>
          <a class="btn btn-ghost btn-compact" href="#/arvore/${encodeURIComponent(person.id)}">Ver página da árvore</a>
        </div>
        <p class="muted tree-hint">Netos, avós, tios, irmãos e sobrinhos ao redor desta pessoa.</p>
        ${renderFocusTree(graph, person.id, { radius: 3, compact: true })}
      </section>

      <section class="bio" data-bio-section ${bioParagraphs.length ? '' : 'hidden'}>
        <h2 class="section-label">Biografia</h2>
        <div data-bio-content>
          ${bioParagraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join('')}
        </div>
      </section>

      ${!bioParagraphs.length && isRemote ? '<p class="empty-note bio-empty" data-bio-empty>Nenhuma biografia ainda. Use "Editar perfil" para adicionar.</p>' : ''}

      ${commentsBlock}

      <footer class="profile-footer">
        <span>Registro ${escapeHtml(person.id)}</span>
        ${
          source
            ? `<a href="${escapeHtml(source)}" target="_blank" rel="noopener noreferrer">Fonte: ${escapeHtml(sourceHost)} ↗</a>`
            : '<span>Sem fonte externa</span>'
        }
      </footer>
    </article>
  `;

  function mount(root, { signal }) {
    // copy link
    const copyBtn = root.querySelector('[data-copy-link]');
    let resetTimer = null;
    copyBtn?.addEventListener(
      'click',
      async () => {
        const original = 'Copiar link';
        try {
          await copyText(location.href);
          copyBtn.textContent = 'Link copiado';
          copyBtn.classList.add('is-copied');
        } catch {
          copyBtn.textContent = 'Não foi possível copiar';
        }
        clearTimeout(resetTimer);
        resetTimer = setTimeout(() => {
          copyBtn.textContent = original;
          copyBtn.classList.remove('is-copied');
        }, 2000);
      },
      { signal },
    );

    if (!isRemote) return;

    // edit panel
    const toggle = root.querySelector('[data-edit-toggle]');
    const panel = root.querySelector('[data-edit-panel]');
    const form = root.querySelector('[data-edit-form]');
    const cancel = root.querySelector('[data-edit-cancel]');
    const errorBox = root.querySelector('[data-edit-error]');
    const saveBtn = root.querySelector('[data-edit-save]');

    toggle?.addEventListener('click', () => {
      panel.hidden = !panel.hidden;
      if (!panel.hidden) panel.querySelector('input')?.focus();
    }, { signal });

    cancel?.addEventListener('click', () => {
      panel.hidden = true;
      errorBox.textContent = '';
      form.reset();
    }, { signal });

    form?.addEventListener('submit', async (event) => {
      event.preventDefault();
      errorBox.textContent = '';
      saveBtn.disabled = true;
      saveBtn.textContent = 'Salvando...';

      const fd = new FormData(form);
      const givenName = String(fd.get('givenName') ?? '').trim();
      const surname = String(fd.get('surname') ?? '').trim();
      const notes = String(fd.get('notes') ?? '').trim();
      const deceased = String(fd.get('deceased') ?? 'false') === 'true';
      const email = String(fd.get('email') ?? '').trim().toLowerCase();
      const photoFile = fd.get('photo');
      const file = photoFile instanceof File && photoFile.size > 0 ? photoFile : null;

      try {
        const updated = await updatePersonProfile(person.id, {
          givenName,
          surname,
          notes,
          deceased,
          email,
          photoFile: file,
        });

        // update DOM in place
        const nameEl = root.querySelector('[data-profile-name]');
        if (nameEl) nameEl.textContent = updated.fullName;
        document.title = `${updated.fullName} - Conhecendo a Familia`;

        const avatarWrap = root.querySelector('[data-avatar-wrap]');
        if (avatarWrap) avatarWrap.innerHTML = avatarMarkup(updated, 'avatar-lg');

        const statusEl = root.querySelector('[data-profile-status]');
        if (statusEl) {
          statusEl.innerHTML = `<span class="dot${updated.deceased ? '' : ' is-alive'}"></span>${escapeHtml(statusLabel(updated))}`;
        }

        const bioSection = root.querySelector('[data-bio-section]');
        const bioContent = root.querySelector('[data-bio-content]');
        const bioEmpty = root.querySelector('[data-bio-empty]');
        const paragraphs = noteParagraphs(updated.notes);
        if (paragraphs.length) {
          bioSection.hidden = false;
          bioContent.innerHTML = paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('');
          if (bioEmpty) bioEmpty.hidden = true;
        } else {
          bioSection.hidden = true;
          bioContent.innerHTML = '';
          if (bioEmpty) bioEmpty.hidden = false;
        }

        panel.hidden = true;
        // keep current values in form for next open
        form.querySelector('[name="givenName"]').value = updated.givenName || '';
        form.querySelector('[name="surname"]').value = updated.surname || '';
        form.querySelector('[name="notes"]').value = updated.notes || '';
        form.querySelector('[name="deceased"]').value = updated.deceased ? 'true' : 'false';
        form.querySelector('[name="email"]').value = updated.email || '';
        form.querySelector('[name="photo"]').value = '';
      } catch (err) {
        errorBox.textContent = err?.message || 'Não foi possível salvar.';
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Salvar alterações';
      }
    }, { signal });

    // add relative
    const relToggle = root.querySelector('[data-relative-toggle]');
    const relPanel = root.querySelector('[data-relative-panel]');
    const relForm = root.querySelector('[data-relative-form]');
    const relCancel = root.querySelector('[data-relative-cancel]');
    const relError = root.querySelector('[data-relative-error]');
    const relSave = root.querySelector('[data-relative-save]');
    const relType = root.querySelector('[name="relationType"]');
    const relSex = root.querySelector('[data-relative-sex]');

    function syncRelativeSex() {
      const t = relType?.value;
      if (!relSex) return;
      if (t === 'father' || t === 'son' || t === 'brother') relSex.value = 'M';
      else if (t === 'mother' || t === 'daughter' || t === 'sister') relSex.value = 'F';
      else relSex.value = '';
    }

    relToggle?.addEventListener('click', () => {
      relPanel.hidden = !relPanel.hidden;
      if (!relPanel.hidden) {
        syncRelativeSex();
        relPanel.querySelector('input')?.focus();
      }
    }, { signal });

    relType?.addEventListener('change', syncRelativeSex, { signal });

    relCancel?.addEventListener('click', () => {
      relPanel.hidden = true;
      relError.textContent = '';
      relForm.reset();
      syncRelativeSex();
    }, { signal });

    relForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      relError.textContent = '';
      relSave.disabled = true;
      relSave.textContent = 'Adicionando...';

      const fd = new FormData(relForm);
      const relationType = String(fd.get('relationType') ?? '');
      const givenName = String(fd.get('givenName') ?? '').trim();
      const surname = String(fd.get('surname') ?? '').trim();
      const sex = String(fd.get('sex') ?? '').trim() || null;
      const deceased = String(fd.get('deceased') ?? 'false') === 'true';

      // map UI type to internal type + inferred sex
      const typeMap = {
        father: { relationType: 'parent', sex: 'M' },
        mother: { relationType: 'parent', sex: 'F' },
        son: { relationType: 'child', sex: 'M' },
        daughter: { relationType: 'child', sex: 'F' },
        spouse: { relationType: 'spouse', sex: sex || null },
        brother: { relationType: 'sibling', sex: 'M' },
        sister: { relationType: 'sibling', sex: 'F' },
      };
      const mapped = typeMap[relationType];
      if (!mapped) {
        relError.textContent = 'Selecione um tipo de parentesco válido.';
        relSave.disabled = false;
        relSave.textContent = 'Adicionar';
        return;
      }
      if (!givenName && !surname) {
        relError.textContent = 'Informe ao menos o nome.';
        relSave.disabled = false;
        relSave.textContent = 'Adicionar';
        return;
      }

      try {
        const created = await addRelative({
          personId: person.id,
          relationType: mapped.relationType,
          givenName,
          surname,
          sex: mapped.sex ?? sex,
          deceased,
        });
        relForm.reset();
        // reload to refresh graph/relations; navigate to created person
        window.location.hash = '#/pessoa/' + encodeURIComponent(created.id);
        window.location.reload();
      } catch (err) {
        relError.textContent = err?.message || 'Não foi possível adicionar o parente.';
        relSave.disabled = false;
        relSave.textContent = 'Adicionar';
      }
    }, { signal });

    // spouse current/ex toggle
    root.querySelectorAll('[data-spouse-toggle]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const familyId = btn.getAttribute('data-family-id');
        const makeCurrent = btn.getAttribute('data-make-current') === 'true';
        if (!familyId) return;
        btn.disabled = true;
        btn.textContent = 'Salvando...';
        try {
          await updateFamilySpouseStatus(familyId, { isCurrent: makeCurrent });
          window.dispatchEvent(new HashChangeEvent('hashchange'));
        } catch (err) {
          btn.disabled = false;
          btn.textContent = makeCurrent ? 'Marcar como atual' : 'Marcar como ex-cônjuge';
          alert(err?.message || 'Não foi possível atualizar o relacionamento.');
        }
      }, { signal });
    });

    // comments
    const listEl = root.querySelector('[data-comment-list]');
    const commentForm = root.querySelector('[data-comment-form]');
    const commentError = root.querySelector('[data-comment-error]');
    const commentSubmit = root.querySelector('[data-comment-submit]');

    async function refreshComments() {
      if (!listEl) return;
      try {
        const comments = await listComments(person.id);
        if (!comments.length) {
          listEl.innerHTML = '<p class="empty-note comment-empty">Nenhum comentário ainda. Seja o primeiro a deixar uma lembrança.</p>';
          return;
        }
        listEl.innerHTML = comments.map(commentItem).join('');
      } catch (err) {
        listEl.innerHTML = `<p class="form-error">${escapeHtml(err?.message || 'Não foi possível carregar comentários.')}</p>`;
      }
    }

    refreshComments();

    commentForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      commentError.textContent = '';
      commentSubmit.disabled = true;
      commentSubmit.textContent = 'Publicando...';

      const fd = new FormData(commentForm);
      const body = String(fd.get('body') ?? '').trim();
      const photoFile = fd.get('photo');
      const file = photoFile instanceof File && photoFile.size > 0 ? photoFile : null;

      if (!body) {
        commentError.textContent = 'Escreva um comentário antes de publicar.';
        commentSubmit.disabled = false;
        commentSubmit.textContent = 'Publicar comentário';
        return;
      }

      try {
        await addComment({
          personId: person.id,
          authorEmail: session?.user?.email ?? '',
          authorName: session?.user?.user_metadata?.name || session?.user?.email || '',
          body,
          photoFile: file,
        });
        commentForm.reset();
        await refreshComments();
      } catch (err) {
        commentError.textContent = err?.message || 'Não foi possível publicar o comentário.';
      } finally {
        commentSubmit.disabled = false;
        commentSubmit.textContent = 'Publicar comentário';
      }
    }, { signal });
  }

  return { html, mount };
}
