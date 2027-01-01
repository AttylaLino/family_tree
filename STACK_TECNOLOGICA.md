# Stack Tecnológica — Considerações Técnicas e Arquiteturais

> **Data da verificação:** 28/12/2026  
> **Referência analisada:** repositório `AttylaLino/fichas-que-caem` (branch `main`, commit `b0d7a1c`)  
> **Escopo deste documento:** exclusivamente stack, ferramentas, versões, integrações e decisões tecnológicas. Não contém requisitos funcionais.

---

## 1. Visão geral da stack

O projeto é uma **SPA (Single Page Application) estática**, construída com React + TypeScript + Vite, que conversa diretamente com um **BaaS (Backend as a Service)** — Supabase — sem servidor de aplicação próprio, e é hospedada como arquivos estáticos no **GitHub Pages**.

```text
┌──────────────────────────────────────────────────────────┐
│ NAVEGADOR (Cliente)                                      │
│ React 18 + TypeScript + React Router (HashRouter)         │
│ CSS puro (Custom Properties) + react-wordcloud / d3-cloud │
└───────────────┬─────────────────────────┬────────────────┘
                │ HTTPS (REST / PostgREST) │ WSS (WebSocket / Realtime)
                ▼                         ▼
┌──────────────────────────────────────────────────────────┐
│ SUPABASE (BaaS)                                          │
│ PostgreSQL + Row Level Security (RLS) + Realtime Server  │
└──────────────────────────────────────────────────────────┘

HOSPEDAGEM ESTÁTICA: GitHub Pages (servido via HTTPS, sem servidor Node em produção)
BUILD/DEPLOY:       GitHub Actions (ubuntu-latest + Node.js -> gera pasta dist/)
```

**Implicação arquitetural principal:** em produção não existe processo Node.js rodando. Todo código JavaScript/TypeScript é compilado em build time (Vite) para arquivos `.js` e `.css` estáticos. O "backend" é integralmente delegado ao Supabase (PostgreSQL, PostgREST e Realtime).

---

## 2. Stack instalada/declarada no projeto de referência

| Camada | Pacote / Tecnologia | Range em `package.json` | Versão no lockfile | Função na stack |
|---|---|---|---|---|
| **Runtime de build (local)** | Node.js | — | Instalado local: **`v24.15.0`** | Executa Vite, TypeScript e npm |
| **Gerenciador de pacotes** | npm | — | Instalado local: **`11.12.1`** | Instalação de dependências e scripts (`package-lock.json` v3) |
| **Linguagem** | TypeScript | `^5.2.2` | `5.9.3` | Tipagem estática e checagem em build (`tsc`) |
| **Biblioteca UI** | `react` / `react-dom` | `^18.2.0` | `18.3.1` | Renderização de componentes e reconciliação no DOM |
| **Roteamento SPA** | `react-router-dom` | `^6.21.0` | `6.30.3` | Roteamento client-side (`HashRouter` em `src/main.tsx`) |
| **Bundler / Dev Server** | `vite` | `^5.0.8` | `5.4.21` | Servidor de desenvolvimento com HMR e build de produção (Rollup) |
| **Plugin Vite** | `@vitejs/plugin-react` | `^4.2.1` | `4.7.0` | Transformação JSX/TSX e Fast Refresh |
| **Cliente BaaS** | `@supabase/supabase-js` | `^2.39.0` | `2.101.1` | Comunicação HTTP com PostgREST e WebSocket com Supabase Realtime |
| **Nuvem de palavras (UI)** | `react-wordcloud` | `^1.2.7` | `1.2.7` | Componente React wrapper que renderiza a nuvem |
| **Layout da nuvem** | `d3-cloud` | `^1.2.7` | `1.2.9` | Algoritmo de posicionamento sem sobreposição das palavras (D3) |
| **Estilização** | CSS nativo + Custom Properties | — | Nativo do navegador | Tokens em `:root` (`src/index.css`), CSS por componente, `@media` para tema escuro e `prefers-reduced-motion` |
| **Linter** | `eslint` | `^8.55.0` | `8.57.1` | Análise estática de código (`.eslintrc.json`, formato legado) |
| **Parser/regras TS** | `@typescript-eslint/parser` e `plugin` | `^6.14.0` | série 6.x | Integração TypeScript ao ESLint |
| **Plugins React ESLint** | `eslint-plugin-react-hooks` / `react-refresh` | `^4.6.0` / `^0.4.5` | série 4.6 / 0.4 | Regras de Hooks e validação de Fast Refresh |
| **Banco de dados** | PostgreSQL (Supabase) | — | Gerenciado pelo Supabase | Tabela `feedbacks`, constraints, índices, RLS e publicação `supabase_realtime` |
| **CI/CD e Hosting** | GitHub Actions + GitHub Pages | — | Actions `v4` | Build em `ubuntu-latest` e publicação de artefato estático |

