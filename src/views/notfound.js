export function getNotFoundView() {
  const html = `
    <section class="not-found">
      <p class="eyebrow">Perfil não encontrado</p>
      <h1>Essa pessoa não está no arquivo.</h1>
      <p class="lede">O link pode estar incorreto ou o registro foi removido do GEDCOM.</p>
      <a class="btn btn-outline" href="#/">Voltar para todas as pessoas</a>
    </section>
  `;

  return { html };
}
