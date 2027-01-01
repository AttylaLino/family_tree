# SPEC Geral — Aplicações Web de Feedback e Participação em Tempo Real para Eventos

> **Versão:** 1.0  
> **Data de elaboração:** 28/12/2026  
> **Origem:** Derivada da análise técnica do repositório [`AttylaLino/fichas-que-caem`](https://github.com/AttylaLino/fichas-que-caem)  
> **Objetivo:** Servir como especificação reutilizável (template de arquitetura, requisitos, banco de dados e DevOps) para criar projetos do mesmo tipo: aplicações web de participação anônima ao vivo em eventos, com visualização agregada em tempo real (ex.: nuvem de palavras).

---

## Como usar este documento

1. Este spec define o **padrão para projetos novos ou reescritas** desta família de aplicações. O diagnóstico do código atual de `fichas-que-caem` está separado no **Apêndice A**.
2. Textos entre chaves duplas, como `{{NOME_EVENTO}}` e `{{SLUG_REPO}}`, são **parâmetros de instanciação** (ver Seção 15).
3. Convenções normativas:
   - **DEVE / DEVE NÃO:** requisito obrigatório.
   - **RECOMENDADO:** prática padrão fortemente aconselhada; desvio exige justificativa registrada.
   - **PODE:** opcional, dependendo do evento.

---

## 1. Identificação do arquétipo e visão do produto

### 1.1 Arquétipo
**Live Event Feedback & Collective Visualization** — SPA (Single Page Application) leve, pública e anônima para coleta de percepções em tempo real durante sessões/palestras/momentos de um evento, com painel de agregação visual (nuvem de palavras, mural ou ranking) exibido no próprio celular do participante e/ou projetado em telão.

### 1.2 Problema que resolve
- Dar voz a todos os participantes simultaneamente, sem fila para microfone e sem constrangimento.
- Permitir participação em menos de 30 segundos via link ou QR Code, **sem login, cadastro ou instalação de app**.
- Transformar centenas de mensagens curtas em uma visualização coletiva compreensível à distância.
- Separar momentos/temas do evento em **sessões independentes**.

### 1.3 Quando usar e quando NÃO usar
| Use este padrão para... | NÃO use este padrão (sem adaptações de backend/segurança) para... |
|---|---|
| Pesquisas instantâneas de clima, aprendizados e percepções em eventos | Votações eleitorais oficiais ou decisões com valor jurídico (sem autenticação forte) |
| Brainstorming anônimo com agregação visual simples | Armazenamento de dados sensíveis de saúde/identidade ou segredos corporativos |
| Murais e nuvens de palavras em tempo real para dezenas a algumas centenas de pessoas por sala | Sistemas transacionais financeiros, gamificação com premiação auditável ou chat moderado em tempo real de alta complexidade |

---

## 2. Escopo

### 2.1 Escopo do MVP (obrigatório)
- Página inicial do evento com lista de sessões configuráveis.
- Página de coleta anônima por sessão (texto livre com limite de caracteres).
- Página de resultados por sessão com nuvem de palavras, contador e atualização automática em tempo real.
- Modo de projeção (tela cheia) otimizado para telão.
- Tema visual personalizável por variáveis CSS e textos do evento centralizados.
- Banco PostgreSQL com Row Level Security (RLS) configurado e script SQL idempotente de setup.
- Deploy estático automatizado via GitHub Actions para GitHub Pages.

### 2.2 Fora do escopo do MVP (extensões recomendadas para v2)
- Login de participantes, perfis ou histórico individual por usuário.
- Outros formatos de pergunta (múltipla escolha, enquetes com votação única, quiz com ranking).
- Painel administrativo completo com autenticação (no MVP, gestão operacional pode ser feita via SQL autenticado no Dashboard do Supabase + Edge Function para ações pontuais).
- Exportação avançada de relatórios (no MVP basta exportar CSV via SQL/Dashboard ou script).
- Tradução simultânea multi-idioma da interface em tempo real.

---

## 3. Personas e jornadas

| Persona | Objetivo | Necessidades-chave |
|---|---|---|
| **Participante anônimo** | Enviar sua percepção rapidamente pelo celular | Acesso por QR/link, zero fricção, interface mobile-first, confirmação visual imediata, privacidade clara |
| **Facilitador / Organizador** | Conduzir a dinâmica e gerenciar o momento | Controlar quando coleta e resultados estão abertos, limpar dados de teste antes do evento, ver estado da sessão |
| **Tela de projeção (Telão)** | Exibir o resultado coletivo à platéia | Alta legibilidade de longe, atualização em tempo real suave, tela cheia estável, suporte a `Escape`, sem elementos que distraiam |
| **Administrador técnico** | Publicar e manter o app no ar | Build reproduzível (`npm ci`), secrets isolados nos GitHub Secrets, monitoramento de erros de API/Realtime |

---

## 4. Stack tecnológica padrão

| Camada | Tecnologia padrão | Versão / referência | Justificativa e regras |
|---|---|---|---|
| **Runtime de build** | Node.js LTS | **Node 24 LTS (Krypton)** — suportado até 30/04/2028 | Alinha ambiente local e CI. **Não usar Node 20** (`end=2026-04-30`, já em EOL). Fixar em `.nvmrc`, `engines` no `package.json` e `actions/setup-node`. |
| **Linguagem** | TypeScript | `^5.x` com `"strict": true` | Tipagem de ponta a ponta (banco, serviços, componentes). |
| **UI / Renderização** | React + React DOM | `^18.2.0` (React 18) | Compatível com as bibliotecas de nuvem de palavras atuais. **React 19 só após validação explícita** da biblioteca de visualização (não assumir compatibilidade). |
| **Build / Bundler / Dev Server** | Vite + `@vitejs/plugin-react` | Vite `^5.4` (ou linha estável validada) | Rápido, gera SPA estática compatível com GitHub Pages. |
| **Roteamento** | `react-router-dom` com **`HashRouter`** | v6 | Obrigatório no GitHub Pages para evitar `404` ao abrir/recarregar links diretos, pois o Pages não faz rewrite SPA para `/index.html`. |
| **Backend / BaaS** | Supabase (`@supabase/supabase-js`) | `^2` | PostgreSQL gerenciado, RLS nativo, WebSockets (Realtime), Edge Functions e Auth (para organizador) sem servidor próprio. |
| **Visualização (Nuvem de palavras)** | **Opção A (Recomendada): `d3-cloud` direto + componente SVG próprio**<br>**Opção B (Legado compatível): `react-wordcloud` + `d3-cloud`** | `d3-cloud` `^1.2.x`<br>`react-wordcloud` `1.2.7` | A Opção A elimina wrapper parado desde 08/08/2020, remove a exigência de `legacy-peer-deps=true` (o `react-wordcloud` declara peer `react: ^16.13.0`), reduz bundle e dá controle total sobre a11y/tema. Se usar Opção B, manter React 18 e `.npmrc` `legacy-peer-deps=true` documentado. |
| **Estilização** | CSS puro com Custom Properties (Design Tokens) | Arquivos `.css` por componente + tokens globais | Leve, zero runtime CSS-in-JS, fácil trocar paleta/tema do evento e suportar modo claro/escuro. |
| **Qualidade / Lint** | TypeScript (`typecheck`) + ESLint | ESLint 9 (flat config) recomendado para projetos novos; ESLint 8.x apenas para paridade legada (EOL desde 12/10/2024) | `npm run lint` com `--max-warnings 0` e `tsc --noEmit` obrigatórios no CI. |
| **Testes** | Vitest + Testing Library + Playwright | Versões estáveis compatíveis com Vite | Obrigatórios neste spec (estavam ausentes no projeto original). |
| **Hospedagem / CI/CD** | GitHub Pages + GitHub Actions | `actions/checkout@v4`, `actions/setup-node@v4`, `actions/upload-pages-artifact@v3`, `actions/deploy-pages@v4` | Hospedagem estática gratuita, HTTPS nativo, deploy por artefato (`build_type: workflow`), sem backend dedicado. |

---

## 5. Configuração por evento (Regra de Ouro: fonte única de verdade)

> **Regra crítica:** textos do evento, número de sessões, ordem, perguntas, limites de caracteres, stopwords e cores **NÃO DEVEM** ficar duplicados em `HomePage`, `SessionPage`, `ResultsPage` e `supabase-setup.sql`.

### 5.1 Onde configurar
Toda personalização de instância DEVE viver em:
1. **`src/config/event.ts`** — textos institucionais, lista ordenada de sessões, limites, preferências visuais.
2. **`src/styles/tokens.css`** (ou `:root` em `src/index.css`) — paleta, raios, sombras, tipografia.
3. **`src/config/stopwords.ts`** — stopwords por idioma + termos específicos do evento a ignorar.
4. **Banco de dados (`sessions` + `events`)** — estado dinâmico de negócio: coleta aberta/fechada e resultados visíveis/ocultos. A lista de sessões válidas no banco vem de **tabela com chave estrangeira (`FOREIGN KEY`)**, NUNCA de `CHECK (session_id <= 4)` fixo em código SQL.

### 5.2 Exemplo de `src/config/event.ts`
```ts
export interface SessionConfig {
  id: number;              // identificador público usado na URL (1..N)
  position: number;        // ordem de exibição
  title: string;           // pergunta principal da sessão
  subtitle: string;        // momento do evento
  description: string;     // contexto exibido ao participante
  placeholder: string;     // exemplo no textarea
}

export const eventConfig = {
  slug: '{{EVENT_SLUG}}',  // ex.: 'congresso-dei-2027'
  name: '{{NOME_EVENTO}}',
  description: 'Compartilhe suas percepções de forma anônima.',
  locale: 'pt-BR',
  maxFeedbackLength: 500,
  minWordLength: 3,        // ignora palavras com menos de 3 letras
  maxWordsRendered: 100,   // limita quantidade de palavras na nuvem (performance/legibilidade)
  analytics: false,        // MVP não coleta analytics de terceiros
  sessions: [
    // Instanciar conforme {{SESSOES}}, ex.:
    // { id: 1, position: 1, title: 'O que você espera deste evento?', subtitle: 'Abertura', ... }
  ] satisfies SessionConfig[],
} as const;

export function findSessionConfig(sessionId: number): SessionConfig | undefined {
  return eventConfig.sessions.find((s) => s.id === sessionId);
}
```

- **Validação de rota:** `SessionPage` e `ResultsPage` DEVEM validar `sessionId` usando `findSessionConfig(sessionId)` (nunca hardcodar `sessionNumber > 4`).
- **HomePage:** DEVE renderizar os cards fazendo `map` sobre `eventConfig.sessions` ordenado por `position`.

---

## 6. Requisitos Funcionais (RF)

### RF-01 — Página inicial (`/`)
- Exibir `{{NOME_EVENTO}}`, descrição curta e aviso explícito: participação anônima.
- Listar cards para cada sessão configurada com botão "Enviar feedback" e link/botão "Ver resultados".
- Opcionalmente refletir estado da sessão (ex.: badge "Coleta encerrada") quando essa informação for consultada de `events`/`sessions`.

### RF-02 — Coleta de feedback (`/sessao/:sessionId`)
- Validar `:sessionId` contra `eventConfig.sessions`. Se inválido ou inexistente, exibir tela amigável "Sessão não encontrada" com link de retorno (sem quebrar layout).
- Renderizar título (`title`), subtítulo (`subtitle`), descrição (`description`) e `placeholder` da sessão.
- Campo `<textarea>` com:
  - `<label>` acessível (pode ser visualmente oculto com `.sr-only`);
  - `maxLength={eventConfig.maxFeedbackLength}`;
  - contador regressivo de caracteres restantes com destaque visual quando restarem menos de 10% ou 50 caracteres (o que for menor);
  - desabilitado enquanto `isSubmitting === true`.
- Validação no envio:
  - Texto vazio ou apenas espaços (`text.trim().length === 0`): bloquear e mostrar mensagem de erro acessível (`role="alert"`).
  - Tamanho acima do máximo: bloquear (defesa em profundidade, além de `maxLength`).
- Envio via camada de serviço (Seção 8):
  - Durante envio, botão mostra estado de carregamento e não permite duplo clique.
  - Em sucesso: limpar textarea, exibir confirmação (`role="status"`, `aria-live="polite"`) e animação discreta (que respeita `prefers-reduced-motion`).
  - Em erro de rede/banco (ex.: sessão encerrada, RLS bloqueando, sem conexão): preservar o texto digitado no campo para o usuário não perder a mensagem e oferecer tentar novamente. *(Importante: preservar o texto em erro melhora muito a experiência em salas com Wi-Fi instável.)*

### RF-03 — Resultados e nuvem de palavras (`/sessao/:sessionId/resultados`)
- Carregamento inicial via `feedbackService.listBySession(eventId, sessionId)` respeitando limites/janela configurada.
- Processamento de texto (funções puras em `src/utils/textProcessing.ts`):
  - Converter para minúsculas;
  - Remover pontuação/símbolos preservando letras acentuadas do idioma (ex.: PT-BR) e espaços;
  - Tokenizar por espaços;
  - Remover stopwords do idioma + termos extras configurados;
  - Ignorar tokens com comprimento menor que `minWordLength` (ou tokens exclusivamente numéricos, conforme configuração);
  - Agregar frequências e ordenar decrescente (`Map<string, number>` → `{ text, value }[]`).
- Estados visuais obrigatórios: `loading`, `erro` (com botão "Tentar novamente"), `vazio` (mensagem convidativa de aguardando contribuições) e `com dados`.
- Exibir contador total de contribuições ("X fichas enviadas" / singular "1 ficha enviada").
- Tooltip (ou equivalente acessível) exibindo frequência de cada palavra ("palavra: aparece N vez(es)").
- Limitar a quantidade de palavras renderizadas (`maxWordsRendered`, padrão 80–120) para não degradar desempenho.

### RF-04 — Atualização em tempo real (Realtime)
- Assinar canal Supabase Realtime `postgres_changes` filtrando por `event: 'INSERT'`, tabela `feedbacks` e sessão/evento correspondente (`filter: session_id=eq.<uuid>` — filtrar por UUID da sessão é mais simples e seguro do que por inteiro global).
- **Atualização incremental:** ao receber `payload.new`, adicionar à coleção em memória usando `Map<id, Feedback>` para deduplicação. **NÃO refazer `SELECT *` completo a cada inserção.**
- **Buffer com throttle para rajadas:** em eventos ao vivo chegam dezenas de fichas por segundo. Atualizar o layout da nuvem (`d3-cloud`) no máximo a cada **500–1000 ms** (debounce/throttle em ref), não a cada evento individual.
- **Indicador de conexão verdadeiro:** refletir estado real do canal (`SUBSCRIBED`, `CHANNEL_ERROR`, `TIMED_OUT`, `CLOSED`), nunca exibir "Atualizando em tempo real" fixo se o socket caiu.
- **Fallback por polling:** se o Realtime falhar (ex.: proxy corporativo bloqueando WebSockets `wss://`), ativar polling de segurança a cada 10–15 segundos automaticamente e indicar estado "Atualização automática (modo compatibilidade)".
- **Reconciliação após reconexão:** ao restabelecer assinatura, fazer uma recarga única para recuperar eventos perdidos durante a queda.
- **Cleanup:** remover canal (`supabase.removeChannel(channel)`) e limpar timers no cleanup do `useEffect`.

### RF-05 — Modo projeção / Tela cheia
- Usar **Fullscreen API nativa** (`element.requestFullscreen()` e `document.exitFullscreen()`) com fallback para overlay CSS (`position: fixed; inset: 0`) caso o navegador bloqueie.
- Responder à tecla **`Escape`** para sair (tanto na Fullscreen API nativa via evento `fullscreenchange` sincronizando estado, quanto no fallback via `keydown`).
- Botão com ícones e `aria-label` **diferentes** para "Entrar em tela cheia" e "Sair da tela cheia".
- Layout responsivo 16:9 e 16:10: em projeção, fontes legíveis à distância, paleta de cores com contraste sobre o fundo real, transições sem travar a thread principal.
- Botão opcional para **pausar animações** da nuvem durante fala do apresentador.

### RF-06 — Controle do ciclo de vida do evento
- Campos no banco: `events.submissions_open`, `events.results_visible` (globais) e `sessions.submissions_open` (por sessão).
- Coleta só aceita inserts quando `event.submissions_open = true` **E** `session.submissions_open = true` — garantido por **política RLS no banco**, não apenas escondendo o formulário.
- Leitura pública de feedbacks (HTTP e Realtime) só ocorre quando `event.results_visible = true` — garantido por **RLS `SELECT`**. Como o Supabase Realtime aplica RLS, desligar `results_visible` interrompe automaticamente a entrega de novos registros aos clientes anônimos.
- Operações administrativas (mudar flags, apagar mensagens impróprias, apagar base de teste) DEVEM exigir autenticação (`authenticated` via Supabase Auth) ou execução autenticada no SQL Editor/Edge Function com segredo — **nunca via chamada anônima pública nem senha embutida em variável `VITE_*`**.

---

## 7. Requisitos Não Funcionais (RNF)

### RNF-01 — Desempenho e capacidade
- Meta de referência: suportar **300 participantes simultâneos** por sessão enviando em picos de 1 minuto sem perda de mensagens aceitas (parametrizável conforme porte do evento).
- Bundle de produção: aplicar code splitting (`React.lazy` + `Suspense` para páginas de resultados/visualização pesada e `manualChunks` para `supabase`/`d3`) para manter chunks abaixo de **500 kB** minificados e LCP < 2,5 s em 4G.
- Índice composto obrigatório em `feedbacks (session_id, created_at DESC)` para leituras por sessão rápidas.
- Janela máxima de agregação no cliente: configurável (ex.: máx. 5.000 feedbacks mais recentes por sessão). Acima disso, evoluir para agregação via função RPC no Postgres.

### RNF-02 — Segurança
- **Segredos:** proibido qualquer segredo em variáveis com prefixo `VITE_` — elas são embutidas em texto claro no JavaScript público.
  - Permitido em `VITE_*`: apenas `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (chave pública/protegida por RLS).
  - Proibido no frontend: `SUPABASE_SERVICE_ROLE_KEY`, senhas de moderador, tokens pessoais.
- **RLS:** habilitado em TODAS as tabelas expostas no schema `public`. Sem policies genéricas `USING (true)` de escrita sem checar estado do evento. `UPDATE`/`DELETE` nunca permitidos para `anon`/`public` em `feedbacks`.
- **Constraints no banco (defesa em profundidade):** validar no Postgres tamanho e conteúdo mínimo (`char_length(btrim(text)) BETWEEN 1 AND 500`), chaves estrangeiras válidas e datas com `DEFAULT now()` no servidor (o cliente nunca envia `created_at`).
- **XSS e injeção:** confiar na escapagem padrão do React (`{text}`); **proibido** `dangerouslySetInnerHTML` com conteúdo do usuário. Como a nuvem usa SVG/canvas com strings, garantir que bibliotecas de tooltip não interpretem HTML injetável (configurar escape se usar tooltips HTML).
- **Anti-spam / abuso:** para eventos abertos publicamente na internet (link divulgado amplamente), **RECOMENDADO** expor envio via **Supabase Edge Function** (`submit-feedback`) que valida tamanho/sessão, aplica rate limit por hash de IP (ex.: máx. 10 envios/minuto/IP) e filtra palavras proibidas antes de inserir com privilégio de servidor. Para eventos restritos a participantes presentes (link apenas por QR no salão), RLS direto com limites pode ser suficiente, assumindo risco documentado.
- **Headers/rede:** usar sempre HTTPS; garantir URL Supabase em `https://` (nunca `http://`).

### RNF-03 — Privacidade e LGPD
- Anonimato real: não exigir nome/e-mail e não persistir IP, `user-agent` ou cookies de rastreamento na tabela de feedbacks.
- Exibir aviso visível antes do envio: *"Contribuição anônima e pública para quem acessa os resultados. Não inclua dados pessoais sensíveis (seus ou de terceiros)."*
- Política de retenção obrigatória documentada: exportar relatório final (se necessário) e excluir feedbacks do evento em até **`{{RETENCAO_DIAS}}` dias** (padrão recomendado: 30 dias) após o encerramento.

### RNF-04 — Acessibilidade (WCAG 2.1 AA)
- Contraste mínimo **4.5:1** para textos e **3:1** para componentes grandes/bordas/foco.
  - *Cuidado com paletas arco-íris:* amarelo, rosa e ciano claros falham contraste com texto branco ou fundo claro. Usar variáveis semânticas separadas (`--color-accent-*` para elementos gráficos e `--color-action-bg` / `--color-action-text` com contraste calculado para botões).
- **Foco visível obrigatório:** **DEVE NÃO** remover contorno de botões (`outline: none`) sem fornecer `:focus-visible` claro e de alto contraste.
- Navegação completa por teclado, ordem de foco lógica, tamanho de alvos clicáveis ≥ **44×44 px**.
- `role="alert"` para erros; `aria-live="polite"` apenas para mensagem de sucesso/envio — **não** colocar a nuvem inteira em `aria-live` (evita spam em leitores de tela).
- Respeitar `@media (prefers-reduced-motion: reduce)` desativando animações decorativas e de queda; suporte a `@media (prefers-color-scheme: dark)` coerente (todas as cores de texto e superfícies redefinidas, não só o fundo).
- `<html lang="pt-BR">` (ou idioma configurado).

### RNF-05 — Compatibilidade e resiliência
- Mobile-first de 320/360 px até telões 4K; testado em Chrome Android, Safari iOS e Chrome/Edge desktop.
- Tela inicial e navegação devem continuar funcionando mesmo se o Supabase estiver temporariamente indisponível (tratamento de erro localizado, Error Boundary global para evitar tela branca).
- Se variáveis de ambiente do Supabase faltarem no build, exibir aviso técnico amigável na tela em vez de `throw` não tratado que gera tela branca.

---

## 8. Arquitetura e organização de código

### 8.1 Fluxo de dados
```text
Celular do Participante ──(HTTPS POST / Edge Function)──> PostgreSQL (RLS valida flags e limites)
                                                              │
                                            (WebSocket Realtime + RLS SELECT)
                                                              ▼
Telão / Projetor  ◄────────────────────────────  Assinatura por session_id (incremental + throttle)
       ▲
       │  HTML/CSS/JS estático
GitHub Pages  ◄── (artefato dist/ publicado pelo GitHub Actions com Secrets de build)
```

### 8.2 Estrutura de pastas recomendada
```text
├── .github/
│   └── workflows/
│       ├── ci.yml                  # lint, typecheck, testes e build-check em PRs
│       └── deploy.yml              # build determinístico + deploy GitHub Pages (main)
├── public/
│   └── favicon.svg                 # arquivo real existente (referência relativa)
├── src/
│   ├── config/
│   │   ├── event.ts                # eventConfig: sessões, textos, limites
│   │   └── stopwords.ts            # stopwords PT-BR + termos extras
│   ├── components/
│   │   ├── FeedbackForm.tsx / .css
│   │   ├── WordCloudDisplay.tsx / .css
│   │   └── ErrorBoundary.tsx
│   ├── pages/
│   │   ├── HomePage.tsx / .css
│   │   ├── SessionPage.tsx / .css
│   │   └── ResultsPage.tsx / .css
│   ├── hooks/
│   │   ├── useFeedbacksRealtime.ts # estado, subscription, throttle, fallback polling
│   │   └── useFullscreen.ts        # Fullscreen API + fallback + Escape
│   ├── services/
│   │   ├── feedbackService.ts      # createFeedback, listBySession, subscribeFeedbacks
│   │   └── eventService.ts         # consulta estado das sessões/evento
│   ├── lib/
│   │   └── supabase.ts             # cliente tipado createClient<Database>
│   ├── types/
│   │   ├── database.types.ts       # gerado via Supabase CLI (não editar à mão)
│   │   └── index.ts                # DTOs e tipos de domínio da UI
│   ├── utils/
│   │   └── textProcessing.ts       # funções puras (stopwords, frequência)
│   ├── styles/
│   │   └── tokens.css              # paleta, espaçamento, raios, temas
│   ├── App.tsx                     # <Routes> e rotas
│   ├── main.tsx                    # <HashRouter> + <ErrorBoundary> + <App />
│   ├── index.css                   # reset e estilos globais base
│   └── vite-env.d.ts               # tipagem ImportMetaEnv
├── supabase/
│   └── migrations/
│       └── 20261228000000_init.sql # schema, RLS, índices, publication (idempotente)
├── tests/
│   ├── unit/                       # Vitest
│   └── e2e/                        # Playwright
├── supabase-setup.sql              # (opcional) cópia pronta para colar no SQL Editor do Supabase
├── .env.example
├── .gitignore
├── .nvmrc                          # contém "24"
├── .npmrc                          # somente necessário se legacy-peer-deps documentado
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

### 8.3 Regras de camadas
- **`components` e `pages` NÃO importam `supabase` diretamente.** Toda comunicação com banco passa por `services/`.
- **`hooks/`** encapsulam ciclo de vida de subscriptions e timers.
- **`utils/`** contém funções puras, sem efeitos colaterais e sem Supabase — cobertas por testes unitários.
- **Tipos do banco:** gerar com Supabase CLI (`supabase gen types typescript --linked > src/types/database.types.ts`) e usar `createClient<Database>(...)` em `src/lib/supabase.ts`.
- **Segurança de build sem env:** `src/lib/supabase.ts` deve exportar `{ supabase, isSupabaseConfigured }` em vez de lançar exceção fatal no import quando faltam variáveis, permitindo mensagem clara na UI.

---

## 9. Modelo de Dados SQL de referência (Supabase / PostgreSQL)

> Modelo **multi-evento e multi-sessão seguro**, substituindo o `session_id INTEGER CHECK (1..4)` fixo do projeto original. Pode ser salvo em `supabase-setup.sql` (para execução única ou repetida no SQL Editor) — **todo o script é idempotente**.

```sql
-- ============================================================
-- 1. TABELAS
-- ============================================================

CREATE TABLE IF NOT EXISTS public.events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  submissions_open BOOLEAN NOT NULL DEFAULT true,
  results_visible BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position > 0),
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  placeholder TEXT NOT NULL DEFAULT '',
  submissions_open BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (event_id, position),
  UNIQUE (id, event_id)
);