**Ausências relevantes na stack atual:**
- Sem biblioteca de UI kit (Material UI, Ant Design etc.) e sem framework CSS (Tailwind, Bootstrap) — 100% CSS artesanal.
- Sem gerenciador de estado global (Redux, Zustand, Context API complexo) — estado local com `useState`/`useCallback`/`useEffect`.
- Sem biblioteca de validação de schema em runtime (Zod, Yup) — validações manuais em `if`.
- Sem framework de testes instalado (Vitest, Jest, Playwright ausentes em `devDependencies`).
- Sem ORM (Prisma, Drizzle) — acesso via query builder do `@supabase/supabase-js`.
- Sem backend customizado (Express, Nest, Fastify) e sem Docker.

---

## 3. Considerações tecnológicas por camada

### 3.1 Runtime Node.js e gerenciamento de pacotes (npm)

**Estado atual:**
- Máquina local com **Node `v24.15.0`** e **npm `11.12.1`**.
- Workflow de CI configurado com `node-version: '20'`. Segundo o cronograma oficial do Node.js (`nodejs/Release`), **Node 20 chegou ao EOL em 30/04/2026**, portanto está sem suporte de segurança na data atual.
- Cronograma oficial LTS consultado:
  - Node 20 (Iron): fim em **30/04/2026** (EOL).
  - Node 22 (Jod): manutenção LTS até **30/04/2027**.
  - Node 24 (Krypton): LTS até **30/04/2028** (instalado localmente, testado com build aprovado).
  - Node 26 (Lithium): Active LTS desde **28/10/2026** (até 30/04/2029).

**Considerações:**
1. **Padronização local × CI:** local e GitHub Actions devem usar a mesma major do Node (`node-version: '24'` no workflow + arquivo `.nvmrc` com `24` + campo `"engines": { "node": ">=24 <25" }` em `package.json`). Divergência de Node/npm causa diferenças de lockfile (`lockfileVersion`) e comportamento do bundler.
2. **Vite 5 × Node 24/26:** o build com Vite 5.4.21 passou no Node 24.15.0. Se optar por subir para Node 26 ou linhas muito recentes, o caminho tecnologicamente mais saudável é atualizar junto o Vite para uma linha mantida (Vite 5 já tem suporte restrito) em vez de combinar bundler antigo com runtime novo indefinidamente.

**Problema crítico encontrado — `package-lock.json` com registry corporativo:**
- O `package-lock.json` commitado contém **292 URLs `resolved`** apontando para `http://nexus.petrobras.com.br/nexus/repository/npm-all/...`.
- O registry global configurado na máquina do usuário está correto (`https://registry.npmjs.org/`); o problema está **gravado dentro das entradas `resolved` do lockfile**, que têm precedência sobre `--registry`.
- Fora da rede/VPN da Petrobras, esses hosts não resolvem (`ENOTFOUND`) e `npm ci` falha (no npm 11.12.1 ocorreu ainda o erro interno `Exit handler never called!` após esgotar retries).
- Isso explica os passos incomuns do workflow `deploy.yml` atual: ele roda `rm -f package-lock.json` e `npm install` justamente para ignorar essas URLs.

**Recomendação tecnológica para lockfile:**
- Lockfile existe para **reprodutibilidade**; apagá-lo no CI transforma cada build em resolução diferente de versões (`^`), aumentando risco de quebras súbitas em produção.
- Corrigir o lockfile na fonte (reescrevendo `resolved` para o registry oficial) e voltar a usar **`npm ci`** (mais rápido que `npm install`, não modifica o lockfile e aborta se `package.json` e lockfile divergirem):
  ```bash
  npm install --package-lock-only --registry=https://registry.npmjs.org --ignore-scripts
  ```
