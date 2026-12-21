# Conhecimento (entrega 1: a base, Notas, Grafo e Aprendizado) — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Páginas ligadas do Conhecimento (nota e conteúdo) com editor no jeito do Notion e texto em Markdown, links `[[ ]]` com citações, e as telas Grafo, Notas, Aprendizado e a página, com capas privadas.

**Architecture:** Migration nova (o Lucas aplica no SQL Editor) com `knowledge_subjects`, `notes` e `note_links`; os links são extraídos por gatilho e renomear, menções e busca são funções do banco, todas testadas no PGlite dentro do repositório. Módulo novo `src/modules/conhecimento/` com `lib/` (regras puras), `editor/` (o contrato do Markdown e o editor TipTap), `hooks/` (Supabase direto), `components/` e `pages/`, carregadas sob demanda pelo `App.tsx`.

**Tech Stack:** React 18 + TypeScript + Vite, Tailwind 4, Radix/shadcn, Supabase (`@supabase/supabase-js`, sem tipos gerados, Storage), TipTap 3 (`@tiptap/*`, MIT), `d3-force`, Vitest + Testing Library (jsdom), `@electric-sql/pglite` (dev).

**Spec:** `docs/superpowers/specs/2026-12-21-flow-conhecimento-design.md` (leia antes de cada tarefa; o plano decide nomes e assinaturas, o desenho decide o comportamento; as "Chamadas minhas" são numeradas e o plano cita "chamada N"). Mockup aprovado: https://claude.ai/artifact/PvDKKg9DJq1XwkUM7vwZDX. Molde de código: `src/modules/habitos/` e `docs/superpowers/plans/2026-12-18-flow-habitos-metricas.md`.

## Global Constraints

- Textos da tela em pt-BR com acento. Datas na tela em DD/MM/AAAA; nunca `new Date("YYYY-MM-DD")` (use `parseISO`).
- **O texto de uma página só é guardado em Markdown** (`notes.content`). Nunca gravar o JSON do TipTap.
- **Abrir e sair sem editar não grava nada** (chamada 27); só mudança feita pela pessoa chama `onMudar`.
- Listas, grafo e busca nunca leem `content` (só a página aberta, as que a citam e a prévia).
- Cores só pelas regras do CLAUDE.md: status `quero` = `warning`, `em_andamento` = `data`, `concluido` = `success` (os tons do `KanbanBoard`); link e destaque = `data` (ciano); o resto preto, branco e cinza; tipo pela forma e pelo tom de cinza (chamada 2). O brilho do ponto aceso é a classe `.brilho-dado` em `src/index.css`. Excluir `bg-destructive-strong`. Nenhuma cor escrita à mão (`src/test/noHardcodedColors.test.ts`).
- Componentes base: `PageHeader` (sem `h1`), `EmptyState`, `SegmentedControl`, `PageSkeleton`, `GroupedList`, `KanbanBoard`.
- O módulo `conhecimento` não importa `@/modules/` de outro módulo; o compartilhado não importa `@/modules/` (`src/test/estrutura.test.ts`).
- Nada de `family_id`. Inserts não mandam `user_id`; antes de gravar, `requireUser(user?.id)` (`src/lib/authGuard.ts`) com `useAuth()`.
- Erro ao gravar: `toast.error("Não deu para salvar. Tente de novo.")` (`@/components/ui/sonner`) e o valor volta ao anterior (`useLista`, como em Hábitos).
- Preferências do aparelho com `usePreferencia`, chaves `flow.conhecimento.<tela>.<coisa>`.
- Todos os pacotes `@tiptap/*` na mesma versão 3.x. Leia `node_modules/@tiptap/markdown` (README e tipos) para a API do Markdown antes de escrever; não use API de memória.
- Link assinado de 3600 s (chamada 29). Bucket `conhecimento`. Prefixo de arquivo `flow-arquivo:`.
- Cada tarefa termina com `npm test` passando, `npx eslint` limpo nos arquivos tocados e um commit em pt-BR no molde `feat(conhecimento): …`, terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Não aplicar a migration nem publicar.

## Review Focus

1. **App fechado logo depois de digitar** (antes do "Salvo"): ao abrir de novo, o texto volta pelo rascunho; se o banco mudou nesse meio-tempo, aparece o conflito em vez de sobrescrever. Testes no `usePagina` (Tarefa 5).
2. **Digitar enquanto uma gravação está a caminho**: a segunda gravação usa o `updated_at` devolvido pela primeira, sem conflito falso e sem perder a última letra. Teste no `usePagina` (Tarefa 5).
3. **Título com caracteres de regex** ("Séries A, B, C (2025)", "C++", "1.5") ao renomear e nas menções: só o título exato é reescrito. Testes no PGlite (Tarefa 1) e em `ligarPrimeiraMencao` (Tarefa 2).
4. **Maiúscula e acento**: `[[discurso]]` liga em "Discurso"; o `[[` acha "Comunicação" digitando "comunicacao"; a busca e as menções ignoram acento. Testes em `montarRede` e `filtrarPorTitulo` (Tarefa 2) e no PGlite (Tarefa 1).
5. **Página enorme** (300 mil caracteres): grava sem erro de busca (o `tsvector` lê só o começo) e abre. Teste no PGlite (Tarefa 1).

---

### Task 1: O banco do Conhecimento, testado no PGlite

**Files:**
- Create: `supabase/migrations/20261221150000_conhecimento.sql`
- Create: `src/test/pgliteSupabase.ts` (o Postgres de teste com o mínimo do Supabase)
- Test: `src/test/migrationConhecimento.test.ts`, `src/test/conhecimentoBanco.test.ts`
- Modify: `package.json` (dev: `@electric-sql/pglite`)

**Interfaces:**
- Produces: tabelas `knowledge_subjects`, `notes`, `note_links` (colunas do desenho, "O banco"); funções `public.f_unaccent(text) returns text` (imutável), `public.rename_note(p_note_id uuid, p_title text) returns public.notes`, `public.note_unlinked_mentions(p_note_id uuid) returns table (id uuid, title text, kind text, trecho text)`, `public.search_notes(p_q text) returns table (id uuid, trecho text)`; bucket `conhecimento`.
- Produces (teste): `bancoComSupabase(): Promise<PGlite>` e `comoUsuario<T>(db: PGlite, userId: string, fn: (tx: Transaction) => Promise<T>): Promise<T>` em `src/test/pgliteSupabase.ts`.

- [ ] **Step 1: Install** `npm install -D @electric-sql/pglite` e escreva `src/test/pgliteSupabase.ts`:
  - `bancoComSupabase()`: `new PGlite({ extensions: { unaccent } })` (`@electric-sql/pglite/contrib/unaccent`) e, antes da migration:
    - os esquemas `auth`, `extensions` e `storage`;
    - o papel `authenticated` e `auth.users (id uuid primary key)`;
    - `auth.uid()` = `nullif(current_setting('request.jwt.claim.sub', true), '')::uuid`;
    - `public.set_updated_at_timestamp()` igual ao do projeto;
    - `storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[])` e `storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text, owner uuid)` com RLS ligada;
    - `storage.foldername(name text) returns text[]`: as partes do caminho sem a última;
    - `grant usage` nos esquemas e `alter default privileges in schema public grant all on tables to authenticated` (o que o Supabase faz sozinho), mais `grant all on storage.objects to authenticated`.
  - Depois roda o arquivo da migration com `exec` e devolve o banco.
  - `comoUsuario`: numa transação, `set local role authenticated` e `set local request.jwt.claim.sub = '<userId>'`.