CREATE TABLE IF NOT EXISTS public.feedbacks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  session_id UUID NOT NULL,
  -- A FK composta garante que session_id pertence EXATAMENTE ao event_id informado:
  CONSTRAINT fk_feedback_session_event
    FOREIGN KEY (session_id, event_id)
    REFERENCES public.sessions(id, event_id)
    ON DELETE CASCADE,
  -- char_length(btrim(text)) evita strings só com espaços vindas de chamadas API diretas:
  text TEXT NOT NULL CHECK (char_length(btrim(text)) BETWEEN 1 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- 2. ÍNDICES (inclui cobertura de FK para cascatas e Realtime)
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_sessions_event_id ON public.sessions(event_id);
CREATE INDEX IF NOT EXISTS idx_feedbacks_session_created
  ON public.feedbacks(session_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_feedbacks_event_id ON public.feedbacks(event_id);

-- ============================================================
-- 3. ROW LEVEL SECURITY (RLS)
-- ============================================================

ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedbacks ENABLE ROW LEVEL SECURITY;

-- events: leitura pública do estado do evento; escrita NÃO liberada para anon/public.
-- (Gerencie flags pelo SQL Editor autenticado ou por políticas restritas a authenticated/owner.)
DROP POLICY IF EXISTS "events_select_public" ON public.events;
CREATE POLICY "events_select_public"
  ON public.events FOR SELECT TO public
  USING (true);

-- sessions: leitura pública; escrita NÃO liberada para anon/public.
DROP POLICY IF EXISTS "sessions_select_public" ON public.sessions;
CREATE POLICY "sessions_select_public"
  ON public.sessions FOR SELECT TO public
  USING (true);

-- feedbacks SELECT: público SOMENTE se results_visible = true no evento pai.
-- Efeito duplo: protege SELECT HTTP e também a entrega de eventos pelo Supabase Realtime.
DROP POLICY IF EXISTS "feedbacks_select_when_visible" ON public.feedbacks;
CREATE POLICY "feedbacks_select_when_visible"
  ON public.feedbacks FOR SELECT TO public
  USING (
    EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = feedbacks.event_id
        AND e.results_visible = true
    )
  );

-- feedbacks INSERT: público SOMENTE se evento aberto E sessão aberta.
DROP POLICY IF EXISTS "feedbacks_insert_when_open" ON public.feedbacks;
CREATE POLICY "feedbacks_insert_when_open"
  ON public.feedbacks FOR INSERT TO public
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.sessions s
      JOIN public.events e ON e.id = s.event_id
      WHERE s.id = feedbacks.session_id
        AND s.event_id = feedbacks.event_id
        AND e.submissions_open = true
        AND s.submissions_open = true
    )
  );