- Manter cache de pacotes via `actions/setup-node@v4` com `cache: npm` em vez de `npm cache clean --force` (limpar cache a cada build só aumenta tempo de CI).

**Peculiaridade Windows encontrada (PowerShell):**
- A política de execução do Windows bloqueia `npm.ps1` (`PSSecurityException: UnauthorizedAccess`), embora `node.exe` execute normalmente.
- `npm.cmd` contorna isso imediatamente sem mexer no sistema. Alternativa persistente por usuário: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

### 3.2 TypeScript e configuração de compilação

- **`tsconfig.json` atual:** `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `target: ES2020`, `moduleResolution: bundler`, `isolatedModules: true`, `noEmit: true`, `jsx: react-jsx`.
- **Avaliação:** configuração moderna e adequada a Vite. `moduleResolution: bundler` delega resolução de imports ao Vite, e `isolatedModules: true` garante compatibilidade com transpilação arquivo a arquivo (esbuild, usado pelo Vite).
- **`npm run build` atual (`tsc && vite build`):** executa typecheck completo antes de empacotar. Como `noEmit` está ativo, `tsc` serve só de checador de tipos — correto. Para CLIs/scripts é preferível `tsc --noEmit` explícito por clareza.
- **Tipagem de variáveis de ambiente:** `src/vite-env.d.ts` deve declarar a interface `ImportMetaEnv` com `VITE_SUPABASE_URL: string` e `VITE_SUPABASE_ANON_KEY: string`, evitando `any` em `import.meta.env`.
- **Tipos do Supabase:** hoje `src/types/index.ts` tem interfaces manuais (`Feedback`, `InsertFeedback`), que podem divergir do banco real. A stack oficial Supabase fornece geração automática a partir do schema PostgreSQL (`supabase gen types typescript`) e uso de `createClient<Database>()` — elimina dessincronia entre SQL e TypeScript.

### 3.3 React 18 e dependências de UI legadas (`react-wordcloud`)

- **Conflito de `peerDependencies` verificado:**
  - `react-wordcloud@1.2.7` declara `peerDependencies: { "react": "^16.13.0" }`.
  - O projeto usa React `18.3.1`. Sem configuração especial, o npm 7+ trata isso como `ERESOLVE` (erro de peer dependency).
  - Por isso o projeto tem `.npmrc` com **`legacy-peer-deps=true`** — que desativa globalmente a checagem de peer dependencies em **todos** os pacotes, não só no `react-wordcloud` (efeito colateral: pode mascarar conflitos futuros de outras bibliotecas).
- **Idade e manutenção do pacote:**
  - Última publicação no npm: **08/08/2020** (`1.2.7`), sem novas versões desde então.
  - Arrasta dependências antigas: `tippy.js ^6.2.6`, `d3-selection 1.4.2` (preso na v1 enquanto o ecossistema D3 já está na v3+), `lodash.debounce` etc.
  - É **CommonJS/bundle pré-empacotado** pesado para o navegador — contribui para o chunk único de **544,13 kB** (aviso de >500 kB do Vite).
- **Alternativas tecnológicas de stack para visualização de nuvem de palavras:**
  1. **`d3-cloud` direto com componente React próprio (recomendado):** o `d3-cloud` já é dependência do projeto. Escrever um componente fino que chama `cloud().words(...)` e renderiza `<text>` em SVG (ou `<canvas>`) remove o wrapper parado de 2020, elimina `legacy-peer-deps`, reduz o bundle e deixa o posicionamento tipado sob seu controle.
  2. **`react-wordcloud` mantido apenas temporariamente:** aceitável no curto prazo em React 18 (o bundle dele usa hooks e SVG/canvas — a verificação local não encontrou `findDOMNode` no módulo principal), mas **não é seguro assumir compatibilidade com React 19** sem testar.

### 3.4 Roteamento e hospedagem estática (`HashRouter` × `BrowserRouter`)

- **Fato técnico do GitHub Pages:** o servidor estático do GitHub Pages resolve o path do URL diretamente no sistema de arquivos publicado. Se uma pessoa acessar ou recarregar `/fichas-que-caem/sessao/1`, o servidor procura esse diretório e devolve **404**, a menos que exista um arquivo `404.html` especial ou rewrite SPA (que o Pages **não tem** nativamente).
- **Solução adotada no código atual:** `HashRouter` em `src/main.tsx`. O fragmento após `#` nunca é enviado ao servidor HTTP — `https://usuario.github.io/repo/#/sessao/1` sempre busca apenas `/repo/` no servidor e deixa `/sessao/1` para o React Router no navegador.
- **Configuração `base` do Vite (`vite.config.ts`):**
  - Atual: fixo em `base: '/fichas-que-caem/'`. Se o repositório for renomeado, bifurcado (fork) ou publicado em domínio customizado, os links de assets quebram até editar o arquivo.
  - Alternativas tecnológicas:
    - `base: './'` — com `HashRouter` funciona em qualquer subpasta do Pages sem conhecer o nome do repositório (a base URL do documento não muda com navegação de hash);
    - ou `base: process.env.VITE_BASE_PATH || './'` parametrizável no CI.

