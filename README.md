# Família Lino — arquivo de família

Aplicação web para navegar por perfis de uma árvore genealógica importada de um arquivo **GEDCOM**. A navegação é centrada na pessoa: cada perfil mostra pais, cônjuges, filhos e irmãos, todos clicáveis.

**Stack:** Vite + JavaScript vanilla + Supabase (fase 2). Sem framework de UI.

---

## Estado atual

- **Fase 1 (pronta):** dados mockados a partir do GEDCOM e login simulado.
- **Fase 2 (adaptadores prontos):** leitura dos dados e autenticação via Supabase.

A troca de mock para Supabase é feita pela variável `VITE_BACKEND`, sem mudar as telas.

---

## Como rodar

Pré-requisito: Node.js 20+.

```bash
npm install
npm run dev
```

Abra `http://localhost:5173`.

**Login de demonstração:** qualquer e-mail válido e uma senha com 4 ou mais caracteres. A sessão fica no `localStorage`.

Outros comandos:

```bash
npm run build      # build de produção em dist/
npm run preview    # serve o build localmente
npm run parse:ged  # regenera o JSON mock a partir de data/family.ged
```

---

## Navegação

| Rota | Tela |
|---|---|
| `#/` | Diretório com busca por nome |
| `#/pessoa/I1` | Perfil da pessoa (link direto e compartilhável) |

- A busca filtra em tempo real, ignora acentos e aceita o ID do registro (`I1`).
- `Enter` abre o primeiro resultado; `/` foca a busca; `Esc` limpa.
- O botão **Copiar link** copia a URL do perfil atual.
- Nomes sem `NAME` no GEDCOM aparecem como `Pessoa sem nome (Ixx)`.

---

## Dados do GEDCOM

Arquivo base: `data/family.ged` (cópia de `My-Family-5-Dec-2026-054320398.ged`).

| Item | Quantidade |
|---|---|
| Pessoas | 118 |
| Famílias | 30 |
| Vínculos familiar → filho | 89 |
| Falecidos | 20 |
| Pessoas com nota/biografia | 6 |
| Pessoas sem sobrenome | 61 |
| Pessoas sem nome | 7 |

**Limitações da fonte:** o GEDCOM não contém datas de nascimento/morte (`BIRT`/`DATE`), locais (`PLAC`) nem mídia (`OBJE`). Por isso os perfis exibem apenas **vivo/falecido**, relações, notas e link de origem. As notas do WikiTree são limpas antes de aparecer (remoção de `<ref>`, `[[links]]`, avisos de privacidade e seções de fontes vazias).

O HTML exportado pelo Family Echo foi mantido na raiz apenas como referência e **não é usado** pelo app.

### Parser

`scripts/import-ged.mjs` lê GEDCOM 5.5.1, monta o snapshot e:

- grava `src/data/family.json` com `--json`;
- importa para o Supabase com `--supabase`.

Ele trata `CONT`/`CONC`, nomes (`GIVN`/`SURN`), `SEX`, `DEAT`, `NOTE`, `RESI` (`EMAIL`/`WWW`), `FAMC`/`FAMS`, `HUSB`/`WIFE`/`CHIL`, `MARR`, `_CURRENT`, `_PRIMARY` e `_SEPR`.

---

## Supabase (fase 2)

### 1. Criar o projeto e o schema

1. Crie um projeto no [Supabase](https://supabase.com).
2. Abra **SQL Editor** e execute [`supabase/schema.sql`](supabase/schema.sql).
3. Em **Authentication → Users**, crie o usuário da família (e-mail + senha).
4. Em **Authentication → Providers → Email**, desative o cadastro público, se disponível.

O schema cria `people`, `families` e `family_children` com RLS: **somente usuários autenticados leem**; escrita apenas via service role.

### 2. Configurar variáveis

```bash
copy .env.example .env.local
```

Preencha:

```env
VITE_BACKEND=supabase

VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=sua-anon-key

SUPABASE_URL=https://SEU-PROJETO.supabase.co
SUPABASE_SERVICE_ROLE_KEY=sua-service-role-key
```

> A `SUPABASE_SERVICE_ROLE_KEY` é usada **apenas pelo script de importação**. Nunca prefixe com `VITE_`, pois isso a exporia no navegador.

### 3. Importar o GEDCOM

```bash
npm run import:supabase
```

O script carrega o `.env.local` automaticamente e faz upsert de pessoas, famílias e vínculos. É idempotente por `id`.

Para recarregar do zero, limpe as tabelas antes no SQL Editor:

```sql
truncate table public.family_children, public.families, public.people cascade;
```

Depois rode o import novamente.

### 4. Rodar o app

```bash
npm run dev
```

Agora o login usa `supabase.auth.signInWithPassword` e os dados vêm das tabelas. Em produção, rode `npm run build` e publique a pasta `dist/` (Vercel, Netlify, etc.).

---

## Estrutura

```
.
├─ index.html
├─ public/robots.txt
├─ data/family.ged              # fonte estável do GEDCOM
├─ scripts/import-ged.mjs       # parser + import JSON/Supabase
├─ supabase/schema.sql
├─ src/
│  ├─ main.js                   # bootstrap, rotas hash e sessão
│  ├─ config.js                 # nome do app
│  ├─ styles.css
│  ├─ utils.js                  # escape, notas, status, clipboard
│  ├─ auth/
│  │  ├─ index.js               # escolhe mock ou Supabase
│  │  ├─ mock.js                # login simulado
│  │  └─ supabase.js            # login real
│  ├─ data/
│  │  ├─ index.js               # escolhe mock ou Supabase
│  │  ├─ relations.js           # grafo e relações derivadas
│  │  ├─ supabase.js            # queries das 3 tabelas
│  │  └─ family.json            # snapshot mock (118 pessoas)
│  ├─ lib/supabase.js           # cliente supabase-js
│  └─ views/
│     ├─ layout.js              # topbar + shell
│     ├─ login.js
│     ├─ home.js                # busca + diretório
│     ├─ person.js              # perfil + parentes
│     └─ notfound.js
├─ My-Family-*.ged              # original preservado
└─ My-Family-*.html             # export Family Echo (referência)
```

---

## Privacidade

- O app exige login (simulado agora, Supabase Auth depois).
- Com Supabase, o RLS bloqueia leitura anônima; as chaves públicas não expõem os dados sem sessão.
- E-mails e IDs do WikiTree ficam no banco, mas **e-mails não são exibidos** na interface.
- `robots.txt` e `<meta name="robots" content="noindex, nofollow">` evitam indexação.
- Todas as strings vindas do GEDCOM são escapadas antes de entrar no HTML.

---

## Personalização rápida

- **Nome do app:** `src/config.js`.
- **Dados:** substitua `data/family.ged` e rode `npm run parse:ged` (mock) ou `npm run import:supabase` (Supabase).
- **Cores/tipografia:** variáveis no topo de `src/styles.css`.

## Próximos passos sugeridos

- Editar notas/perfis pela interface (hoje é somente leitura).
- Fotos e datas quando o GEDCOM for enriquecido.
- Visão de árvore/diagrama além dos perfis.
- Exportar novamente em GEDCOM ou PDF.