-- Propositalmente NÃO existem policies de UPDATE/DELETE para public/anon em feedbacks.
-- Se houver organizador autenticado via Supabase Auth, adicionar policies TO authenticated
-- restritas ao owner_id do evento para moderar/excluir mensagens específicas.

-- ============================================================
-- 4. REALTIME (idempotente: não falha se executado 2 vezes)
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'feedbacks'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.feedbacks;
  END IF;
END $$;

-- ============================================================
-- 5. SEED DE EXEMPLO (ajustar {{...}} na instanciação)
-- ============================================================

-- Inserção idempotente do evento e de suas sessões:
WITH ev AS (
  INSERT INTO public.events (slug, name, submissions_open, results_visible)
  VALUES ('{{EVENT_SLUG}}', '{{NOME_EVENTO}}', true, true)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
  RETURNING id
)
INSERT INTO public.sessions (event_id, position, title, subtitle, description, placeholder)
SELECT ev.id, v.position, v.title, v.subtitle, v.description, v.placeholder
FROM ev
CROSS JOIN (VALUES
  -- (position, title, subtitle, description, placeholder) — repetir por {{SESSOES}}
  (1, 'Pergunta da sessão 1', 'Momento 1', 'Descrição de apoio', 'Escreva sua contribuição...')
) AS v(position, title, subtitle, description, placeholder)
WHERE NOT EXISTS (
  SELECT 1 FROM public.sessions s
  WHERE s.event_id = ev.id AND s.position = v.position
);
```

### 9.1 Observações importantes de integração com este modelo
- Como `sessions.id` é `UUID` no banco, mapear `session_id` da URL (inteiro `position` 1..N) para o `id` UUID da sessão consultando `sessions` do evento (ou expor `position` junto ao carregar a home/sessão). O `event_id` (`UUID`) também vem dessa consulta por `slug` (`{{EVENT_SLUG}}`).
- **Detalhe do `.insert()` com RLS:** ao inserir anonimamente via cliente Supabase, chamar `.insert(payload)` **sem** `.select()` em seguida. Se `results_visible` estiver `false` ou se políticas de retorno impedirem leitura da linha recém-inserida, `.select()` pode retornar erro/resultado vazio confundindo o usuário apesar de o insert ter ocorrido.
- **Limpeza pós-evento (rodar autenticado no SQL Editor, nunca exposta no app público):**
  ```sql
  -- Apagar dados de teste de um evento específico antes da abertura oficial:
  DELETE FROM public.feedbacks WHERE event_id = '<EVENT_UUID>';

  -- Retenção LGPD: apagar feedbacks com mais de X dias (ajustar prazo do evento):
  -- DELETE FROM public.feedbacks WHERE created_at < now() - interval '30 days';
  ```
- **Exportação CSV de backup:** `COPY (SELECT s.position, f.text, f.created_at FROM public.feedbacks f JOIN public.sessions s ON s.id = f.session_id WHERE f.event_id = '<EVENT_UUID>' ORDER BY f.created_at) TO STDOUT WITH CSV HEADER;` (ou exportação CSV nativa do Table Editor do Supabase).

---

## 10. Rotas, URLs, Vite e GitHub Pages

### 10.1 Rotas
Como o padrão de deploy é GitHub Pages, DEVE usar **`HashRouter`** (declarado em `main.tsx` envolvendo `<App />`, e `<Routes>` em `App.tsx`).

| Rota interna (`to="..."`) | URL pública real no GitHub Pages |
|---|---|
| `/` | `https://{{USUARIO_GITHUB}}.github.io/{{SLUG_REPO}}/#/` |
| `/sessao/:sessionId` | `https://{{USUARIO_GITHUB}}.github.io/{{SLUG_REPO}}/#/sessao/1` |
| `/sessao/:sessionId/resultados` | `https://{{USUARIO_GITHUB}}.github.io/{{SLUG_REPO}}/#/sessao/1/resultados` |
| `*` (fallback) | `<Navigate to="/" replace />` |