- [ ] **Step 2: Write the failing tests.**
  - `src/test/migrationConhecimento.test.ts`, no molde de `src/test/migrationHabitos.test.ts`:
    - `begin;` no começo, `commit;` no fim, `notify pgrst, 'reload schema';`;
    - `create table public.knowledge_subjects|notes|note_links` sem `if not exists`;
    - 3 × `enable row level security` e as quatro políticas `<tabela>_<ação>_own` `to authenticated` com `user_id = auth.uid()`;
    - `create extension if not exists unaccent with schema extensions`;
    - `'portuguese'` e `left(content, 200000)` na coluna `search`;
    - `insert into storage.buckets` com `'conhecimento'` e `false`;
    - quatro políticas em `storage.objects` com `(storage.foldername(name))[1] = auth.uid()::text`;
    - `grant execute` das três funções para `authenticated`;
    - sem `security definer` e sem `family_id`.
  - `src/test/conhecimentoBanco.test.ts` (`// @vitest-environment node`; dois usuários em `auth.users`; tudo por `comoUsuario`). Cada `it` com o nome:
    - `"extrai os links ao gravar"`: o texto `"ver [[Discurso]], [[Rapport|o rapport]], [[Discurso#Parte]] e [[ A ]]"` numa página "A" deixa em `note_links` exatamente `["discurso", "rapport"]` (sem repetir, sem a própria).
    - `"refaz os links ao mudar o texto"`: trocar o texto para `"só [[Rapport]]"` deixa `["rapport"]`.
    - `"título único sem diferença de maiúscula"`: "Discurso" e depois "discurso" → erro `23505`.
    - `"título sem [ ] | # ^"`: `"a|b"` → `23514`; `" a"` → `23514`.
    - `"conteúdo exige status e nota não tem status nem fonte"`: conteúdo sem status → `23514`; nota com `status` ou `source` → `23514`.
    - `"completed_at segue o status"`: conteúdo `quero` → nulo; `concluido` → preenchido; `em_andamento` → nulo.
    - `"renomear reescreve os links"`: B com `"Sobre [[discurso]], [[Discurso|o discurso]] e [[Discurso#Parte]]."`; `rename_note(A, 'Discurso persuasivo')` → o texto de B fica `"Sobre [[Discurso persuasivo]], [[Discurso persuasivo|o discurso]] e [[Discurso persuasivo#Parte]]."` e os links de B, `["discurso persuasivo"]`.
    - `"renomear título com caracteres de regex"`: "Séries A, B, C (2025)" → "Séries (v2)" reescreve `[[Séries A, B, C (2025)]]` e não toca `[[Séries A, B, C 2025]]`.
    - `"renomear para um título que existe dá erro e não muda nada"`: `23505`, e o texto de B fica igual.
    - `"menções sem link"`: página "Comunicação"; C `"comunicacao eficaz começa aqui"` entra; D `"[[Comunicação]] e comunicação"` não entra (já cita); E `"comunicações"` não entra (não é a palavra inteira). O `trecho` de C contém `"comunicacao eficaz"`.
    - `"busca em português sem acento"`: `search_notes('comunicacao')` acha a página com "Comunicação" no texto; `search_notes('discur')` acha "discurso" (prefixo).
    - `"texto grande grava"`: `content` com 300 000 caracteres grava sem erro.
    - `"RLS por usuário"`: o usuário 2 não vê as páginas, os links nem os assuntos do 1, e `rename_note` numa página do 1 não muda nada.
    - `"capas só na própria pasta"`: o usuário 1 grava `storage.objects` em `'<uid1>/a.png'` no bucket `conhecimento`; em `'<uid2>/a.png'`, a RLS recusa.
