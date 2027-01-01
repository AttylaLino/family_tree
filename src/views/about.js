import { APP_NAME } from '../config.js';
import { escapeHtml } from '../utils.js';

export function getAboutView() {
  const html = `
    <section class="about">
      <header class="hero">
        <p class="eyebrow">Por que este projeto existe</p>
        <h1>Conhecendo a Família</h1>
        <p class="lede">
          Um lugar para guardar as memórias que constroem a nossa história.
        </p>
      </header>

      <div class="about-body">
        <p>
          Redes sociais são ótimos lugares para guardar momentos, mas onde guardamos as memórias?
          Aquelas que podemos ter dificuldade de resgatar um dia, aquelas que precisamos de mais pessoas
          para construir. Memórias de família.
        </p>

        <p>
          O <strong>${escapeHtml(APP_NAME)}</strong> nasceu com o objetivo de registrar essas memórias de longo prazo
          da família Sousa e das famílias relacionadas — histórias, fotos, lembranças e conexões que merecem
          um lugar calmo e duradouro, fora da correria das redes.
        </p>

        <p>
          É impressionante o poder de lembrar. Boas memórias e recordações ajudam a construir propósito
          para o futuro. E por que não usar este portal como uma desculpa para ligar para alguém com quem
          você não fala há muito tempo?
        </p>

        <p class="about-closing">
          Cada perfil é um convite para lembrar, completar e compartilhar.
        </p>
      </div>
    </section>
  `;

  return { html, mount() {} };
}