- QR Codes impressos ou projetados DEVEM ser gerados a partir da URL pública **incluindo o `#`** (ex.: `${window.location.origin}${window.location.pathname}#/sessao/${id}`).
- Se futuramente migrar para host com rewrite SPA (Netlify, Vercel, Cloudflare Pages), pode trocar para `BrowserRouter` com regra `/* -> /index.html` e atualizar toda a documentação/QR Codes.

### 10.2 `vite.config.ts` sem acoplamento manual
O `base` não DEVE exigir editar código toda vez que renomear ou bifurcar (fork) o repositório:

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Com HashRouter, './' funciona em qualquer subpasta do GitHub Pages sem saber o nome do repo.
// Para domínio próprio na raiz, basta definir VITE_BASE_PATH='/' no ambiente de build.
export default defineConfig({
  plugins: [react()],
  base: process.env.VITE_BASE_PATH || './',
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          supabase: ['@supabase/supabase-js'],
          charts: ['d3-cloud'], // incluir libs de nuvem usadas para isolar chunks grandes
        },
      },
    },
  },
});
```

### 10.3 HTML base e favicon
- `index.html` em idioma correto (`<html lang="pt-BR">`), meta `viewport` e `meta description` do evento.
- Favicon real colocado em `public/favicon.svg` e referenciado com caminho relativo (`<link rel="icon" type="image/svg+xml" href="./favicon.svg" />`) — **nunca** `/vite.svg` absoluto sem arquivo correspondente, pois apontaria para a raiz do domínio (`https://usuario.github.io/vite.svg`) causando `404`.