### 3.5 Supabase (PostgreSQL, PostgREST, RLS e Realtime)

**Como a stack funciona tecnicamente:**
- O navegador **não abre conexão TCP direta com PostgreSQL**. Ele fala:
  - **HTTPS/REST** com **PostgREST** (API automática gerada a partir do schema `public`) para `select` e `insert`;
  - **WebSocket seguro (`wss://`)** com o serviço **Supabase Realtime** para receber eventos de mudança no banco (`postgres_changes`).
- **Chave `anon` / `publishable` no frontend:**
  - `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` são **públicas por arquitetura** (embutidas no bundle JS). Qualquer pessoa pode abrir o DevTools e copiá-las.
  - O controle de acesso da stack reside inteiramente no **Row Level Security (RLS)** do PostgreSQL, não na ocultação da chave.
  - `SUPABASE_SERVICE_ROLE_KEY` **ignora RLS** e jamais pode ser colocada em variável `VITE_*` — só em ambiente servidor (ex.: Supabase Edge Functions).
- **Build-time embedding do Vite:** qualquer variável prefixada por `VITE_` é substituída estaticamente como string literal durante `vite build`. Consequência tecnológica: **alterar um Secret no GitHub não muda o site até rodar um novo build/deploy**.
- **RLS e Realtime juntos:**
  - Para um cliente anônimo receber eventos de `postgres_changes` em `feedbacks`, a política `SELECT` precisa autorizar a leitura da linha. O Supabase Realtime verifica RLS por assinante.
  - No projeto atual, `SELECT` e `INSERT` são `TO public USING (true)` — ou seja, a API REST pública aceita leitura total e escrita irrestrita dentro do limite de `CHECK` da tabela (500 caracteres e `session_id` 1–4).
- **Performance de Realtime na stack atual:**
  - `src/lib/supabase.ts` configura `realtime.params.eventsPerSecond: 10` (limite de mensagens processadas por segundo no cliente).
  - Em `WordCloudDisplay.tsx`, cada evento `INSERT` dispara `loadFeedbacks()` (`SELECT *` completo). Isso gera **N requisições HTTP completas** sob rajadas de inserções (efeito cascata / amplificação de leitura), desperdiçando banda e CPU no Postgres.
  - Abordagem tecnicamente adequada nesta stack: consumir o registro de `payload.new` diretamente (já vem no evento Realtime), mantendo lista em memória com deduplicação por `id` e recomputação do layout com throttle/debounce (ex.: a cada 500–1000 ms).
- **Restrição de rede corporativa:**
  - Redes corporativas com proxy (como redes empresariais) às vezes permitem HTTPS normal mas bloqueiam ou derrubam WebSockets (`wss://`), causando falha silenciosa de atualização em tempo real.
  - Polling periódico via HTTPS (`setInterval` chamando PostgREST a cada 10–15 s) usa apenas HTTPS padrão e funciona como fallback de transporte quando o canal Realtime reporta erro/timeout.
- **Manutenção de scripts SQL:**
  - `supabase-setup.sql` atual não é idempotente (`CREATE POLICY` sem `DROP POLICY IF EXISTS` e `ALTER PUBLICATION ... ADD TABLE` sem checar `pg_publication_tables` falham na segunda execução).
  - Para evoluir schema na stack Supabase sem editar manualmente tabelas pelo Dashboard, o padrão tecnológico é **Supabase CLI + migrations versionadas** (`supabase/migrations/*.sql`), mantendo o banco reproduzível.