- [ ] **Step 3: Run** `npx vitest run src/test/migrationConhecimento.test.ts src/test/conhecimentoBanco.test.ts` — Expected: FAIL (a migration não existe).
- [ ] **Step 4: Write the migration.**
  - **Cabeçalho** como o de Hábitos: o que é, o link do desenho, "Aplicar ANTES de publicar o app novo", e o diagnóstico (`to_regclass` das três tabelas = nulo; `to_regprocedure('public.set_updated_at_timestamp()')` não nulo).
  - **Padrões de tabela** iguais aos de Hábitos.
  - **`knowledge_subjects`**: único `(user_id, lower(name))`.
  - **`notes`**:
    - as colunas e checagens de "O banco" no desenho;
    - o título com a regex `'^[^\[\]|#^\r\n]+$'`;
    - `tags` validadas por uma função imutável `public.note_tags_valid(text[])`: cada tag minúscula, sem espaço nem `#`, 1 a 60 caracteres; no máximo 30;
    - `cover ~ '^(flow-arquivo:|https://)'`;
    - `url ~ '^https?://'`;
    - `search tsvector generated always as (setweight(to_tsvector('portuguese'::regconfig, public.f_unaccent(title)), 'A') || setweight(to_tsvector('portuguese'::regconfig, public.f_unaccent(left(content, 200000))), 'B')) stored`, com GIN;
    - os índices `(user_id, lower(title))` único e `(user_id, updated_at desc)`.
  - **`f_unaccent`**: `select extensions.unaccent('extensions.unaccent'::regdictionary, $1)`, `immutable parallel safe strict`.
  - **`note_links`**:
    - chave primária `(from_note_id, to_title)`, `user_id not null` sem padrão (o gatilho grava o da página), índice `(user_id, to_title)`;
    - as políticas de insert e delete também conferem que a página de origem é do usuário.
  - **Gatilho de links** (`after insert or update of content, title on public.notes`):
    - apaga os links da página;
    - insere `lower(btrim(m[1]))` de `regexp_matches(new.content, '\[\[([^\[\]|#^]+)(?:[#^][^\[\]|]*)?(?:\|[^\[\]]*)?\]\]', 'g')`;
    - ignora o vazio e o próprio `lower(new.title)`, com `on conflict do nothing`.
  - **Gatilho de `completed_at`**: `before insert or update of status`.
  - **`rename_note`**:
    - lê o título antigo e atualiza o título (o `23505` sobe como está);
    - para cada página do usuário com link para `lower(antigo)` (menos ela), aplica `regexp_replace(content, '\[\[\s*' || <antigo escapado> || '\s*(?=[\]|#^])', '[[' || <novo escapado para a substituição>, 'gi')`;
    - devolve a linha renomeada.
    - Escape: os metacaracteres de regex do título antigo, e `\` e `&` do novo.
  - **`note_unlinked_mentions`**:
    - páginas do usuário, menos a própria, sem link para `lower(title)`, cujo `f_unaccent(lower(content))` casa `'\m' || <título sem acento, minúsculo e escapado> || '\M'`;
    - `trecho` = até 160 caracteres em volta da primeira menção, no texto original;
    - `order by updated_at desc limit 20`.
  - **`search_notes`**:
    - o `tsquery` é montado das palavras de `f_unaccent(lower(p_q))`, cada uma com `:*`, unidas por `&`;
    - `trecho` = `ts_headline('portuguese', content, <query>, 'MaxWords=24, MinWords=8, StartSel="", StopSel=""')`;
    - `order by ts_rank(search, <query>) desc limit 50`;
    - texto vazio devolve nada.
  - **Funções**: `language plpgsql` ou `sql`, `set search_path = public, extensions`, sem `security definer`, cada uma com `grant execute … to authenticated`.
  - **Storage**: `insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('conhecimento', 'conhecimento', false, 5242880, array['image/png','image/jpeg','image/webp','image/gif']) on conflict (id) do nothing`, e as políticas `conhecimento_<ação>_own` em `storage.objects`.
- [ ] **Step 5: Run** `npx vitest run src/test/migrationConhecimento.test.ts src/test/conhecimentoBanco.test.ts` — Expected: PASS.
- [ ] **Step 6: Commit** `feat(conhecimento): banco das páginas, links e assuntos, testado no PGlite`.

---

### Task 2: Regras puras

**Files:**
- Create: `src/modules/conhecimento/lib/tipos.ts`, `nomes.ts`, `links.ts`, `rede.ts`, `textos.ts`, `youtube.ts`, `arquivos.ts`
- Test: `src/test/conhecimentoRegras.test.ts`

**Interfaces:**
- Produces (`tipos.ts`):
  - `type TipoDePagina = "nota" | "conteudo"`
  - `type Fonte = "curso" | "video" | "artigo" | "podcast" | "pesquisa" | "outro"`
  - `type Status = "quero" | "em_andamento" | "concluido"`
  - `type Pagina = { id: string; kind: TipoDePagina; title: string; subject_id: string | null; tags: string[]; cover: string | null; source: Fonte | null; status: Status | null; url: string | null; completed_at: string | null; created_at: string; updated_at: string }`
  - `type PaginaCompleta = Pagina & { content: string }`
  - `type PaginaResumo = Pick<Pagina, "id" | "title" | "kind">`
  - `type CamposDaPagina = Pick<Pagina, "subject_id" | "tags" | "cover" | "source" | "status" | "url">`
  - `type Assunto = { id: string; name: string; position: number }`
  - `type Link = { from_note_id: string; to_title: string }`
  - `type Previa = { title: string; kind: TipoDePagina; trecho: string; citadoEm: number }`
  - `type Citacao = { id: string; title: string; kind: TipoDePagina; trecho: string }`
- Produces (`nomes.ts`):
  - `TIPO_LABEL` (`Nota`, `Conteúdo`)
  - `FONTE_LABEL` (`Curso`, `Vídeo`, `Artigo`, `Podcast`, `Pesquisa`, `Outro`) e `FONTES: Fonte[]` nessa ordem
  - `statusLabel(kind: TipoDePagina, s: Status): string` (conteúdo: `Quero estudar`, `Estudando`, `Concluído`)
  - `TOM_DO_STATUS: Record<Status, "warning" | "data" | "success">`
  - `TELA_DO_TIPO: Record<TipoDePagina, { label: string; path: string }>` (`Notas` `/conhecimento/notas`; `Aprendizado` `/conhecimento/aprendizado`)
  - `caminhoDaPagina(p: { id: string; kind: TipoDePagina }): string`
- Produces (`links.ts`):
  - `normalizarTitulo(t: string): string` (`lower(trim)`)
  - `extrairLinks(md: string): string[]`: a mesma regra do gatilho, normalizados, sem repetir
  - `erroNoTitulo(t: string): string | null`: `"Dê um título."`, `"O título pode ter até 200 caracteres."` ou `"O título não pode ter [ ] | # ^."`
  - `semAcento(t: string): string` (NFD, sem marcas, minúsculo)
  - `filtrarPorTitulo<T extends { title: string }>(itens: T[], q: string): T[]`: contém, sem acento, os que começam com `q` primeiro
- Produces (`rede.ts`):
  - `type No = PaginaResumo & { ligacoes: number }`, `type Aresta = { de: string; para: string }`, `type Rede = { nos: No[]; arestas: Aresta[] }`
  - `montarRede(paginas: PaginaResumo[], links: Link[]): Rede`: resolve `to_title` por `normalizarTitulo(title)`, descarta sem destino e repetidas; `ligacoes` = vizinhos distintos
  - `filtrarRede(rede: Rede, tipos: ReadonlySet<TipoDePagina>): Rede` (recalcula `ligacoes`)
  - `vizinhanca(rede: Rede, centro: string, niveis: 1 | 2): Rede`
  - `ligacoesDe(rede: Rede, id: string): { ligaPara: string[]; citadoEm: string[] }`
  - `linksSemDestino(md: string, paginas: PaginaResumo[]): string[]` (os títulos como escritos)
- Produces (`textos.ts`):
  - `proximoSemTitulo(titulos: string[]): string` (`"Sem título"`, `"Sem título 2"`…)
  - `textoSimples(md: string, max = 200): string` (sem marcação, `[[A|b]]` vira `b`, `[[A]]` vira `A`)
  - `trechoEmVolta(md: string, titulo: string, raio = 80): string | null` (em volta do primeiro `[[titulo`, sem diferença de maiúscula)
  - `ligarPrimeiraMencao(md: string, titulo: string): string | null`:
    - troca a primeira menção solta (palavra inteira, sem acento e maiúscula, fora de `[[ ]]` e de código) por `[[Título]]`;
    - se o texto escrito difere do título, usa `[[Título|texto escrito]]`;
    - devolve `null` se não achar.
  - `titulosDoTexto(md: string): { nivel: 1 | 2 | 3; texto: string; indice: number }[]` (fora de bloco de código)
- Produces (`youtube.ts`): `idDoYoutube(url: string): string | null` (`watch?v=`, `youtu.be/`, `/shorts/`, `/embed/`); `capaDoYoutube(url: string): string | null` → `https://i.ytimg.com/vi/<id>/hqdefault.jpg`.
- Produces (`arquivos.ts`): `PREFIXO_ARQUIVO = "flow-arquivo:"`; `ehArquivo(src: string): boolean`; `caminhoDoArquivo(src: string): string`; `srcDoArquivo(caminho: string): string`; `TIPOS_DE_IMAGEM` (os quatro do bucket); `LIMITE_DE_IMAGEM = 5 * 1024 * 1024`; `erroNaImagem(f: { type: string; size: number }): string | null` (`"Só imagens PNG, JPG, WebP ou GIF."`, `"A imagem passa de 5 MB."`).

- [ ] **Step 1: Write the failing tests** `src/test/conhecimentoRegras.test.ts`, entre eles:
  - `extrairLinks("[[Discurso]] [[discurso|x]] [[Rapport#a]] [[ ]]")` = `["discurso", "rapport"]`.
  - `erroNoTitulo("a#b")` = `"O título não pode ter [ ] | # ^."`; `erroNoTitulo("  ")` = `"Dê um título."`.
  - `montarRede` com "Discurso" (n1), "Curso" (c1) e links `c1 → "discurso"`, `c1 → "nao existe"`, `n1 → "discurso"` (próprio): uma aresta `c1 → n1`, `ligacoes` 1 e 1.
  - `filtrarRede` sem `conteudo` tira c1 e a aresta; n1 fica com 0.
  - `vizinhanca` numa corrente a–b–c–d com centro b: nível 1 = {a, b, c}; nível 2 = {a, b, c, d}.
  - `filtrarPorTitulo([{title:"Comunicação"},{title:"Rapport"}], "comunicacao")` acha "Comunicação"; `"rap"` põe "Rapport" primeiro.
  - `proximoSemTitulo(["Sem título", "Sem título 2"])` = `"Sem título 3"`.
  - `ligarPrimeiraMencao("O discurso e [[Discurso]]", "Discurso")` = `"O [[Discurso|discurso]] e [[Discurso]]"`; em `"Séries A, B, C (2025) são"` com o título "Séries A, B, C (2025)" = `"[[Séries A, B, C (2025)]] são"`; em `"discursos"` = `null`; dentro de `` `discurso` `` = `null`.
  - `trechoEmVolta("…muito texto… ver [[Discurso]] agora", "discurso")` contém `"ver Discurso agora"`.
  - `textoSimples("## Título\n- **um** [[A|b]]")` = `"Título um b"`.
  - `titulosDoTexto("# A\n```\n# não\n```\n## B")` = A (1, índice 0) e B (2, índice 1).
  - `idDoYoutube` de `https://www.youtube.com/watch?v=abc123XYZ_-&t=1`, `https://youtu.be/abc123XYZ_-` e `https://youtube.com/shorts/abc123XYZ_-` = `"abc123XYZ_-"`; de `https://vimeo.com/1` = `null`.
  - `erroNaImagem({ type: "application/pdf", size: 1 })` e `({ type: "image/png", size: 6_000_000 })` dão as mensagens.
- [ ] **Step 2: Run** `npx vitest run src/test/conhecimentoRegras.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** os sete arquivos.
- [ ] **Step 4: Run** `npx vitest run src/test/conhecimentoRegras.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(conhecimento): regras de links, rede, textos, capas e nomes`.

---

### Task 3: O contrato do Markdown

**Files:**
- Create: `src/modules/conhecimento/editor/extensoes.ts`, `src/modules/conhecimento/editor/markdown.ts`, `src/modules/conhecimento/editor/modelos.ts`
- Modify: `package.json` (`@tiptap/react`, `@tiptap/pm`, `@tiptap/core`, `@tiptap/starter-kit`, `@tiptap/markdown`, `@tiptap/suggestion`, `@tiptap/extension-task-list`, `@tiptap/extension-task-item`, `@tiptap/extension-image`, `@tiptap/extension-highlight`, `@tiptap/extension-placeholder`, `@tiptap/extension-file-handler`, `@tiptap/extension-drag-handle-react`, `@tiptap/extension-drag-handle`, mesma versão 3.x)
- Test: `src/test/conhecimentoMarkdown.test.ts`

**Interfaces:**
- Produces:
  - `extensoesDoTexto(): Extensions`: o esquema do texto, o mesmo no editor e nos testes.
    - Nós `wikiLink` (inline, atômico; attrs `titulo: string`, `ancora: string | null` — o que vem depois de `#` ou `^`, com o sinal — e `texto: string | null`), `destaque` (bloco; attrs `tipo: string`, `titulo: string | null`; conteúdo de blocos), `markdownCru` (bloco atômico; attr `md: string`) e `image` (bloco).
    - Marca `highlight` (`==`).
    - Quebra de linha simples = `hardBreak`.
  - `deMarkdown(md: string): JSONContent` e `paraMarkdown(doc: JSONContent): string` em `markdown.ts` (sem DOM; um `Editor` sem elemento serve).
  - `MODELO: Record<TipoDePagina, string>` em `modelos.ts`: `nota` = `""`; `conteudo` = um destaque `resumo` vazio seguido dos títulos `## O que ficou` e `## Anotações` (chamada 16), escrito na forma canônica.
- [ ] **Step 1: Install** os pacotes (`npm install`, todos na mesma versão).
- [ ] **Step 2: Write the failing tests** `src/test/conhecimentoMarkdown.test.ts`:
  - `it.each` **ida e volta igual** (`paraMarkdown(deMarkdown(x)) === x`) para cada um:
    - `"# Título\n\nTexto com **negrito**, *itálico*, ~~riscado~~, \`código\` e ==realce==."`
    - `"- um\n- dois\n  - dois.um\n\n1. primeiro\n2. segundo"`
    - `"- [ ] fazer\n- [x] feito"`
    - `"Ver [[Discurso]], [[Rapport|o rapport]] e [[Nota#Seção]].\n\nLink [Flow](https://flowforbes.vercel.app)."`
    - `"> [!resumo] Em uma frase\n> Comunicar é escolher.\n>\n> - ponto"`
    - `"> Uma citação."`
    - `"![capa](flow-arquivo:u1/abc.png)\n\n![](https://i.ytimg.com/vi/x/hqdefault.jpg)"`
    - `"\`\`\`ts\nconst a = 1;\n\`\`\`"`
    - `"antes\n\n---\n\ndepois"`
    - `"linha um\nlinha dois"`
    - `"| a | b |\n|---|---|\n| 1 | 2 |"`
    - `"<aside>\nnota do Notion\n</aside>"`
    - `MODELO.conteudo`
  - **Normaliza**: `"* a\n* b"` → `"- a\n- b"`; `"__forte__"` → `"**forte**"`; `"texto\n\n\n\nmais"` → `"texto\n\nmais"`.
  - **Lê os nós certos**:
    - `deMarkdown("linha um\nlinha dois")` tem um parágrafo com um `hardBreak`;
    - `deMarkdown("[[Discurso#Parte|o discurso]]")` tem `wikiLink` com `{ titulo: "Discurso", ancora: "#Parte", texto: "o discurso" }`;
    - a tabela vira `markdownCru` com `md` igual à entrada;
    - `"> [!atencao]\n> cuidado"` vira `destaque` com `tipo: "atencao"`;
    - `"> [!xyz]\n> a"` também vira `destaque`, e a ida e volta mantém `xyz`.
  - **Não perde texto**: `deMarkdown("Texto[^1]\n\n[^1]: nota")` → `paraMarkdown` ainda contém `"nota"`.
- [ ] **Step 3: Run** `npx vitest run src/test/conhecimentoMarkdown.test.ts` — Expected: FAIL.
- [ ] **Step 4: Implement** as extensões e `markdown.ts` com o `@tiptap/markdown`: parse e render próprios de `wikiLink`, `destaque` e `highlight`. Todo bloco que o parser não reconhece vira `markdownCru` com o texto bruto do bloco. A forma canônica: blocos separados por uma linha em branco, sem quebra de linha no fim, tópicos com `- `, aninhamento de 2 espaços, linha vazia dentro de destaque como `>`.
- [ ] **Step 5: Run** `npx vitest run src/test/conhecimentoMarkdown.test.ts` — Expected: PASS.
- [ ] **Step 6: Commit** `feat(conhecimento): o contrato do Markdown do editor`.

---

### Task 4: Listas: páginas e assuntos

**Files:**
- Create: `src/modules/conhecimento/hooks/usePaginas.ts`, `src/modules/conhecimento/hooks/useAssuntos.ts`
- Test: `src/test/conhecimentoHooks.test.tsx`

**Interfaces:**
- Consumes: tipos, `proximoSemTitulo`, `textoSimples`, `montarRede`, `normalizarTitulo` (Tarefa 2); `MODELO` (Tarefa 3); `useLista`, `soAsChaves`.
- Produces:
  - `useAssuntos(): { assuntos: Assunto[]; loading: boolean; criar(name: string): Promise<Assunto | null>; renomear(id: string, name: string): Promise<boolean>; apagar(id: string): Promise<boolean>; reordenar(ids: string[]): Promise<void> }`. Nome repetido (`23505`) → `toast.error("Já existe um assunto com esse nome.")` e `null`/`false`.
  - `type NovaPagina = { kind: TipoDePagina; title?: string; subject_id?: string | null }`.
  - `usePaginas()` devolve:
    - `paginas: Pagina[]`, `links: Link[]`, `loading: boolean`;
    - `criar(n: NovaPagina): Promise<Pagina | null>`: título padrão `proximoSemTitulo`; `content = MODELO[kind]`; conteúdo nasce `quero`;
    - `atualizar(id: string, campos: Partial<CamposDaPagina>): Promise<boolean>`: otimista; ao gravar um `url` do YouTube numa página sem `cover`, manda junto `cover = capaDoYoutube(url)` (chamada 12);
    - `buscar(q: string): Promise<{ id: string; trecho: string }[]>` (RPC `search_notes`);
    - `previa(id: string): Promise<Previa | null>`: lê só o `content` da página, `textoSimples`; `citadoEm` pela rede; guarda na memória até `recarregar`;
    - `recarregar(): Promise<void>`.
  - Colunas lidas: `PAGINA_COLUNAS = "id, kind, title, subject_id, tags, cover, source, status, url, completed_at, created_at, updated_at"` (exportada), sem `content`.
- [ ] **Step 1: Write the failing tests** `src/test/conhecimentoHooks.test.tsx` com o `supabase` mocado (no molde de `src/test/habitosHooks.test.tsx`):
  - `usePaginas` lê `notes` com `PAGINA_COLUNAS`, sem `content`, e `note_links`.
  - `criar({ kind: "conteudo" })` com "Sem título" já existente insere `{ kind: "conteudo", title: "Sem título 2", content: MODELO.conteudo, status: "quero" }`, sem `user_id`.
  - `atualizar(id, { status: "concluido" })` muda na hora; erro do banco → volta ao anterior e mostra o toast padrão.
  - `atualizar(id, { url: "https://youtu.be/abc123XYZ_-" })` numa página sem capa manda `cover: "https://i.ytimg.com/vi/abc123XYZ_-/hqdefault.jpg"`; com capa, não manda `cover`.
  - `useAssuntos().criar("Gestão")` com `23505` → toast `"Já existe um assunto com esse nome."` e `null`.
- [ ] **Step 2: Run** `npx vitest run src/test/conhecimentoHooks.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** os dois hooks.
- [ ] **Step 4: Run** `npx vitest run src/test/conhecimentoHooks.test.tsx` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(conhecimento): listas de páginas e assuntos`.

---

### Task 5: A página aberta: salvar, rascunho e conflito

**Files:**
- Create: `src/modules/conhecimento/hooks/usePagina.ts`, `src/modules/conhecimento/lib/rascunho.ts`
- Test: `src/test/conhecimentoPagina.test.tsx`

**Interfaces:**
- Consumes: tipos (Tarefa 2), `PAGINA_COLUNAS` (Tarefa 4).
- Produces (`rascunho.ts`): `type Rascunho = { content: string; base: string }`; `guardarRascunho(id: string, r: Rascunho): void`; `lerRascunho(id: string): Rascunho | null`; `apagarRascunho(id: string): void` — `localStorage`, chave `flow.conhecimento.rascunho.<id>`, falha de armazenamento ignorada.
- Produces: `usePagina(id: string | undefined)` devolve:
  - `pagina: PaginaCompleta | null`, `loading: boolean`, `naoExiste: boolean`
  - `estado: "salvo" | "pendente" | "salvando" | "erro"`
  - `versaoDoTexto: number`: sobe quando o texto é trocado de fora (rascunho restaurado, versão nova escolhida); o editor remonta com ela
  - `mudarTexto(md: string): void`
  - `salvarAgora(): Promise<void>`
  - `renomear(title: string): Promise<string | null>`: a mensagem de erro, ou `null`; usa `rename_note`, e `23505` = `"Já existe uma página com esse nome."`
  - `atualizar(campos: Partial<CamposDaPagina>): Promise<boolean>`
  - `mudarTipo(kind: TipoDePagina): Promise<boolean>`: virar conteúdo grava `status: "quero"`; virar nota grava `status: null, source: null`
  - `excluir(): Promise<boolean>`: apaga a capa `flow-arquivo:` do bucket depois de apagar a página, com `supabase.storage.from("conhecimento").remove([caminhoDoArquivo(cover)])` (chamada 19). Uma falha ao apagar o arquivo não desfaz a exclusão.
  - `conflito: { nova: PaginaCompleta; minha: string } | null` e `resolverConflito(escolha: "nova" | "minha"): Promise<void>`
- Regras (chamadas 17, 18 e 28):
  - Gravar texto: `update({ content })` com `.eq("id", id).eq("updated_at", base)` e `select("updated_at")`.
    - Nenhuma linha → relê a página → `conflito`.
    - Gravou → `base` = o `updated_at` devolvido e o rascunho some.
    - Toda gravação de campo, título ou tipo também atualiza `base`.
  - Gravação adiada 1000 ms depois da última mudança, e feita na hora ao esconder o app (`visibilitychange`), no `pagehide` e ao sair da tela.
  - Uma gravação por vez: mudança durante uma gravação espera e grava em seguida, com a `base` nova.
  - Rascunho a cada mudança, no máximo a cada 300 ms, e sempre ao esconder o app.
  - Ao abrir, com rascunho:
    - `base` igual ao `updated_at` do banco → aplica o texto, `versaoDoTexto + 1`, grava;
    - diferente, com texto diferente → `conflito { nova: banco, minha: rascunho }`;
    - texto igual → apaga o rascunho.
- [ ] **Step 1: Write the failing tests** `src/test/conhecimentoPagina.test.tsx` (`supabase` mocado, relógio falso). Cada `it` com o nome:
  - `"grava 1 s depois de parar de digitar, com a base"`.
  - `"não grava ao abrir e sair sem mudar"`: nenhum `update`.
  - `"mudança durante a gravação usa a base nova"`: A, a gravação pendente, B; a primeira devolve `t2`; a segunda grava B com `eq("updated_at", "t2")`; sem conflito.
  - `"banco mudou: conflito em vez de sobrescrever"`: o `update` devolve `[]` → relê → `conflito.nova.content` é o do banco e `conflito.minha` o digitado.
  - `"Manter a minha grava sobre a nova"` e `"Ver a nova troca o texto"` (`versaoDoTexto` sobe e o rascunho some).
  - `"rascunho volta quando o banco não mudou"` e `"rascunho com banco mudado vira conflito"`.
  - `"esconder o app grava na hora"` (`visibilitychange` com `document.visibilityState = "hidden"`).
  - `"renomear com nome repetido devolve a mensagem"`.
  - `"virar nota limpa status e fonte"`.
  - `"página que não existe"`: `naoExiste`.
- [ ] **Step 2: Run** `npx vitest run src/test/conhecimentoPagina.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** `rascunho.ts` e `usePagina.ts`.
- [ ] **Step 4: Run** `npx vitest run src/test/conhecimentoPagina.test.tsx` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(conhecimento): página aberta salva sozinha, com rascunho e conflito`.

---

### Task 6: Arquivos e citações

**Files:**
- Create: `src/modules/conhecimento/hooks/useArquivos.ts`, `src/modules/conhecimento/hooks/useCitacoes.ts`, `src/modules/conhecimento/lib/imagem.ts`
- Test: `src/test/conhecimentoArquivos.test.tsx`

**Interfaces:**
- Consumes: `arquivos.ts`, `textos.ts` (`trechoEmVolta`, `ligarPrimeiraMencao`), tipos (Tarefa 2).
- Produces:
  - `reduzirImagem(f: File, lado = 1600): Promise<Blob>` em `imagem.ts`: `createImageBitmap` + canvas para WebP; GIF e imagem já menor que `lado` voltam como estão (chamada 11).
  - `useArquivos()` devolve `{ urlDe(src: string | null | undefined): string | undefined; enviar(f: File): Promise<string | null>; apagar(src: string): Promise<void> }`.
    - `urlDe`: `https://` volta igual; `flow-arquivo:` sai de uma memória compartilhada pelo módulo. O que falta é pedido em lote (`createSignedUrls(caminhos, 3600)`) no próximo quadro, e o hook redesenha quando chega. É pedido de novo 5 minutos antes de vencer.
    - `enviar`: `erroNaImagem` → `toast.error(<mensagem>)` e `null`; depois `reduzirImagem`, de novo o limite, e `upload` em `<user_id>/<uuid>.<ext>`. Devolve `srcDoArquivo(caminho)`.
  - `useCitacoes(pagina: { id: string; title: string } | null)` devolve `{ citadoEm: Citacao[]; mencoes: Citacao[]; loading: boolean; ligar(id: string): Promise<boolean>; recarregar(): Promise<void> }`.
    - `citadoEm`: os `note_links` com `to_title = normalizarTitulo(title)` → `id, title, kind, content` dessas páginas → `trechoEmVolta`.
    - `mencoes`: a RPC `note_unlinked_mentions`.
    - `ligar(id)`: lê `content` e `updated_at` da outra página, aplica `ligarPrimeiraMencao` e grava com `.eq("updated_at", lido)`. Se não gravar, tenta uma vez mais. Depois recarrega.
- [ ] **Step 1: Write the failing tests** `src/test/conhecimentoArquivos.test.tsx` (`supabase` mocado, `reduzirImagem` mocado):
  - Duas chamadas de `urlDe` no mesmo quadro geram um só `createSignedUrls` com os dois caminhos e `3600`.
  - `urlDe("https://x/y.png")` = `"https://x/y.png"`.
  - `enviar` de um PDF → toast e nenhum `upload`; de um PNG → `upload` num caminho que começa com o id do usuário, e devolve `flow-arquivo:<caminho>`.
  - `useCitacoes` monta `citadoEm` com o trecho.
  - `ligar` grava o texto com o link e o `eq("updated_at", …)`.
- [ ] **Step 2: Run** `npx vitest run src/test/conhecimentoArquivos.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** os três arquivos.
- [ ] **Step 4: Run** `npx vitest run src/test/conhecimentoArquivos.test.tsx` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(conhecimento): capas e imagens privadas, citações e menções`.

---

### Task 7: O editor

**Files:**
- Create: `src/modules/conhecimento/editor/EditorDeTexto.tsx`, `editor/DobrarTitulos.ts`, `editor/MenuDeBlocos.tsx`, `editor/SugestaoDeLinks.tsx`, `editor/PreviaDoLink.tsx`
- Test: `src/test/conhecimentoEditor.test.tsx`

**Interfaces:**
- Consumes: `extensoesDoTexto`, `deMarkdown`, `paraMarkdown` (Tarefa 3); `filtrarPorTitulo`, `normalizarTitulo` (Tarefa 2); tipos `PaginaResumo`, `Previa`.
- Produces:
  - `type ComandosDoEditor = { irParaTitulo(indice: number): void }`.
  - `EditorDeTexto(props)`, com as props:
    - `paginaId: string`, `markdown: string`, `onMudar(md: string): void`;
    - `paginas: PaginaResumo[]`, `onAbrirLink(titulo: string): void`, `previa(titulo: string): Promise<Previa | null>`;
    - `enviarImagem(f: File): Promise<string | null>`, `urlDe(src: string): string | undefined`;
    - `comandos?: Ref<ComandosDoEditor>`.
  - A tela passa `key={versaoDoTexto}` para remontar.
  - `MENU_DE_BLOCOS: { id: string; label: string; atalho?: string }[]` exportado. Os ids: `texto`, `titulo1`, `titulo2`, `titulo3`, `topicos`, `numerada`, `tarefas`, `destaque`, `citacao`, `divisoria`, `imagem`, `codigo`.
- Comportamento:
  - `onMudar(paraMarkdown(doc))` só nas mudanças da pessoa (`transaction.docChanged`, sem a carga inicial).
  - **Títulos que abrem e fecham** (chamada 8): uma seta ao lado de cada título esconde, por decoração, os blocos até o próximo título do mesmo nível ou maior. Os índices dos títulos fechados ficam em `localStorage` na chave `flow.conhecimento.dobras.<paginaId>`.
  - **`/` no começo de um bloco** abre `MENU_DE_BLOCOS`, filtrável digitando; "imagem" abre o seletor de arquivo.
  - **`[[`** abre a sugestão: até 8 de `filtrarPorTitulo(paginas, q)` com o tipo, e por último `Criar «q»` quando nenhum título bate exato. Enter insere `wikiLink { titulo }`.
  - **Link no texto**:
    - com destino: `text-data` e cursor de mão;
    - sem destino: `text-data/60 underline decoration-dashed`;
    - clicar chama `onAbrirLink(titulo)`;
    - parar o mouse 400 ms mostra `PreviaDoLink` (título, tipo, trecho, "Citado em N").
  - **Colar ou soltar imagem** (`FileHandler`) → `enviarImagem` → insere `image { src }`. A imagem é desenhada com `urlDe(src)`.
  - **`markdownCru`** aparece como bloco em fonte mono, editável como texto.
  - **Destaque** (chamada 9): um bloco de vidro (`.glass-inner`) com o ícone do tipo (resumo `ScrollText`, ideia `Lightbulb`, nota `StickyNote`, atencao `TriangleAlert`) e o título. O de `atencao` tem borda e ícone `warning`; os outros, cinza; o tipo desconhecido aparece como nota.
  - Alça de arrastar bloco. Placeholder `"Escreva, ou / para blocos"`.
- [ ] **Step 1: Write the failing tests** `src/test/conhecimentoEditor.test.tsx`. Cada `it` com o nome:
  - `"mostra o texto do Markdown"`: título, tópico e o link "Discurso" com classe de dado.
  - `"link sem destino fica pontilhado"`: `[[Nada]]` com `paginas` sem "Nada".
  - `"clicar no link abre"`: `onAbrirLink("Discurso")`.
  - `"não chama onMudar ao montar"`.
  - `"mudança da pessoa vira Markdown"`: inserir texto por um comando do editor → `onMudar` com o Markdown.
  - `"fechar um título esconde a seção e lembra"`: a seta fecha; `localStorage` tem o índice; remontado, continua fechado.
  - `"irParaTitulo abre o título fechado"`.
  - `"menu de blocos tem os itens"`: os 12 ids de `MENU_DE_BLOCOS`.
- [ ] **Step 2: Run** `npx vitest run src/test/conhecimentoEditor.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** o editor e as quatro peças.
- [ ] **Step 4: Run** `npx vitest run src/test/conhecimentoEditor.test.tsx` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(conhecimento): editor com blocos, links e títulos que abrem e fecham`.

---

### Task 8: O grafo (componente)

**Files:**
- Create: `src/modules/conhecimento/components/grafo/Grafo.tsx`, `src/modules/conhecimento/components/grafo/simulacao.ts`
- Modify: `package.json` (`d3-force`, `@types/d3-force` dev), `src/index.css` (classe `.brilho-dado`: `filter: drop-shadow(0 0 6px hsl(var(--data) / 0.6))`)
- Test: `src/test/conhecimentoGrafo.test.tsx`

**Interfaces:**
- Consumes: `Rede`, `No`, `vizinhanca` (Tarefa 2).
- Produces:
  - `criarSimulacao(rede: Rede, opcoes: { centro?: string | null }): { posicoes: Map<string, { x: number; y: number }>; passo(n?: number): void; reaquecer(): void; fixar(id: string, x: number | null, y: number | null): void; parar(): void }` em `simulacao.ts` (d3-force; com `centro`, ele fica fixo em 0,0).
  - `Grafo(props)`, com as props:
    - `rede: Rede`, `selecionada: string | null`, `centro?: string | null`, `destaque?: ReadonlySet<string>`;
    - `onSelecionar(id: string | null): void`, `onPairar?(id: string | null): void`, `onAbrir?(id: string): void`;
    - `compacto?: boolean`, `"aria-label": string`.
  - O componente expõe `zoom(+1 | -1)` e `centralizar()` por `ref` (`type ControlesDoGrafo`).
- Comportamento (chamadas 2 e 23):
  - **Formas**: SVG; nota = círculo em `text-muted-foreground`; conteúdo = quadrado arredondado em `text-foreground/70`; raio crescendo com `ligacoes`.
  - **Arestas** finas em `stroke-white/10`; as do ponto aceso em `stroke-data`.
  - **Aceso**: o ponto sob o mouse ou o foco, e os vizinhos, ficam `text-data` com `.brilho-dado`; o resto vai a 20% de opacidade.
  - **Títulos** com até 24 caracteres e reticências, inteiros com zoom ≥ 1,6 ou aceso. `compacto` mostra só os títulos acesos.
  - **Arrastar** um ponto o fixa enquanto arrasta. Arrastar o fundo move a vista; roda e pinça dão zoom. `compacto` não move a vista.
  - **Teclado**: cada ponto é `role="button"`, `tabIndex=0` e `aria-label` `"<título>, <tipo>, <n> ligações"`. Enter seleciona; Enter de novo, ou clique duplo, chama `onAbrir`.
  - **Animação**: com `prefers-reduced-motion`, 300 passos de uma vez e sem animação; sem ela, `requestAnimationFrame` até a rede assentar.
- [ ] **Step 1: Write the failing tests** `src/test/conhecimentoGrafo.test.tsx` (`matchMedia` de movimento reduzido = true, para a rede assentar na hora). Cada `it` com o nome:
  - `"criarSimulacao dá posições finitas e fixa o centro"`.
  - `"um botão por página, com o rótulo"`: `"Discurso, Nota, 2 ligações"`.
  - `"pairar acende os vizinhos"`: o vizinho ganha `brilho-dado`, e um ponto solto fica com opacidade reduzida.
  - `"clicar seleciona e Enter de novo abre"`.
  - `"título longo encurtado"`: 30 caracteres → 24 e "…".
- [ ] **Step 2: Run** `npx vitest run src/test/conhecimentoGrafo.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** `simulacao.ts`, `Grafo.tsx` e a classe no CSS.
- [ ] **Step 4: Run** `npx vitest run src/test/conhecimentoGrafo.test.tsx src/test/noHardcodedColors.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(conhecimento): grafo em rede com d3-force`.

---

### Task 9: Tela Grafo

**Files:**
- Create: `src/modules/conhecimento/pages/Grafo.tsx`, `src/modules/conhecimento/components/LateralDoGrafo.tsx`
- Test: `src/test/conhecimentoTelas.test.tsx` (as telas da entrega; as Tarefas 10 a 12 acrescentam os seus `describe`)

**Interfaces:**
- Consumes: `usePaginas` (Tarefa 4); `Grafo` (Tarefa 8); `montarRede`, `filtrarRede`, `vizinhanca`, `ligacoesDe`, `filtrarPorTitulo` (Tarefa 2); `caminhoDaPagina`, `TIPO_LABEL`.
- Produces: `export default function GrafoPage()`.
- Comportamento (desenho, "Grafo"):
  - **Topo** (`PageHeader`): nas ações, `SegmentedControl` **Tudo | Ao redor da selecionada** (`flow.conhecimento.grafo.modo`) e, no modo ao redor, **1 | 2 níveis**. Embaixo, a busca, os chips de tipo **Notas** e **Aprendizado** (`flow.conhecimento.grafo.tipos`), e − + ⌖.
  - **Ao redor da selecionada** sem nenhuma selecionada mostra `"Escolha uma página no grafo."` e volta a Tudo ao selecionar.
  - **Busca**: `destaque` = `filtrarPorTitulo`.
  - **Lateral**: a página sob o mouse (prévia) ou a selecionada, com o tipo, as ligações, o trecho de `previa(id)`, "Liga para · N" e "Citado em · N" clicáveis (selecionam), e "Abrir" (`caminhoDaPagina`).
  - **Vazio** (`EmptyState`): `"Nada no grafo ainda"`, com "Nova nota" e "Novo conteúdo" (criam e abrem a página).
  - **Carregando**: `PageSkeleton`.
- [ ] **Step 1: Write the failing tests** (`describe("Grafo")`, `usePaginas` mocado, `Grafo` real com movimento reduzido). Cada `it` com o nome:
  - `"filtro de tipo tira os pontos"`: desligar Aprendizado tira o curso.
  - `"ao redor da selecionada mostra só a vizinhança"`: selecionar n1 e trocar de modo deixa só n1 e os vizinhos de nível 1; com 2 níveis, os de nível 2.
  - `"a lateral mostra a selecionada e abre"`: "Abrir" leva a `/conhecimento/notas/n1`.
  - `"vazio"`.
- [ ] **Step 2: Run** `npx vitest run src/test/conhecimentoTelas.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** a tela e a lateral.
- [ ] **Step 4: Run** `npx vitest run src/test/conhecimentoTelas.test.tsx` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(conhecimento): tela Grafo`.

---

### Task 10: Tela Notas

**Files:**
- Create: `src/modules/conhecimento/pages/Notas.tsx`
- Modify: `src/test/conhecimentoTelas.test.tsx`

**Interfaces:**
- Consumes: `usePaginas`, `useAssuntos` (Tarefa 4); `montarRede`, `caminhoDaPagina`, `TIPO_LABEL`.
- Produces: `export default function NotasPage()`.
- Comportamento (desenho, "Notas"):
  - **Topo**: nas ações, **Notas | Tudo** (`flow.conhecimento.notas.vista`) e "Nova nota". Embaixo, a busca e os filtros Assunto e Tag (Select).
  - **Lista**: da mudada por último para trás. Cada linha mostra o título, o assunto, as tags, "N ligações" e quando mudou: "há N dias" até 6 dias, senão DD/MM/AAAA. Em **Tudo**, mostra também o tipo.
  - **Busca**: com 2 ou mais letras, espera 250 ms e mostra os resultados de `buscar(q)` com o `trecho` (na vista Notas, só as notas). Com menos de 2 letras, a lista normal.
  - **Nova nota**: `criar({ kind: "nota" })` e navega para a página com `state: { focoNoTitulo: true }`.
  - **Vazio**: `"Nenhuma nota ainda"` com "Nova nota". Busca sem resultado: `"Nada encontrado para «q»."`.
- [ ] **Step 1: Write the failing tests** (`describe("Notas")`). Cada `it` com o nome:
  - `"lista só notas e, em Tudo, os conteúdos com o tipo"`.
  - `"buscar chama buscar e mostra o trecho"` (relógio falso, 250 ms).
  - `"filtro por tag"`.
  - `"Nova nota cria e abre com foco no título"`.
- [ ] **Step 2: Run** `npx vitest run src/test/conhecimentoTelas.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** a tela.
- [ ] **Step 4: Run** `npx vitest run src/test/conhecimentoTelas.test.tsx` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(conhecimento): tela Notas`.

---

### Task 11: Tela Aprendizado e a capa

**Files:**
- Create: `src/modules/conhecimento/pages/Aprendizado.tsx`, `components/Capa.tsx`, `components/CartaoDeConteudo.tsx`, `components/TabelaDeConteudos.tsx`, `components/AssuntosDialog.tsx`, `components/ChipDeStatus.tsx`
- Modify: `src/test/conhecimentoTelas.test.tsx`

**Interfaces:**
- Consumes: `usePaginas`, `useAssuntos` (Tarefa 4); `useArquivos` (Tarefa 6); `KanbanBoard`; `statusLabel`, `TOM_DO_STATUS`, `FONTE_LABEL`, `FONTES`, `montarRede`, `filtrarPorTitulo`.
- Produces:
  - `Capa({ pagina, urlDe, tamanho }: { pagina: Pick<Pagina, "title" | "kind" | "source" | "cover">; urlDe: (src: string | null) => string | undefined; tamanho: "cartao" | "pagina" })`: a imagem cortada no centro ou a capa tipográfica (chamada 12). A tipográfica tem o vidro cinza em degradê `from-white/10 to-white/[0.02]`, o título e o ícone da fonte: curso `GraduationCap`, vídeo `PlayCircle`, artigo `Newspaper`, podcast `Mic`, pesquisa `BarChart3`, outro `Lightbulb`, nota `NotebookPen`.
  - `ChipDeStatus({ kind, status })`: o chip na cor do `TOM_DO_STATUS`.
  - `export default function AprendizadoPage()`.
- Comportamento (desenho, "Aprendizado"; mockup `Aprendizado.dc.html`):
  - **Descrição** do `PageHeader`: `"Cursos, vídeos e pesquisas que você estuda fora da faculdade."`.
  - **Vistas** (`flow.conhecimento.aprendizado.vista`: `assunto` | `quadro` | `todos`). No celular não há Quadro (chamada 25): a vista salva `quadro` mostra `assunto`.
  - **Filtros**: a busca por título e os chips de fonte valem para as três vistas.
  - **Grupos fechados** salvos em `flow.conhecimento.aprendizado.fechados`, como JSON de ids. "Sem assunto" usa o id `sem`.
  - **Quadro**: `KanbanBoard` com as colunas `quero`/`em_andamento`/`concluido` e os tons do status; `onMove` chama `atualizar(id, { status })`.
  - **Todos**: a tabela com Título (link), Assunto, Fonte, Status, Ligações e "Criado em" (DD/MM/AAAA).
  - **"⋯" → Assuntos**: o `AssuntosDialog` renomeia, sobe e desce, e apaga com confirmação. A confirmação diz: `"As N páginas deste assunto ficam sem assunto."`.
  - **"Novo conteúdo"**: `criar({ kind: "conteudo" })` e abre com foco no título.
  - **Vazio**: `"Nenhum conteúdo ainda"` com "Novo conteúdo".
- [ ] **Step 1: Write the failing tests** (`describe("Aprendizado")`). Cada `it` com o nome:
  - `"Por assunto agrupa com a contagem e Sem assunto no fim"`.
  - `"fechar um grupo é lembrado"`.
  - `"chip de fonte filtra as três vistas"`.
  - `"Quadro move o status"`: `onMove` → `atualizar(id, { status: "concluido" })`.
  - `"no celular não há Quadro"`.
  - `"capa tipográfica sem imagem e imagem com capa"`.
  - `"apagar assunto avisa quantas páginas"`.
- [ ] **Step 2: Run** `npx vitest run src/test/conhecimentoTelas.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** a tela e os componentes.
- [ ] **Step 4: Run** `npx vitest run src/test/conhecimentoTelas.test.tsx src/test/noHardcodedColors.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(conhecimento): tela Aprendizado com capas, quadro e assuntos`.

---

### Task 12: A página

**Files:**
- Create: `src/modules/conhecimento/pages/Pagina.tsx`, `components/CamposDaPagina.tsx`, `components/LateralDaPagina.tsx`, `components/ConflitoDialog.tsx`, `components/TituloDaPagina.tsx`
- Modify: `src/test/conhecimentoTelas.test.tsx`

**Interfaces:**
- Consumes: `usePagina` (Tarefa 5); `usePaginas`, `useAssuntos` (Tarefa 4); `useArquivos`, `useCitacoes` (Tarefa 6); `EditorDeTexto`, `ComandosDoEditor` (Tarefa 7); `Grafo` (Tarefa 8, `compacto`); `Capa`, `ChipDeStatus` (Tarefa 11); `titulosDoTexto`, `vizinhanca`, `montarRede`, `ligacoesDe`, `linksSemDestino`, `caminhoDaPagina`, `TELA_DO_TIPO`, `normalizarTitulo`.
- Produces: `export default function PaginaPage()`: a mesma tela para `/conhecimento/notas/:id` e `/conhecimento/aprendizado/:id`.
- Comportamento (desenho, "A página"; mockup `Nota.dc.html`):
  - **Endereço**: se o tipo da página não bate com o endereço, troca para o certo com `replace` (chamada 21). `naoExiste` → `EmptyState` `"Esta página não existe mais"` com o link para a tela do tipo.
  - **Topo**:
    - a capa ("Adicionar capa", "Trocar", "Remover"; colar uma imagem com o botão da capa em foco envia; remover uma `flow-arquivo:` apaga o arquivo);
    - o caminho "<Tela> › Título", que leva à tela;
    - o título editável (`TituloDaPagina`), que grava no Enter ou ao sair, valida com `erroNoTitulo`, mostra o erro de `renomear` embaixo, e entra em foco com `state.focoNoTitulo`;
    - o "⋯" com "Mudar para conteúdo"/"Mudar para nota" e "Excluir";
    - o estado: "Salvando…", "Salvo", "Não salvo" (com "Tentar de novo").
  - **Campos** (`CamposDaPagina`):
    - na nota: Assunto e Tags;
    - no conteúdo: Assunto, Fonte, Status, Link (abre numa aba nova; editar grava com `atualizar`, o que já traz a capa do YouTube) e Tags;
    - "Criado em" (DD/MM/AAAA);
    - o Assunto é um Popover com a busca e `Criar «nome»`.
  - **Editor**: `EditorDeTexto` com `key={versaoDoTexto}`.
    - `onAbrirLink(titulo)` abre a página com esse título normalizado; se não existir, `criar({ kind: "nota", title: titulo })` e abre.
    - `previa(titulo)` acha a página pelo título normalizado e chama `usePaginas().previa(id)`; sem página, `null`.
  - **Lateral** (`LateralDaPagina`):
    - Nesta nota (`titulosDoTexto` do texto atual; clicar chama `comandos.irParaTitulo`);
    - Grafo local (`vizinhanca` de 1 nível, `compacto`; abrir navega);
    - Citado em · N (os trechos);
    - Menções sem link · N com "Ligar";
    - Liga para · N, com `linksSemDestino` apagados.
    - No celular, tudo isso vai embaixo do texto, em seções recolhíveis (chamada 25).
  - **Excluir**: o `AlertDialog` diz `"N páginas citam esta. Os links delas ficam sem destino."` (ou sem a primeira frase, se N = 0); "Excluir" em `bg-destructive-strong`; depois volta para a tela do tipo.
  - **Conflito**: o `ConflitoDialog` com `"Esta página mudou em outro lugar"`, "Ver a versão nova" e "Manter a minha".
- [ ] **Step 1: Write the failing tests** (`describe("Página")`; os hooks mocados; `EditorDeTexto` mocado como um `textarea` que chama `onMudar`). Cada `it` com o nome:
  - `"conteúdo mostra fonte, status e link; nota só assunto e tags"`.
  - `"endereço do tipo errado é trocado"`: a nota aberta em `/conhecimento/aprendizado/n1` vai para `/conhecimento/notas/n1`.
  - `"renomear com erro mostra a mensagem"`.
  - `"link para página que não existe cria a nota e abre"`.
  - `"lateral conta citado em, menções e liga para, e Ligar chama ligar"`.
  - `"excluir avisa quantas citam"`.
  - `"conflito mostra as duas escolhas"`.
  - `"estado de gravação"`: "Salvo" e "Salvando…".
  - `"não existe"`.
- [ ] **Step 2: Run** `npx vitest run src/test/conhecimentoTelas.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** a tela e os componentes.
- [ ] **Step 4: Run** `npx vitest run src/test/conhecimentoTelas.test.tsx src/test/noHardcodedColors.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(conhecimento): a página com capa, campos, editor e citações`.

---

### Task 13: Ligar no app, no mapa e na documentação

**Files:**
- Modify: `src/App.tsx`, `src/components/layout/navigation.ts`, `src/test/navigation.test.ts`, `src/test/estrutura.test.ts`, `CLAUDE.md`, `docs/roteiro.md`

**Interfaces:**
- Consumes: as quatro telas (Tarefas 9 a 12).

- [ ] **Step 1: Write the failing tests.**
  - Em `src/test/navigation.test.ts`, o `MAPA` do Conhecimento passa a:
    - `telas`: `["Grafo", "/conhecimento/grafo"]` primeiro, depois as seis de hoje;
    - `excecoes: { Grafo: "pronto", Notas: "pronto", Aprendizado: "pronto" }`.
  - Em `src/test/estrutura.test.ts`, `it("telas do Conhecimento ficam no módulo")`:
    - existem `src/modules/conhecimento/pages/{Grafo,Notas,Aprendizado,Pagina}.tsx`;
    - o `App.tsx` contém `path="/conhecimento/grafo"`, `path="/conhecimento/notas"`, `path="/conhecimento/notas/:id"`, `path="/conhecimento/aprendizado"` e `path="/conhecimento/aprendizado/:id"`;
    - o `App.tsx` contém `lazy(() => import("@/modules/conhecimento/pages/`.
- [ ] **Step 2: Run** `npx vitest run src/test/navigation.test.ts src/test/estrutura.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **`navigation.ts`**: `pronto("Grafo", "/conhecimento/grafo", Waypoints, ["Rede", "Grafo de notas"])` primeiro no espaço; Notas e Aprendizado `pronto`.
  - **`App.tsx`**: as quatro telas com `React.lazy` e as cinco rotas dentro da rota protegida, com `<Suspense fallback={<PageSkeleton />}>`.
  - **`CLAUDE.md`**:
    - o módulo `src/modules/conhecimento/` na lista das pastas;
    - as tabelas `knowledge_subjects, notes, note_links` na lista;
    - um parágrafo "Conhecimento" na seção das tabelas com:
      - o texto em Markdown e o contrato do desenho;
      - os links por gatilho;
      - `rename_note`, `note_unlinked_mentions` e `search_notes`;
      - o bucket privado `conhecimento` e o prefixo `flow-arquivo:`;
      - os testes de SQL no PGlite (`src/test/pgliteSupabase.ts`).
  - **`docs/roteiro.md`**: a Fase 5 com a entrega 1 feita em <data do merge>.
- [ ] **Step 4: Run** `npm test`, `npx tsc --noEmit -p tsconfig.app.json` e `npm run build` — Expected: tudo passa; o build gera chunks separados para as telas do Conhecimento.
- [ ] **Step 5: Commit** `feat(conhecimento): telas no menu e nas rotas, CLAUDE.md e roteiro`.