---

## 11. Variáveis de ambiente e segredos

| Variável | Onde fica | Pública no bundle? | Uso |
|---|---|---|---|
| `VITE_SUPABASE_URL` | `.env.local` (dev) e GitHub Secrets (CI) | Sim (público por design) | URL HTTPS do projeto Supabase |
| `VITE_SUPABASE_ANON_KEY` (ou chave *publishable*) | `.env.local` (dev) e GitHub Secrets (CI) | Sim (**somente segura por causa do RLS**) | Chave de cliente anonimizado |
| `VITE_BASE_PATH` | Opcional (CI/dev) | Sim | Sobrescrever `base` do Vite (ex.: `/` para domínio customizado) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Somente** Edge Functions / backend privado | **NUNCA** | Operações administrativas privilegiadas |

Regras obrigatórias:
- `.env.example` versionado contendo **apenas chaves e placeholders**, nunca valores reais.
- `.gitignore` incluindo `.env`, `.env.local` e `.env.*.local` (com exceção explícita `!.env.example`).
- Antes de qualquer `git push` público, verificar `git status` e varrer por chaves acidentais (`git grep -i "service_role"`).

---

## 12. CI/CD, `package-lock.json` e GitHub

### 12.1 Integridade de dependências (regra que evita o bug do lockfile corporativo)
- O `package-lock.json` commitado DEVE conter URLs `resolved` do registry público oficial `https://registry.npmjs.org/`.
- **DEVE NÃO** commitar lockfile gerado apontando para proxy interno de empresa (ex.: `http://nexus.petrobras.com.br/...`), pois:
  1. Quebra `npm ci` em qualquer máquina fora da VPN (`ENOTFOUND`);
  2. Usa HTTP sem TLS;
  3. Tenta forçar contornos ruins no CI como apagar o lockfile a cada build.
- **Como corrigir lockfile contaminado por registry corporativo antes de commitar:**
  ```bash
  # Em terminal com acesso à internet pública:
  npm install --package-lock-only --registry=https://registry.npmjs.org --ignore-scripts
  # Conferir se sobrou URL interna (não deve retornar nada):
  # Linux/macOS: grep -n "nexus\." package-lock.json
  ```
- **CI DEVE usar `npm ci`** (respeita exatamente o lockfile, instalando mais rápido e de forma reproduzível).
  - **DEVE NÃO** executar `rm -f package-lock.json` nem `npm cache clean --force` rotineiramente.
  - Se houver conflito de `peerDependencies` (como `react-wordcloud` pedindo React 16 em projeto React 18), usar `.npmrc` com `legacy-peer-deps=true` **documentado** — com `legacy-peer-deps=true` ativo, `npm ci` continua funcionando de forma determinística sobre o lockfile.