### 3.6 Estilização: CSS puro com Custom Properties

- **Abordagem atual:** folhas `.css` importadas por componente/página + variáveis globais em `:root` (`src/index.css`).
- **Vantagens nesta stack:**
  - Zero overhead de runtime JS (diferente de CSS-in-JS em runtime como styled-components clássico);
  - O próprio navegador aplica temas instantaneamente via troca de variáveis CSS;
  - Integração nativa com media queries do sistema (`prefers-color-scheme: dark` e `prefers-reduced-motion`) sem JS extra;
  - Escopo de build simples pelo Vite (CSS extraído para um `.css` minificado de 25,25 kB / 4,74 kB gzip).
- **Limitações tecnológicas a considerar:**
  - Importar CSS global por componente não cria escopo automático (nomes de classe podem colidir entre páginas se repetidos; CSS Modules — suportado nativamente pelo Vite via `*.module.css` — daria escopo local sem trocar de stack);
  - Ausência de design tokens centralizados para estados de cor (verde de sucesso, vermelho de erro) fora da paleta arco-íris decorativa.

### 3.7 Linter e ferramentas de qualidade

- **ESLint 8.57.1** está instalado com `.eslintrc.json` (eslintrc legado).
  - ESLint 8 chegou ao **EOL em 12/10/2024**. A própria instalação emite warnings de depreciação para `eslint@8.57.1`, `glob@7`, `rimraf@3` e `inflight`.
  - `@typescript-eslint` 6.x é anterior às versões atuais (v8+) alinhadas ao TypeScript 5.9 e ESLint 9.
- **Para stack nova (mesma linha tecnológica):**
  - ESLint 9 com **flat config** (`eslint.config.js`) + `@typescript-eslint` v8 + `eslint-plugin-react-hooks` v5;
  - `npm run lint` com `--max-warnings 0` + `tsc --noEmit` como etapas separadas de checagem.
- **Testes (stack ausente hoje):**
  - **Vitest** é a escolha natural para projetos Vite: reutiliza a configuração e o pipeline de transformação do próprio Vite (diferente do Jest, que exige configuração paralela de ts-jest/babel para ESM/TSX);
  - **Playwright** para testes E2E em navegadores reais (Chromium, Firefox, WebKit), integrando-se bem a projetos estáticos servidos por `vite preview`.

### 3.8 CI/CD (GitHub Actions) e GitHub Pages

- **Modelo de publicação correto na stack GitHub Pages moderna:** deploy por **artefato de build** (não commitando `dist/` em branch `gh-pages`).
  - `actions/upload-pages-artifact@v3` empacota `./dist` e `actions/deploy-pages@v4` publica via API do Pages.
  - Autenticação via **OIDC** do próprio GitHub Actions (`id-token: write` + `pages: write`), sem precisar gerar Personal Access Token manual.
- **Segurança de secrets no workflow:** o workflow atual passa `secrets.VITE_SUPABASE_URL` e `secrets.VITE_SUPABASE_ANON_KEY` no bloco `env` do passo de build — correto para o modelo Vite. Falta apenas checar se estão preenchidos antes de compilar.
- **Controle de concorrência:** adicionar `concurrency: { group: pages, cancel-in-progress: false }` impede dois deploys simultâneos corromperem o ambiente Pages quando há pushes seguidos.

---

## 4. Diagnóstico de build e estado atual da publicação

### 4.1 Resultados locais verificados
- **Instalação via lockfile (`npm ci`):** falha por causa das 292 URLs do Nexus Petrobras (`ENOTFOUND`).
- **Instalação via registry oficial sem tocar o lockfile (`npm install --package-lock=false --registry=https://registry.npmjs.org`):** sucesso em ~21 s, `package-lock.json` preservado intacto no Git.
- **Build (`npm run build`):** sucesso (`exit 0`), 539 módulos transformados em ~4,8 s.
  - `dist/index.html`: 0,66 kB (0,39 kB gzip)
  - CSS: 25,25 kB (4,74 kB gzip)
  - JS único: **544,13 kB (167,62 kB gzip)** — dispara warning `Some chunks are larger than 500 kB after minification`.
- **Lint (`npm run lint`):** sucesso (`exit 0`), 0 erros/warnings.