### 12.2 Workflow de CI em Pull Requests (`.github/workflows/ci.yml`)
```yaml
name: CI
on:
  pull_request:
  push:
    branches:
      - '**'
      - '!main'
permissions:
  contents: read
jobs:
  quality:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '24'
          cache: npm
      - run: npm ci
      - run: npm run lint
      - run: npx tsc --noEmit
      - run: npm run test --if-present
      - name: Build de verificação
        env:
          VITE_SUPABASE_URL: https://placeholder.supabase.co
          VITE_SUPABASE_ANON_KEY: placeholder-anon-key-para-build
        run: npm run build
```
*(Nota: como a checagem de variáveis de ambiente em `supabase.ts` só ocorre em runtime no navegador, valores placeholder permitem validar compilação TypeScript/Vite no CI sem expor secrets em PRs externos.)*

### 12.3 Workflow de Deploy GitHub Pages (`.github/workflows/deploy.yml`)
```yaml
name: Deploy to GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: false

jobs:
  build-and-deploy:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '24' # Node LTS suportado (alinhar com .nvmrc)
          cache: npm

      - name: Install dependencies
        run: npm ci

      - name: Build
        env:
          VITE_SUPABASE_URL: ${{ secrets.VITE_SUPABASE_URL }}
          VITE_SUPABASE_ANON_KEY: ${{ secrets.VITE_SUPABASE_ANON_KEY }}
          VITE_BASE_PATH: /
        run: |
          if [ -z "$VITE_SUPABASE_URL" ] || [ -z "$VITE_SUPABASE_ANON_KEY" ]; then
            echo "::error::Secrets VITE_SUPABASE_URL e/ou VITE_SUPABASE_ANON_KEY não configurados no repositório."
            exit 1
          fi
          npm run build

      - name: Upload artifact
        uses: actions/upload-pages-artifact@v3
        with:
          path: './dist'

      - name: Deploy to GitHub Pages
        id: deployment
        uses: actions/deploy-pages@v4
```
*(Com `base: './'` no `vite.config.ts`, `VITE_BASE_PATH` pode ser omitido do passo de build — manter definido apenas como referência.)*

### 12.4 Configurações manuais obrigatórias no GitHub (não são garantidas pelo YAML)
1. **Settings → Pages → Build and deployment → Source:** selecionar **`GitHub Actions`** (não "Deploy from a branch").
2. **Settings → Secrets and variables → Actions → Secrets:** criar `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (valores do projeto Supabase correto). Sem isso, o build gera app sem backend.
3. **Settings → Actions → General:**
   - Confirmar que Actions está habilitado para o repositório.
   - Confirmar que pushes na `main` realmente geram execuções na aba **Actions** (`https://github.com/<user>/<repo>/actions`). Se não aparecer nenhuma run após push, investigar políticas da conta/organização, restrições de workflows por token de automação (`GITHUB_TOKEN` não dispara outros workflows) e permissões de Pages.
4. Criar ambiente **`github-pages`** se ainda não existir (o próprio `deploy-pages` normalmente provê a referência quando Source = GitHub Actions).

---

## 13. Testes e qualidade

### 13.1 Scripts esperados no `package.json`
```json
{
  "scripts": {
    "dev": "vite",
    "typecheck": "tsc --noEmit",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview",
    "lint": "eslint . --max-warnings 0",
    "test": "vitest run",
    "test:e2e": "playwright test"
  }
}
```

### 13.2 Cobertura mínima exigida
- **Unitários (`textProcessing.test.ts`):**
  - Remoção de stopwords PT-BR com e sem acento (`é`, `não`, `porque`).
  - Pontuação, emojis e múltiplos espaços não viram palavras.
  - Respeito ao tamanho mínimo (`minWordLength`).
  - Contagem correta de repetições no mesmo texto e entre textos diferentes.
- **Componentes (Testing Library):**
  - Formulário bloqueia envio vazio/espaços e exibe `role="alert"`.
  - Formulário não perde o texto digitado quando o service rejeita (erro de rede).
  - Botão desabilita durante envio e reabilita no `finally`.
  - Nuvem exibe estados de loading, erro com retry e vazio.
- **E2E (Playwright):**
  - Navegação home → sessão 1 → envio (mock ou ambiente staging) → confirmação.
  - Acesso a rota inválida (`/#/sessao/999`) exibe tela de sessão não encontrada.
  - Ideal: teste de integração Realtime abrindo dois contextos de navegador (emissor e telão) contra projeto Supabase de homologação.

---

## 14. Definition of Done (DoD) e Checklist de Evento ao Vivo

### 14.1 DoD (toda entrega/versão publicada)
- [ ] `npm run lint`, `npm run typecheck` e `npm run test` passam com 0 erros/avisos.
- [ ] `npm run build` passa sem warnings de chunk > 500 kB (ou justificados).
- [ ] Nenhum `console.log` de payload/conteúdo de feedback ou dados sensíveis em produção.
- [ ] README, rotas documentadas (`#/...`), `.env.example` e scripts SQL refletem o código real.
- [ ] Nenhuma chave privada (`service_role`) ou senha admin em código/variáveis `VITE_*`.
- [ ] `package-lock.json` commitado com URLs `https://registry.npmjs.org/` e usado via `npm ci` no CI.
- [ ] Workflow de deploy executado com sucesso na aba Actions e versão nova confirmada no ar.

### 14.2 Checklist operacional para o dia do evento

**Até 1 semana antes (T-7):**
- [ ] Configurar textos, sessões, perguntas e paleta em `src/config/event.ts`.
- [ ] Executar SQL em projeto Supabase dedicado (ou com `event_id` novo e isolado) e confirmar que **não há feedbacks de eventos anteriores misturados**.
- [ ] Testar envio de 50–100 mensagens simuladas e medir comportamento da nuvem e contador.
- [ ] Testar políticas RLS com cliente anônimo: confirmar que `UPDATE` e `DELETE` falham (403) e que inserção maior que 500 caracteres falha (400).

**Véspera (T-1):**
- [ ] Deploy da `main` concluído; abrir URL pública em aba anônima e limpar cache do navegador do computador que irá projetar.
- [ ] Testar QR Code / links com `#` usando **4G/5G (fora do Wi-Fi)** em 2 celulares diferentes (iOS e Android).
- [ ] **Testar dentro do Wi-Fi local do evento:** confirmar tanto HTTPS para `*.supabase.co` quanto WebSockets `wss://*.supabase.co` (proxies corporativos frequentemente bloqueiam WebSocket — validar que o fallback de polling funciona!).
- [ ] Fechar coleta (`submissions_open = false`) após o teste para impedir mensagens fora de hora na véspera; **limpar feedbacks de teste** no banco.

**Dia D (antes de abrir cada sessão):**
- [ ] Conferir computador do projetor em tela cheia (`F11` do navegador ou botão de tela cheia + teste da tecla `Escape`), proporção 16:9 e fonte legível do fundo da sala.
- [ ] Liberar `submissions_open = true` apenas para a sessão vigente se quiser direcionar toda a platéia para um único link/QR Code.
- [ ] Ter link alternativo de contingência (ex.: recarregar página manualmente atualiza via carga inicial caso o WebSocket caia).

**Pós-evento:**
- [ ] Exportar CSV de backup dos feedbacks antes de encerrar (se houver necessidade de relatório).
- [ ] Definir `submissions_open = false` e `results_visible = false` (ou apagar os registros) conforme política de privacidade/retenção.
- [ ] Excluir registros após o prazo de retenção definido (padrão 30 dias).

---

## 15. Tabela de parâmetros para instanciar um novo projeto

| Parâmetro | Exemplo | Descrição |
|---|---|---|
| `{{SLUG_REPO}}` | `pulso-do-evento-2027` | Nome do repositório no GitHub e da pasta local |
| `{{USUARIO_GITHUB}}` | `AttylaLino` | Usuário ou organização dona do repositório |
| `{{NOME_EVENTO}}` | `Encontro Anual de Cultura 2027` | Título público da aplicação |
| `{{EVENT_SLUG}}` | `cultura-2027` | Identificador único na coluna `events.slug` |
| `{{NUM_SESSOES}}` e `{{SESSOES}}` | 4 sessões `{ id, position, title, subtitle, description, placeholder }` | Lista completa de momentos; pode ser qualquer quantidade (não presa a 4) |
| `{{MAX_CARACTERES}}` | `500` | Limite por mensagem (alinhar `eventConfig` com `CHECK` do SQL) |
| `{{IDIOMA}}` | `pt-BR` | Idioma da UI e conjunto de stopwords |
| `{{RETENCAO_DIAS}}` | `30` | Prazo máximo de guarda dos dados após o evento |
| `{{RATE_LIMIT_ATIVO}}` | `true` para eventos abertos na web / `false` para salão fechado | Define se o envio exige Edge Function com rate limit ou insert direto via RLS |
| `{{PALETA_TEMA}}` | Paleta institucional / DEI / corporativa | Tokens CSS de cores, fundos, textos e estados (sempre validados em contraste WCAG AA) |

---

# Apêndice A — Diagnóstico verificado do projeto `fichas-que-caem`

> Resultado da verificação executada localmente e via API do GitHub em **28/12/2026**. Nenhum arquivo de código existente do repositório foi alterado nesta análise (somente dependências instaladas localmente e este arquivo `SPEC_GERAL.md` criado).

## A.1 Localização e estado do Git
- **Caminho local do clone:** `C:\Users\attyl\Documents\fichas-que-caem`
- **Remote (`origin`):** `https://github.com/AttylaLino/fichas-que-caem.git` (fetch/push)
- **Branch:** `main`, sincronizada com `origin/main` no commit `b0d7a1c` (`arrumando bug do thema dark`).
- **Working tree:** limpa após os testes (`package-lock.json` preservado sem modificações). `node_modules/` e `dist/` existem localmente e estão no `.gitignore`.

## A.2 Stack tecnológico do projeto (versões declaradas × lockfile)

| Pacote / Camada | Declarado em `package.json` | Resolvido no `package-lock.json` commitado | Papel |
|---|---|---|---|
| `react` / `react-dom` | `^18.2.0` | `18.3.1` | Biblioteca de UI e renderização DOM |
| `typescript` | `^5.2.2` | `5.9.3` | Linguagem tipada (`strict: true`, `noUnusedLocals`, target `ES2020`) |
| `vite` | `^5.0.8` | `5.4.21` | Dev server e bundler de produção (`base: '/fichas-que-caem/'`) |
| `@vitejs/plugin-react` | `^4.2.1` | `4.7.0` | Plugin React para Vite (Fast Refresh / JSX) |
| `react-router-dom` | `^6.21.0` | `6.30.3` | Roteamento cliente — usa **`HashRouter`** em `src/main.tsx` |
| `@supabase/supabase-js` | `^2.39.0` | `2.101.1` | Cliente PostgreSQL/REST e Realtime WebSocket (`eventsPerSecond: 10`) |
| `react-wordcloud` | `^1.2.7` | `1.2.7` | Componente de nuvem de palavras — publicado em **08/08/2020**, sem releases posteriores |
| `d3-cloud` | `^1.2.7` | `1.2.9` | Motor de layout da nuvem (uso indireto via `react-wordcloud` e declarado direto, mas não importado diretamente no `src/`) |
| `eslint` | `^8.55.0` | `8.57.1` | Linter (linha **ESLint 8 em EOL desde 12/10/2024**) |
| `@typescript-eslint/*` | `^6.14.0` | (série 6.x) | Parser e regras TS para ESLint legado (`.eslintrc.json`) |
| `eslint-plugin-react-hooks` / `react-refresh` | `^4.6.0` / `^0.4.5` | (séries 4.x / 0.4.x) | Regras de hooks e Fast Refresh |

- **Estilo:** CSS puro modular por página/componente + `src/index.css` com variáveis CSS (`--rainbow-*`, `--bg-*`, `--spacing-*`). Modo escuro via `@media (prefers-color-scheme: dark)` e redução de movimento via `prefers-reduced-motion` (automáticos conforme SO, sem botão de alternância).
- **Backend/BaaS:** Supabase (PostgreSQL + Row Level Security + Realtime). Sem backend Node próprio, sem ORM, sem Prisma, sem Docker.
- **Autenticação:** nenhuma para participantes (anônimo); Supabase Auth não é usado no código.

## A.3 Ambiente local encontrado
- **Node:** `v24.15.0` (LTS Krypton); **npm:** `11.12.1`; **Git:** `2.56.1.windows.2`; **PowerShell** no Windows.
- **Bloqueio de `npm.ps1`:** a política de execução do PowerShell deste computador bloqueia scripts (`npm.ps1 não pode ser carregado...`).
  - **Solução imediata sem alterar configurações:** usar `npm.cmd` (ex.: `npm.cmd run dev`) ou abrir o terminal no modo CMD.
  - **Alternativa opcional do usuário:** `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` (não foi executado por nós).
- **npm registry global do usuário:** correto — `https://registry.npmjs.org/`.

## A.4 Resultados da verificação de instalação, build e lint

| Teste executado | Resultado | Detalhes |
|---|---|---|
| `npm.cmd ci` | ❌ **Falhou** | O `package-lock.json` contém **292 URLs `resolved`** apontando para `http://nexus.petrobras.com.br/nexus/repository/npm-all/...` (Nexus corporativo da Petrobras). Fora da rede da Petrobras, DNS falha com `ENOTFOUND` e o npm 11 termina em erro interno `Exit handler never called!`. |
| `npm.cmd install --package-lock=false --registry=https://registry.npmjs.org` | ✅ **Passou** | Instalou em ~21 s usando o registry público e ignorando o lockfile contaminado **sem alterá-lo no disco**. |
| `npm.cmd run build` (`tsc && vite build`) | ✅ **Passou (exit 0)** | 539 módulos transformados em ~4,8 s. Gerou `dist/index.html` (0,66 kB), CSS `25,25 kB` (gzip 4,74 kB) e JS **`544,13 kB` (gzip 167,62 kB)** com **warning de chunk > 500 kB** (falta code splitting). |
| `npm.cmd run lint` | ✅ **Passou (exit 0)** | 0 erros e 0 warnings ESLint. Apenas avisos de depreciação do npm (`eslint@8.57.1`, `glob@7`, `rimraf@3`, `inflight`). |

## A.5 Deploy e GitHub Pages — o que está no ar vs. código atual