**Reduzindo o bundle na stack Vite/Rollup (sem mudar de framework):**
- Code splitting por rota com `React.lazy()` + `<Suspense>` para `ResultsPage` (a biblioteca de nuvem/D3 só carrega quando alguém abre resultados).
- Separação de vendors em `build.rollupOptions.output.manualChunks` (ex.: `react`/`react-dom` num chunk, `@supabase/supabase-js` em outro).

### 4.2 Estado real do deploy no GitHub (verificado via API em 28/12/2026)
- URL `https://attylalino.github.io/fichas-que-caem/` responde **HTTP 200** e serve um build Vite (`index-CDi7Ta2P.js` de ~507 kB) com URL do Supabase embutida.
- **Porém:**
  - `.github/workflows/deploy.yml` está `active` no GitHub, porém a API reporta **`total_count: 0` execuções de workflow** e **0 deployments** do repositório, apesar de pushes recentes na `main`.
  - A configuração do Pages retorna `build_type: "workflow"` junto com `source: { branch: "main", path: "/" }` — combinação inconsistente que deve ser alinhada em **Settings → Pages → Source = GitHub Actions**.
  - O bundle publicado é **anterior às correções de `HashRouter`** presentes na `main` atual — ou seja, o código corrigido está no GitHub, mas não está sendo publicado automaticamente.

---

## 5. Matriz de decisões tecnológicas (resumo)

| Componente | Situação técnica atual | Recomendação tecnológica | Impacto |
|---|---|---|---|
| Node.js no CI | `node-version: '20'` (**EOL 30/04/2026**) | **`node-version: '24'`** (LTS até 04/2028) alinhado ao `.nvmrc` local | Segurança, paridade local × CI |
| `package-lock.json` | 292 URLs `http://nexus.petrobras.com.br` | Regenerar `resolved` no `registry.npmjs.org` e usar **`npm ci`** no CI | Reprodutibilidade e build fora da VPN |
| Instalação npm no PowerShell | `npm.ps1` bloqueado pela Execution Policy | Usar **`npm.cmd`** (ou `RemoteSigned` em `CurrentUser`) | Comandos funcionam no terminal Windows |
| React | `18.3.1` | **Manter React 18** enquanto usar libs legadas de nuvem | Evita quebra de peer compatibility |
| `react-wordcloud` | `1.2.7` de 2020, peer React `^16`, exige `legacy-peer-deps=true` | Médio prazo: **`d3-cloud` direto** com componente próprio; curto prazo: manter com `legacy-peer-deps` documentado | Menos peso no bundle, sem `.npmrc` permissivo global |
| Nuvem de palavras / layout | Recompute refaz `SELECT *` a cada evento Realtime | Ler `payload.new` incrementalmente + throttle no cliente | Menos carga no Postgres e menos travamentos |
| Roteamento | `HashRouter` no código, mas Pages publicado com build antigo | **Manter `HashRouter`** no GitHub Pages | Links/QR Codes não geram 404 no servidor estático |
| `base` do Vite | Hardcoded `/fichas-que-caem/` | `process.env.VITE_BASE_PATH \|\| './'` | Portabilidade entre repos/forks/domínios |
| Tipos do banco | Interfaces TS manuais | `supabase gen types` + `createClient<Database>` | Sincronia automática schema × código |
| CSS | CSS puro + Custom Properties (global por import) | **Manter**; opcionalmente migrar para `*.module.css` se crescer | Zero custo de runtime; evita colisão de classes |
| ESLint | `8.57.1` (EOL) + config legada | Migrar para **ESLint 9 flat config** + `@typescript-eslint` v8 | Toolchain suportada, menos warnings |
| Testes | Inexistentes | **Vitest** (unitários, integra com Vite) + **Playwright** (E2E) | Cobertura integrada ao bundler Vite |
| CI workflow | Apaga lockfile, limpa cache, `npm install` | **`npm ci`**, `cache: npm`, jobs de `lint`/`typecheck`/`build` | Builds rápidos e determinísticos |
| GitHub Pages | Build por artefato configurado de forma mista (`branch` + `workflow`) e 0 runs | **Source = GitHub Actions** explícito, `upload-pages-artifact@v3` + `deploy-pages@v4`, `concurrency: pages` | Publicação automática da `main` funcionando |