- **URL pública:** `https://attylalino.github.io/fichas-que-caem/`
- **Estado HTTP:** responde **200 OK** e entrega HTML compilado pelo Vite (`/fichas-que-caem/assets/index-CDi7Ta2P.js` com 507.413 bytes e `index-CDVs2kcv.css`), contendo URL do Supabase embutida.
- **Porém, a publicação atual apresenta inconsistências verificadas na API do GitHub:**
  1. **Nenhuma execução de Actions registrada:** `GET /repos/AttylaLino/fichas-que-caem/actions/runs` retorna **`total_count: 0`**, mesmo com o arquivo `.github/workflows/deploy.yml` existente e `state: active` (trigger em push na `main`) e commits recentes na `main`. `GET /deployments` também retorna **0**.
  2. **Configuração do Pages mista:** `GET /pages` retorna `build_type: "workflow"` combinado com `source: { branch: "main", path: "/" }`. Se cair em publicação direta da branch `main`, o `index.html` raiz do repositório aponta para `./src/main.tsx` (código TypeScript fonte, não build), o que quebraria o site.
  3. **Bundle no ar desatualizado em relação à `main`:** o JS servido (`index-CDi7Ta2P.js`) **não contém o comportamento de `HashRouter`** introduzido nos commits `6ad4225` e `88d386d` (`fix: hash routing`), enquanto o código atual da `main` usa `<HashRouter>`.
     - **Impacto prático:** no build que está no ar (pré-`HashRouter`), abrir links diretos como `https://attylalino.github.io/fichas-que-caem/sessao/1` (sem `#`) tende a resultar em **404 do GitHub Pages** ao recarregar ou escanear QR Code. No código novo da `main`, os links corretos levam `#` (`.../fichas-que-caem/#/sessao/1`).
  4. **Workflow atual contorna problemas em vez de resolvê-los (`deploy.yml`):**
     - Usa `node-version: '20'` (**EOL desde 30/04/2026**).
     - Executa `npm cache clean --force`, **apaga `package-lock.json` (`rm -f`)** e roda `npm install` — contorna o lockfile com URLs da Petrobras, mas gera builds **não determinísticos** e lentos.

## A.6 Divergências e pontos de atenção no código atual

1. **Hardcoding em 5 lugares para mudar sessões:**
   - `src/pages/HomePage.tsx` (`const sessions = [1, 2, 3, 4]`);
   - `src/pages/SessionPage.tsx` (`sessionNumber > 4` e objeto `sessionContent` com textos específicos de um evento de DEI — menções a Óleo e Gás, Racismo Algorítmico, "O mar também é delas", "Meninas com Ciências");
   - `src/pages/ResultsPage.tsx` (`sessionNumber > 4`);
   - `supabase-setup.sql` (`CHECK (session_id >= 1 AND session_id <= 4)`).
2. **README desatualizado:** diz que o roteador e `basename` estão em `App.tsx` e lista URLs sem `#`; na prática `HashRouter` está em `src/main.tsx`. Também cita pasta `public/` e componentes que não existem como descrito. Existem arquivos vazios chamados `empty` em `src/` e subpastas (artefatos de criação de pastas por upload web).
3. **Favicon quebrado:** `index.html` aponta para `/vite.svg`, mas **não existe pasta `public/` nem `vite.svg`** no repositório. Em subdiretório do Pages, `/vite.svg` aponta para a raiz do domínio.
4. **Modelo de dados sem isolamento por evento:** a tabela `feedbacks` só tem `session_id` (1–4). Qualquer novo evento que reutilizar o mesmo projeto Supabase **misturará automaticamente na nuvem os feedbacks de eventos anteriores**, pois o `SELECT` busca tudo da sessão sem filtro de data/evento.
5. **RLS muito aberto:**
   - `INSERT` público com `WITH CHECK (true)` (não verifica sessão/evento além do CHECK simples);
   - Banco aceita string só com espaços (`CHECK (char_length(text) <= 500)` não exige `btrim(text)` não vazio; validação de vazio existe só no frontend);
   - Sem rate limit no banco/Edge Function — qualquer pessoa com a anon key (pública no JS) pode automatizar envios;
   - `supabase-setup.sql` **não é idempotente**: na segunda execução falha em `CREATE POLICY` (já existe) e em `ALTER PUBLICATION ... ADD TABLE` (já membro).
6. **Realtime ineficiente e status simulado:** a cada `INSERT` recebido, o componente chama `loadFeedbacks()`, refazendo `SELECT *` completo da sessão e recalculando a nuvem inteira. O indicador "Atualizando em tempo real" é estático e não reage a queda de conexão.
7. **Tela cheia parcial:** é apenas uma classe CSS `position: fixed; inset: 0; z-index: 9999` — não usa Fullscreen API, não fecha com `Escape` e o botão renderiza o mesmo caractere `⤢` para entrar e sair (`WordCloudDisplay.tsx` linha 146).
8. **Pequenos desvios de acessibilidade:** `button { outline: none; }` em `src/index.css` (verificar presença de estilo de foco visível substituto) e paleta amarela/rosa exigindo cuidado de contraste conforme fundo.

## A.7 Plano de ação recomendado (priorizado — não executado ainda)

### Prioridade P0 — Antes de usar em evento real / próximo push
1. **Consertar publicação no GitHub Pages:**
   - Em **Settings → Pages**, definir **Source = GitHub Actions** explicitamente.
   - Confirmar que Secrets `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` existem em **Settings → Secrets and variables → Actions**.
   - Atualizar `deploy.yml` (Node 24, `npm ci`, sem apagar lockfile, checagem de secrets vazios) e disparar manualmente (`workflow_dispatch`) na aba **Actions**, acompanhando os logs para descobrir por que `total_count` está zerado.
   - Após publicar, confirmar que a URL com `/#/sessao/1` abre a sessão e que o bundle servido corresponde ao último commit.
2. **Limpar `package-lock.json` do registry corporativo:**
   - Regenerar contra `https://registry.npmjs.org` (`npm install --package-lock-only --registry=https://registry.npmjs.org`) para permitir `npm ci` fora da rede da Petrobras.
3. **Isolar dados do próximo evento:** usar um **novo projeto Supabase** (mais simples e mais seguro para um evento isolado) ou executar limpeza dos dados antigos na tabela `feedbacks` antes da abertura. Sem isso, as nuvens exibirão palavras de eventos passados.
4. **Alinhar links e QR Codes ao `HashRouter`:** usar sempre URLs com `/#/...`.

### Prioridade P1 — Curto prazo (robustez e manutenção)
5. Centralizar sessões e textos em `src/config/event.ts` (Seção 5 deste spec).
6. Corrigir RLS (checar sessão/evento aberto, impedir texto só de espaços via `btrim`), tornar `supabase-setup.sql` idempotente e corrigir favicon/remover arquivos `empty`.
7. Corrigir README para refletir `HashRouter` e remover `public/` inexistente da documentação.
8. Melhorar tela cheia (Fullscreen API, `Escape`, ícones distintos) e adicionar fallback de polling + indicador real de status do Realtime.

### Prioridade P2 — Evolução estrutural (novos projetos já nascem assim pelo Spec Geral)
9. Substituir `react-wordcloud` (sem manutenção desde 2020 e peer `react: ^16`) por componente SVG próprio usando `d3-cloud` — elimina `legacy-peer-deps` e reduz bundle.
10. Atualizar ESLint 8 → ESLint 9 (flat config), adicionar Vitest + Testing Library + Playwright e workflow `ci.yml` em PRs.
11. Separar camadas `services/` e `hooks/`, gerar `database.types.ts` com Supabase CLI e adotar isolamento por `events`/`sessions` conforme SQL da Seção 9.
