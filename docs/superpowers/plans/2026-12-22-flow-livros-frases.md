# Livros e Frases (Conhecimento, entrega 2) — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Livro e frase como tipos novos de página do Conhecimento, com as telas Livros e Frases, a busca de livros na Open Library e a frase citada inteira dentro de qualquer nota (`![[Nome]]`).

**Architecture:** Uma migration acrescenta colunas opcionais em `notes` e dois gatilhos (origem da frase, datas do livro). No app, as regras puras ficam em `lib/`, os hooks `usePaginas` e `usePagina` ganham os campos novos, o editor ganha um bloco `fraseCitada` que lê a frase da lista de páginas já carregada, e a tela da página passa a ter um cabeçalho por tipo.

**Tech Stack:** React 18 + TypeScript + Vite, Tailwind 4, Radix/shadcn, Supabase, TipTap 3 (`@tiptap/markdown` 3.35, `marked` 17), `d3-force`, Vitest + Testing Library (jsdom), PGlite. Nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-22-flow-livros-frases-design.md` (leia antes de cada tarefa; o plano decide nomes e assinaturas, o desenho decide o comportamento; "chamada N" é a numeração dele). A entrega 1 vale no que ele não diz: `docs/superpowers/specs/2026-12-21-flow-conhecimento-design.md`. Mockup: https://claude.ai/artifact/PvDKKg9DJq1XwkUM7vwZDX, segunda fileira.

## Global Constraints

- Textos da tela em pt-BR com acento. Datas na tela em DD/MM/AAAA; nunca `new Date("YYYY-MM-DD")` (use `parseISO`). "Hoje" é o dia de São Paulo.
- Tudo em `src/modules/conhecimento/`, sem importar outro módulo (`src/test/estrutura.test.ts`). Nada de `family_id`. Inserts não mandam `user_id`; antes de gravar, `requireUser(user?.id)`.
- O texto de uma página só é guardado em Markdown (`notes.content`). **Abrir e sair sem editar não grava nada.** As notas de hoje abrem iguais: todos os testes de `src/test/conhecimentoMarkdown.test.ts` continuam passando sem mudar o esperado.
- Listas, Grafo e busca nunca leem `content`.
- Cores pelas regras do CLAUDE.md: status `quero` = `warning`, `em_andamento` = `data`, `concluido` = `success`; link = `data`; estrelas, tipo e o resto em branco e cinza; foco `ring-ring`; excluir `bg-destructive-strong`. Nenhuma cor escrita à mão.
- Componentes base: `PageHeader` (sem `h1`), `EmptyState`, `SegmentedControl`, `PageSkeleton`, `KanbanBoard`. Preferências com `usePreferencia`, chaves `flow.conhecimento.<tela>.<coisa>`.
- Erro ao gravar: `toast.error("Não deu para salvar. Tente de novo.")` e o valor volta ao anterior.
- Só o que a pessoa digita na busca de livro vai para `openlibrary.org` (chamada 23). Nenhum teste usa a rede: `fetch` é simulado.
- Cada tarefa termina com `npm test` passando, `npx tsc --noEmit -p tsconfig.app.json` sem erro, `npx eslint` limpo nos arquivos tocados e um commit em pt-BR no molde `feat(conhecimento): …`, terminando com `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- Não aplicar a migration, não publicar e não fazer merge.

## Decisões deste plano (o desenho deixou em aberto)

- **Escolher um livro termina o trabalho antes de fechar**: o botão mostra "Adicionando…" enquanto pega as páginas da edição e copia a capa (até 8 s), e o livro nasce completo numa gravação só. Passou do tempo: usa a mediana e o endereço de fora.
- **Depois de guardar uma frase**, o formulário limpa a frase e a página e mantém a origem e "quem disse".
- **O filtro do Grafo passa a guardar os tipos escondidos**, numa chave nova, para Livros e Frases já aparecerem.
- **A lateral de Frases é só leitura**; editar é na página da frase.
- **Uma frase apagada não aparece em "Liga para"** das notas que a citavam (lá, tocar criaria uma nota).
- **`author` vale para os quatro tipos** (pedido do Lucas em 22/12/2026): em nota e conteúdo é opcional e diz de quem é a ideia.

## Review Focus

1. **Trocar de página logo depois de digitar na frase** (antes de 1 segundo): a mudança é gravada na frase em que foi digitada, nunca na página que abriu. Teste no `usePagina` (Tarefa 4).
2. **Guardar ou ler à noite**: às 22h30 de São Paulo já é o dia seguinte em UTC; a frase do dia, o "hoje" das datas e o "no ano" usam o dia de São Paulo. Testes em `lib/dia.ts` (Tarefa 2) e no PGlite (Tarefa 1).
3. **Nome da frase que não sobra ou já existe**: frase só com sinais vira "Frase"; nome criado em outro aparelho e ainda fora da lista tenta o próximo número sem perder o que foi digitado. Testes na Tarefa 2 e na Tarefa 4.
4. **Resposta estranha da Open Library** (sem autor, sem edição, sem capa, título com `[ ] #` ou enorme, páginas 0 ou absurdas): o resultado aparece com o que há e o livro grava. Testes na Tarefa 3.
5. **Filtro do Grafo salvo na entrega 1** (`"nota,conteudo"`): Livros e Frases aparecem mesmo assim. Teste na Tarefa 7.

## Arquivos

| Arquivo | O que faz |
|---|---|
| `supabase/migrations/20261222100000_livros_frases.sql` | colunas, regras por tipo, gatilhos, busca |
| `lib/dia.ts`, `lib/frases.ts`, `lib/livros.ts`, `lib/openLibrary.ts` | regras puras e a consulta de fora |
| `hooks/useBuscaDeLivros.ts`, `hooks/useNovoLivro.ts` | a busca enquanto digita; criar o livro com capa e páginas |
| `editor/FraseCitada.ts`, `editor/FraseCitadaNaTela.ts` | o bloco `![[Nome]]`: esquema e Markdown; o desenho na tela |
| `components/FormaDoTipo.tsx` | a forma de cada tipo (círculo, quadrado, retângulo em pé, losango) |
| `components/campos/*.tsx` | as linhas de campo, tiradas de `CamposDaPagina.tsx`, e os campos novos |
| `components/CapaDoLivro.tsx`, `Estrelas.tsx`, `LivroNaEstante.tsx`, `TabelaDeLivros.tsx`, `ContadorDeLivros.tsx`, `NovoLivroDialog.tsx` | Livros |
| `components/CabecalhoDoLivro.tsx`, `CabecalhoDaFrase.tsx`, `FrasesDaOrigem.tsx`, `FormularioDaFrase.tsx`, `NovaFraseDialog.tsx` | a página do livro e a da frase |
| `components/FraseDoDia.tsx`, `CartaoDeFrase.tsx`, `LateralDaFrase.tsx` | Frases |
| `pages/Livros.tsx`, `pages/Frases.tsx` | as telas |

(Sem prefixo, os caminhos são de `src/modules/conhecimento/`.)

---

### Task 1: O banco de Livros e Frases, testado no PGlite

**Files:**
- Create: `supabase/migrations/20261222100000_livros_frases.sql`
- Modify: `src/test/pgliteSupabase.ts`
- Test: `src/test/migrationLivrosFrases.test.ts`, `src/test/livrosFrasesBanco.test.ts`

**Interfaces:**
- Produces: colunas em `public.notes`: `author text`, `pages int`, `rating int`, `started_on date`, `finished_on date`, `quote text`, `place text`, `source_note_id uuid`; `kind` aceita `livro` e `frase`; `search_notes` com a mesma assinatura.
- Produces (teste): `MIGRATIONS = [<conhecimento>, <livros_frases>]` e `bancoComSupabase(migrations: string[] = MIGRATIONS): Promise<PGlite>`.

- [ ] **Step 1: Write the failing tests.**
  - `src/test/migrationLivrosFrases.test.ts`, no molde de `migrationConhecimento.test.ts`: `begin;` e `commit;`, `notify pgrst, 'reload schema';`, `add column` das oito colunas, `on delete set null` em `source_note_id`, sem `security definer`, sem `family_id`, sem `drop table` e sem `delete from`.
  - `src/test/livrosFrasesBanco.test.ts` (`// @vitest-environment node`, molde de `conhecimentoBanco.test.ts`, com helpers próprios). Cada `it`:
    - `"entra por cima da entrega 1 com páginas gravadas"`: banco só com a primeira migration, uma nota e um conteúdo com `[[link]]`; aplica a segunda; as duas continuam iguais (título, texto, status, `updated_at`), `search_notes('…')` acha as duas, e o insert e o update que o app de hoje faz (`kind`, `title`, `content`, `status`; trocar nota por conteúdo com `status: 'quero'` e voltar com `status` e `source` nulos) funcionam.
    - `"regras por tipo"`: recusa (código `23514`) nota com `pages`; conteúdo com `pages`; livro sem status; livro com `quote`, `place`, `source` ou `source_note_id`; frase sem `quote`; frase com `status`, `cover`, `rating` ou `started_on`; `rating` 0 e 6; `pages` 0 e 20001; `quote` vazia, com espaço ou quebra de linha na ponta e com 2.001 caracteres; `place` com 41. Aceita nota e conteúdo com `author`, e um livro e uma frase com tudo preenchido.
    - `"origem"`: livro e conteúdo valem; outra frase, a própria página, id que não existe e página de outro usuário são recusados; conteúdo que vira nota não quebra a frase dele; apagar a origem deixa `source_note_id` nulo e a frase fica.
    - `"apaga tudo de uma vez"`: com livros, frases ligadas e notas citando, `delete from public.notes` de um usuário funciona; `delete from auth.users` também.
    - `"datas do livro"`: a tabela do Step 2, uma linha por caso, com `hoje` = `select (now() at time zone 'America/Sao_Paulo')::date`.
    - `"busca pela frase e pelo autor"`: acha a frase por palavra de `quote` sem acento e o livro pelo autor; o trecho da frase traz o texto dela.
    - `"![[ ]] vira ligação e é renomeado"`: `antes\n\n![[Frase A]]` cria a ligação `frase a`; `rename_note` da frase deixa `![[Frase B]]` no texto da nota.
    - `"RLS"`: o segundo usuário não lê nem muda livro e frase do primeiro.
    - `"texto enorme"`: 300 mil caracteres com `quote` de 2.000 grava.
- [ ] **Step 2: As datas do livro** (chamadas 11 e 12), os casos do teste. "hoje" é o dia de São Paulo; "—" é nulo:

| Como chega | Começou, Terminou antes | Começou, Terminou depois |
|---|---|---|
| inserido como `quero` | —, — | —, — |
| inserido como `em_andamento` | —, — | hoje, — |
| inserido como `em_andamento` com Começou 01/12 | 01/12, — | 01/12, — |
| inserido como `concluido` | —, — | —, — |
| `quero` → `em_andamento` | —, — | hoje, — |
| `quero` → `em_andamento` | —, 05/11 | —, 05/11 |
| `em_andamento` → `concluido` | 01/12, — | 01/12, hoje |
| `em_andamento` → `concluido` | 10/12, 05/12 | 10/12, hoje |
| `em_andamento` → `concluido` | 01/11, 05/11 | 01/11, 05/11 |
| `concluido` → `em_andamento` → `concluido` | 01/11, 05/11 | 01/11, 05/11 |
| `concluido` → `em_andamento` | —, — | hoje, — |
| `concluido` → `quero` | 01/11, 05/11 | 01/11, 05/11 |
| `quero` → `concluido` enviando Terminou 05/11 junto | —, — | —, 05/11 |
| `concluido` → `concluido` (sem mudar) | —, — | —, — |

- [ ] **Step 3: Run** `npx vitest run src/test/migrationLivrosFrases.test.ts src/test/livrosFrasesBanco.test.ts`. Expected: FAIL (arquivo da migration não existe).
- [ ] **Step 4: Write the migration.** Cabeçalho no molde da entrega 1, com "Aplicar ANTES de publicar" e o diagnóstico: `to_regclass('public.notes')` não nulo; `notes_kind_check` e `notes_kind_fields` existem em `pg_constraint`; a coluna `author` ainda não existe em `public.notes`. Numa transação:
  - `add column` das oito, com as regras do desenho; pontas com `= btrim(<coluna>, E' \t\r\n')`; `source_note_id uuid references public.notes (id) on delete set null`; índice parcial `idx_notes_source`;
  - troca `notes_kind_check` e `notes_kind_fields` (as quatro linhas do desenho);
  - função e gatilho `notes_check_source` (`before insert or update of source_note_id`): origem não nula tem que existir com o mesmo `user_id`, não ser a própria nem `frase`; erro `23514` com "A origem tem que ser um livro ou um conteúdo seu.";
  - função e gatilho `notes_set_book_dates` (`before insert or update of status`), só para `kind = 'livro'`: no update, só quando o status mudou; a data que veio diferente de `old` prevalece e não é recalculada;
  - tira e recria `search` com `left(coalesce(quote,'') || ' ' || coalesce(author,'') || ' ' || content, 200000)` em B, e `idx_notes_search`;
  - `create or replace` de `search_notes`: igual, com o trecho tirado de `left(coalesce(n.quote || E'\n', '') || n.content, 200000)`.
- [ ] **Step 5: Run** os dois arquivos e `src/test/conhecimentoBanco.test.ts` (que agora roda com as duas migrations). Expected: PASS.
- [ ] **Step 6: Commit** `feat(conhecimento): banco de livros e frases`.

---

### Task 2: Os quatro tipos e as regras puras

**Files:**
- Create: `lib/dia.ts`, `lib/frases.ts`, `lib/livros.ts`
- Modify: `lib/tipos.ts`, `lib/nomes.ts`, `lib/textos.ts`, `lib/rede.ts`, `lib/links.ts`, `editor/modelos.ts`, `hooks/usePaginas.ts` (só o `NovaPagina`, que sai de lá)
- Test: `src/test/livrosFrasesRegras.test.ts`, `src/test/conhecimentoRegras.test.ts`

**Interfaces:**
- Produces, em `lib/tipos.ts`:
```ts
export type TipoDePagina = "nota" | "conteudo" | "livro" | "frase";
// Pagina ganha: author, quote, place, source_note_id, started_on, finished_on: string | null; pages, rating: number | null
export type PaginaResumo = Pick<Pagina, "id" | "title" | "kind"> &
  Partial<Pick<Pagina, "author" | "quote" | "place" | "source" | "source_note_id">>;
// CamposDaPagina ganha as oito colunas novas
export type Previa = { title: string; kind: TipoDePagina; trecho: string; citadoEm: number; detalhe?: string | null };
export type NovaPagina = { kind: TipoDePagina; title?: string | ((titulos: string[]) => string) } & Partial<CamposDaPagina>;
```
- Produces, em `lib/nomes.ts`: `TIPO_LABEL` com `livro: "Livro"`, `frase: "Frase"`; `statusLabel("livro", …)` = Quero ler, Lendo, Lido; `TELA_DO_TIPO` com Livros `/conhecimento/livros` e Frases `/conhecimento/frases`; `tipoDoEndereco(pathname: string): TipoDePagina` (padrão `nota`); `ESTANTE: { status: Status; label: string }[]` = Lendo, Quero ler, Lidos, nessa ordem.
- Produces:
```ts
// lib/dia.ts
diaDeSaoPaulo(quando?: Date | string): string            // "AAAA-MM-DD"; sem argumento, agora
// lib/frases.ts
limparFrase(t: string): string
nomeDaFrase(quote: string, titulos: string[]): string
lugarDaFrase(place: string, origem: TipoDePagina | null): string
linhaDaOrigem(frase: PaginaResumo, origem: PaginaResumo | null): string | null
lerCitacao(titulo: string, paginas: PaginaResumo[]):
  | { tipo: "frase"; id: string; quote: string; origem: string | null } | { tipo: "pagina"; id: string; title: string } | { tipo: "nada" }
fraseDoDia(frases: Pagina[], hoje: string, passo?: number): Pagina | null
frasesDaOrigem(paginas: Pagina[], origemId: string): Pagina[]
type FiltroDeFrases = "todas" | "livros" | "conteudos" | "soltas"
filtrarFrases(paginas: Pagina[], filtro: FiltroDeFrases, q: string): Pagina[]   // as frases, da mais nova para a mais antiga
type DadosDaFrase = { quote: string; source_note_id: string | null; place: string; author: string }
novaFrase(d: DadosDaFrase, origem: Pagina | null): NovaPagina
// lib/livros.ts
contadorDosLivros(paginas: Pagina[], ano: number): { lidosNoAno: number; lendo: number; queroLer: number; paginasNoAno: number; frases: number }
filtrarLivros(livros: Pagina[], q: string, assunto: string | null): Pagina[]
ordenarEstante(livros: Pagina[], status: Status): Pagina[]
tituloValido(t: string): string
livroRepetido(livros: Pagina[], novo: { title: string; author: string | null }): Pagina | null
nomeDoLivro(title: string, author: string | null, titulos: string[]): string
erroNasDatas(d: { status: Status; started_on: string | null; finished_on: string | null }, hoje: string): { campo: "started_on" | "finished_on"; erro: string } | null
// lib/rede.ts
contarCitacoes(links: Link[]): Map<string, number>        // título normalizado → páginas que o citam
```

- [ ] **Step 1: Write the failing tests** em `livrosFrasesRegras.test.ts`:
  - `diaDeSaoPaulo("2026-12-23T01:30:00Z")` → `"2026-12-22"`; `("2026-12-22T03:00:00Z")` → `"2026-12-22"`.
  - `limparFrase`: `"  “Conhece-te a ti mesmo.”\n"` → `"Conhece-te a ti mesmo."`; `'"Eu" sou "nós"'` fica igual (as aspas não são um par em volta de tudo); `"\r\n"` interno vira `"\n"`.
  - `nomeDaFrase` (exatos):
    - `"Não é que temos pouco tempo, mas que perdemos muito."` → `"Não é que temos pouco tempo, mas que perdemos muito"`;
    - `"Você não sobe ao nível das suas metas. Você cai ao nível dos seus sistemas."` → `"Você não sobe ao nível das suas metas. Você cai ao nível dos"` (60);
    - `"linha um\nlinha dois!"` → `"linha um linha dois"`; `"a"` × 80 → `"a"` × 60; `"[ ]"` → `"Frase"`;
    - com `["conhece-te a ti mesmo", "Conhece-te a ti mesmo (2)"]` usados → `"Conhece-te a ti mesmo (3)"`.
  - `lugarDaFrase`: `("42","livro")` → `"p. 42"`; `("42-45","livro")` → `"p. 42-45"`; `("cap. 3","livro")` → `"cap. 3"`; `("12:40","conteudo")` e `("1:12:40","conteudo")` → `"aos 12:40"`, `"aos 1:12:40"`; `("42","conteudo")` e `("42",null)` → `"42"`.
  - `linhaDaOrigem`: os três exemplos da chamada 5, palavra por palavra; "quem disse" vence o autor do livro; livro sem autor → `"Mindset, p. 10"`; sem nada → `null`.
  - `lerCitacao`: frase achada sem diferença de maiúscula e com espaço nas pontas; nota → `pagina`; nome sem página → `nada`.
  - `fraseDoDia` com ids `a`, `b`, `c` criadas em 01/12 e `hoje` `"2026-12-22"` → `b`; `"2026-12-23"` → `c`; passo 1 em 22/12 → `c`; passo 2 → `a`; uma criada em 22/12 não muda o resultado; só frases de hoje → usa todas; lista vazia → `null`.
  - `frasesDaOrigem`: páginas `"42"`, `"9"`, `"cap. 3"`, `null` → 9, 42, depois as sem número pela criação (`"cap. 3"` conta como sem página); em conteúdo `"12:40"`, `"2:05"` → 2:05, 12:40.
  - `filtrarFrases`: cada filtro (origem que virou nota conta como conteúdo; origem apagada, solta); a busca acha pelo texto, nome, quem disse, título e autor da origem, sem acento.
  - `novaFrase`: `quote` limpa, `place` e `author` vazios viram `null`, `subject_id` da origem, `title` é função.
  - `contadorDosLivros`: só `concluido` com `finished_on` no ano; livro sem páginas soma zero; Lido sem data e data de 2025 ficam fora de 2026; livro que voltou para Lendo com data escondida fica fora.
  - `filtrarLivros` por título e autor sem acento, e por assunto; `ordenarEstante` nas três ordens do desenho, sem data no fim.
  - `livroRepetido`: `"Hábitos atômicos"`/`"James Clear"` acha `"HABITOS ATÔMICOS"`/`"james clear"`; autor diferente não; autor vazio só acha autor vazio.
  - `nomeDoLivro`: livre → o título; tomado → `"Mindset (Carol S. Dweck)"`; esse também → `"Mindset (Carol S. Dweck) (2)"`; sem autor → `"Mindset (2)"`; título de 200 com sufixo não passa de 200. `tituloValido("C# [2ª ed.]\n")` → `"C 2ª ed."`; vazio → `"Sem título"`.
  - `erroNasDatas`: data depois de hoje → "A data não pode ser depois de hoje."; Lido com Terminou antes de Começou → campo `finished_on`, "Terminou não pode ser antes de Começou."; em Lendo a data escondida não acusa.
  - em `conhecimentoRegras.test.ts`: `montarRede` liga a frase à origem; frase que também escreve `[[Livro]]` conta uma aresta; origem fora da lista não liga. `textoSimples("a\n\n![[Frase]]")` → `"a Frase"`. `trechoEmVolta("antes ![[F]] depois", "F")` → `"antes depois"`; com `[[F]]` → `"antes F depois"`; só a citação → `""`. `linksSemDestino("![[Sumiu]]\n\n[[Outra]]", [])` → `["Outra"]`; `"veja ![[Sumiu]] aqui"` → `["Sumiu"]`.
- [ ] **Step 2: Run** `npx vitest run src/test/livrosFrasesRegras.test.ts src/test/conhecimentoRegras.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** O número do dia é `Date.UTC(ano, mês - 1, dia) / 86400000`. `montarRede` cria as arestas de origem com a mesma chave das de link. `MODELO.livro` e `MODELO.frase` são `""`. Onde o compilador apontar um `Record<TipoDePagina, …>` ou um `kind === "nota" ? … : …` que ficou errado para livro ou frase, cubra os quatro com o valor mais simples; as telas são das próximas tarefas.
- [ ] **Step 4: Run** os testes, `npm test` e o `tsc`. Os testes antigos que montam uma `Pagina` ganham os campos novos nulos no construtor (`pagina(...)`), sem mudar o que esperam. Expected: PASS.
- [ ] **Step 5: Commit** `feat(conhecimento): tipos e regras de livros e frases`.

---

### Task 3: A busca de livros na Open Library

**Files:**
- Create: `lib/openLibrary.ts`, `hooks/useBuscaDeLivros.ts`
- Test: `src/test/openLibrary.test.tsx`

**Interfaces:**
- Consumes: `tituloValido` (Tarefa 2).
- Produces:
```ts
type LivroAchado = { chave: string; edicao: string | null; title: string; author: string | null; ano: number | null; paginas: number | null; capa: number | null };
urlDaBusca(q: string): string
lerResultados(json: unknown): LivroAchado[]                                   // até 6
buscarLivros(q: string, sinal: AbortSignal): Promise<LivroAchado[]>           // lança em erro ou resposta ruim
paginasDaEdicao(edicao: string, sinal: AbortSignal): Promise<number | null>   // nunca lança
urlDaCapa(capa: number, tamanho: "M" | "L"): string
baixarCapa(capa: number, sinal: AbortSignal): Promise<File | null>            // nunca lança
useBuscaDeLivros(q: string): { estado: "parado" | "buscando" | "pronto" | "erro"; livros: LivroAchado[]; tentarDeNovo(): void }
```

- [ ] **Step 1: Write the failing tests** (`fetch` trocado por `vi.stubGlobal`; relógio falso no hook):
  - `urlDaBusca("hábitos & cia")`: host `openlibrary.org`, `q` codificado, `lang=pt`, `limit=6`, e `fields` com exatamente `key,title,author_name,number_of_pages_median,cover_i,first_publish_year,editions,editions.key,editions.title,editions.language,editions.cover_i`.
  - `lerResultados` com a resposta real abaixo → `{ chave: "/works/OL17930368W", edicao: "/books/OL40216430M", title: "Hábitos Atômicos", author: "James Clear", ano: 2016, paginas: 323, capa: 15087154 }`:
```json
{"docs":[{"author_name":["James Clear"],"cover_i":12539702,"first_publish_year":2016,"key":"/works/OL17930368W","number_of_pages_median":323,"title":"Atomic Habits","editions":{"docs":[{"key":"/books/OL40216430M","title":"Hábitos Atômicos","cover_i":15087154,"language":["por"]}]}}]}
```
  - sem edição usa a obra; edição sem capa usa a capa da obra; dois autores viram `"A, B"` cortado em 200; sem autor → `null`; páginas `0`, `99999` e texto → `null`; título com `[ ] #` passa por `tituloValido`; item sem `key` ou sem título sai; `{}`, `null` e `{"docs":"x"}` → `[]`.
  - `buscarLivros` lança com status 500 e com corpo que não é JSON. `paginasDaEdicao` lê `number_of_pages` de `https://openlibrary.org/books/OL40216430M.json` e dá `null` com 404 ou erro de rede.
  - `baixarCapa` pede `https://covers.openlibrary.org/b/id/15087154-L.jpg?default=false`; devolve `File` com o tipo da resposta; 404, tipo que não é imagem ou erro → `null`.
  - `useBuscaDeLivros`: 2 letras não busca; com 3 busca 400 ms depois da última tecla, uma vez só; a resposta antiga que chega depois da nova é ignorada (e a consulta antiga é cancelada); 10 s sem resposta → `erro`; `tentarDeNovo` busca na hora; apagar o texto volta a `parado`; sair da tela no meio não dá aviso.
- [ ] **Step 2: Run** `npx vitest run src/test/openLibrary.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.** Tempo limite com `AbortController` e `setTimeout` (não use `AbortSignal.any` nem `timeout`, que faltam em navegadores mais antigos).
- [ ] **Step 4: Run** de novo. Expected: PASS.
- [ ] **Step 5: Commit** `feat(conhecimento): busca de livros na Open Library`.

---

### Task 4: Os hooks com os campos novos

**Files:**
- Modify: `hooks/usePaginas.ts`, `hooks/usePagina.ts`, `hooks/useArquivos.ts`
- Create: `hooks/useNovoLivro.ts`
- Test: `src/test/conhecimentoHooks.test.tsx`, `src/test/conhecimentoPagina.test.tsx`, `src/test/conhecimentoArquivos.test.tsx`, `src/test/novoLivro.test.tsx`

**Interfaces:**
- Consumes: Tarefas 2 e 3.
- Produces:
  - `PAGINA_COLUNAS` com as oito colunas novas; `criar(n: NovaPagina): Promise<Pagina | null>`; `atualizar(id, campos)` igual, mas depois de mudar `status` a lista recebe `started_on`, `finished_on` e `completed_at` do banco.
  - `usePagina(id)` ganha `mudarFrase(texto: string): void` e `sairDaFrase(): void`; `excluir()` guarda o autor nas frases antes de apagar.
  - `enviar(f: File, opcoes?: { avisar?: boolean })` (padrão avisa).
  - `useNovoLivro({ paginas, criar }): { adicionar(l: LivroAchado, status: Status): Promise<Pagina | null>; aMao(titulo: string, status: Status): Promise<Pagina | null>; ocupado: string | null }` (`ocupado` = `chave` do livro sendo adicionado, ou `"a-mao"`).

- [ ] **Step 1: Write the failing tests.**
  - `usePaginas`:
    - `criar({ kind: "livro", title: "X" })` insere `status: "quero"` e `content: ""`; com `status: "concluido"` respeita; frase não manda `status`.
    - `title` como função recebe os títulos da lista; se o insert der `23505`, a lista é relida e a função é chamada de novo com os títulos novos, uma vez só; se falhar outra vez, avisa e devolve `null`. Com `title` texto não tenta de novo.
    - `atualizar(id, { status: "em_andamento" })` em livro põe na lista o `started_on` que o banco devolveu; sem `status` no envio, as datas da lista não mudam.
    - `previa` da frase usa `quote` como trecho e `linhaDaOrigem` como `detalhe`, sem ler `content`; nas outras páginas, `detalhe` é o autor, quando houver.
  - `usePagina`:
    - `mudarFrase` muda `pagina.quote` na tela na hora e grava `{ quote }` 1 s depois da última tecla; `sairDaFrase` grava na hora; o texto vai por `limparFrase`.
    - **trocar de página antes de 1 s grava na página antiga**: `mudarFrase("nova")` em `p1`, muda o `id` para `p2` → um update com `eq:id` = `p1` e nenhum em `p2`. O mesmo ao desmontar, no `pagehide` e ao esconder o app.
    - vazia não grava, e `sairDaFrase` traz a gravada de volta; igual à gravada não grava; erro avisa, mantém o texto na tela e o estado vira `erro`; `salvarAgora` tenta de novo.
    - gravar a frase não mexe no texto pendente nem cria conflito falso com ele.
    - mudar `status` do livro traz as datas do banco; mudar data manda só a data.
    - `mudarTipo` em livro ou frase devolve `false` sem gravar.
    - `excluir` livro com autor: primeiro update em `notes` com `{ author: "Sêneca" }`, filtros `eq:source_note_id` = id e `is:author` = `null`, depois o delete; sem autor manda o título; frase não faz o update; se o update falhar, avisa e não apaga.
  - `useArquivos`: `enviar(f, { avisar: false })` com erro devolve `null` sem toast.
  - `useNovoLivro` (`openLibrary` e `useArquivos` simulados):
    - `adicionar` cria com as páginas da edição, a capa copiada (`flow-arquivo:…`), autor, status e `nomeDoLivro`; sem páginas na edição usa a mediana; cópia que falha usa `urlDaCapa(capa, "L")`; sem capa → `null`; 8 s no total e segue com o que tem.
    - duas chamadas seguidas criam um livro só; `criar` que falha apaga a capa enviada.
    - `aMao("", "quero")` cria "Sem título".
- [ ] **Step 2: Run** os quatro arquivos. Expected: FAIL.
- [ ] **Step 3: Implement.** Em `usePagina`, a frase digitada e o seu timer ficam na `Sessao` (como o texto), e `gravarCampos` recebe a sessão em vez de ler `atual`; `descarregar(s)` também grava a frase pendente. `mostrarEstado` considera a frase pendente ou falhada. `gravarCampos` pede de volta `updated_at, content, completed_at, started_on, finished_on` e aplica as datas, menos as que estão em `pendentes`.
- [ ] **Step 4: Run** `npm test`. Expected: PASS, com os testes da entrega 1 iguais (o de colunas acompanha `PAGINA_COLUNAS`).
- [ ] **Step 5: Commit** `feat(conhecimento): hooks de livros e frases`.

---

### Task 5: `![[Nome]]` no Markdown

**Files:**
- Create: `editor/FraseCitada.ts`
- Modify: `editor/extensoes.ts`, `editor/RegrasDoTexto.ts`
- Test: `src/test/conhecimentoMarkdown.test.ts`, `src/test/conhecimentoEditor.test.tsx` (só o que quebrar pelo nó novo)

**Interfaces:**
- Produces: nó `fraseCitada` (bloco, átomo, atributos `titulo`, `ancora`, `texto`, HTML `<div data-frase-citada>`), exportado como `FraseCitada`; `LINHA_DE_CITACAO: RegExp` (uma linha só com a citação).

- [ ] **Step 1: Write the failing tests.** Em `NA_FORMA` (volta igual), com o tipo do nó conferido à parte:
  - viram bloco: `"![[A]]"`; `"antes\n\n![[A]]\n\ndepois"`; `"![[A#x|y]]"`; `"> ![[A]]"`; `"> [!ideia] T\n> ![[A]]"`; `"- texto\n  ![[A]]"`; `"1. texto\n   ![[A]]\n2. b"`; `"- [ ] texto\n  ![[A]]"`; `"![[Não existe]]"`;
  - ficam texto com link: `"Veja ![[A]] aqui."`; `"![[A]] aqui"`; `"![[A]] ![[B]]"`; `"- ![[A]]"`; `"1. ![[A]]"`; `"- [ ] ![[A]]"`; `"- a\n- ![[A]]\n- b"`; `"# ![[A]]"`; ``"`![[A]]` x"``; `"```\n![[A]]\n```"`; `"Fim![[A|x]]"`.
  - mudam para a forma do contrato: `"colado\n![[A]]\ndepois"` → `"colado\n\n![[A]]\n\ndepois"`; `"![[A]]\n![[B]]"` → `"![[A]]\n\n![[B]]"`; `"1. a\n   ![[A]]\n   b"` lê um parágrafo, a citação e outro parágrafo.
  - `"Ei\\![x](https://a.b)"` continua com a barra (sem ela viraria imagem).
  - `deMarkdown` de texto da entrega 1 com `\![[A]]` no meio lê "!" e link.
- [ ] **Step 2: Run** `npx vitest run src/test/conhecimentoMarkdown.test.ts`. Expected: FAIL nos novos.
- [ ] **Step 3: Implement.** O caminho abaixo foi testado em 22/12/2026 num rascunho descartado, com o leitor de verdade, e deu o esperado nos casos do Step 1. Os testes da entrega 1 **não** rodaram com ele: são a conferência do Step 4. Escreva dentro dos nós que já existem em `extensoes.ts`; estender `ItemDeLista` de novo por cima aplica duas vezes o recuo dele.
  - **Bloco**: `markdownTokenizer` de nível `block`. `tokenize` só aceita no começo de `src`; `start` devolve o índice da próxima **linha inteira** com a citação (é o que corta o parágrafo colado), ou `-1`:
```ts
export const LINHA_DE_CITACAO = /^ {0,3}!\[\[([^[\]|#^\n]+)([#^][^[\]|\n]*)?(?:\|([^[\]\n]*))?\]\][ \t]*(?:\n+|$)/;
const PROXIMA = /(?:^|\n) {0,3}!\[\[[^[\]|#^\n]+(?:[#^][^[\]|\n]*)?(?:\|[^[\]\n]*)?\]\][ \t]*(?=\n|$)/;
```
  - **Primeiro num item de tópico**: o `list_item` chega com a citação no primeiro token; em `ItemDeLista.parseMarkdown`, troque esse token por `{ type: "text", raw, text, tokens: h.tokenizeInline(raw) }` e siga com `this.parent`. A tarefa e a numerada já chegam como texto.
  - **Abaixo do texto numa numerada**: o TipTap junta as linhas do item num parágrafo só. Em `Paragrafo.parseMarkdown`, se uma linha **depois da primeira** casa com `LINHA_DE_CITACAO`, devolva a lista parágrafo, citação, parágrafo (o texto relido com `h.tokenizeInline`).
  - **`\!`**: o TipTap põe a barra quando o que vem depois do `!` começa com `[`. `WikiLink.renderMarkdown` passa a começar com um caractere que não existe em texto (`"\uFDD0"`), e `Documento.renderMarkdown` o tira no fim. Assim o código com `\![[` e o `\![texto](url)` não mudam.
  - `RegrasDoTexto`: `fraseCitada` segue a regra do `wikiLink` (título sem `[ ] | # ^`; vazio, o bloco sai).
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(conhecimento): frase citada no Markdown`.

---

### Task 6: A frase citada no editor

**Files:**
- Create: `editor/FraseCitadaNaTela.ts`
- Modify: `editor/BlocosDoTexto.ts`, `editor/EditorDeTexto.tsx`, `editor/SugestaoDeLinks.tsx`, `editor/PreviaDoLink.tsx`
- Test: `src/test/conhecimentoEditor.test.tsx`

**Interfaces:**
- Consumes: `lerCitacao` (Tarefa 2), nó `fraseCitada` (Tarefa 5), `Previa.detalhe`.
- Produces: `comVistas(extensoes, { urlDe, imagens, citacao: (titulo) => ReturnType<typeof lerCitacao>, abrir: (titulo) => void, citacoes: Set<() => void> })`; `cabeFraseInteira(state: EditorState, de: number): boolean` em `SugestaoDeLinks.tsx`. As props do `EditorDeTexto` não mudam.

- [ ] **Step 1: Write the failing tests** (páginas: a frase "Conhece-te a ti mesmo" com `quote` "Conhece-te a ti mesmo.\nSempre." e autor Sócrates, mais as de hoje):
  - o bloco mostra a frase entre aspas “ ”, com a quebra de linha, e "Sócrates"; sem origem mostra "Sem origem"; clicar chama `onAbrirLink("Conhece-te a ti mesmo")`; nome de nota mostra o título em `text-data` e abre; nome que não existe aparece pontilhado e clicar não chama nada.
  - mudar `quote` em `paginas` (rerender) muda o bloco na tela e **não** chama `onMudar`.
  - `sugerirLinks(paginas, "sempre")` acha a frase pelo texto; ela vem depois das páginas achadas pelo título; o limite de 8 continua; o item da frase mostra o texto dela numa linha e "Frase".
  - escolher a frase no `[[`: numa linha vazia → `"![[Conhece-te a ti mesmo]]"`, com um parágrafo embaixo e o cursor nele; depois de `"Veja "` → parágrafo "Veja", o bloco e um parágrafo com o que vinha depois do cursor; com `"!"` já digitado antes do `[[` numa linha vazia, sem sobrar o `!`; num item de lista com texto → abaixo do texto; em título e em item vazio → `[[…]]`.
  - escolher uma nota continua inserindo o link.
  - digitar `![[Conhece-te a ti mesmo]]` inteiro numa linha vazia cria o bloco, também com nome que não existe; digitar no meio de um texto dá `!` e link; `[[Nome]]` continua dando link.
  - abrir e desmontar com o bloco não chama `onMudar`.
  - a prévia da frase mostra o texto e a linha da origem; a das outras páginas mostra também o autor, quando houver.
- [ ] **Step 2: Run** `npx vitest run src/test/conhecimentoEditor.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.** A vista é DOM puro, no molde de `vistaDaImagem`: cada bloco registra uma função em `citacoes`, e o efeito que repinta os links quando as páginas mudam chama todas. Aparência: `glass-inner`, a frase em itálico e a origem em `text-muted-foreground`. `cabeFraseInteira`: o pai é parágrafo e, dentro de `listItem` ou `taskItem`, não é o primeiro filho vazio. A regra de digitação do bloco vem antes da do link.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(conhecimento): citar a frase inteira no editor`.

---

### Task 7: Grafo e Notas com os quatro tipos

**Files:**
- Create: `components/FormaDoTipo.tsx`
- Modify: `components/grafo/Grafo.tsx`, `components/grafo/simulacao.ts`, `components/LateralDoGrafo.tsx`, `pages/Grafo.tsx`, `pages/Notas.tsx`
- Test: `src/test/conhecimentoGrafo.test.tsx`, `src/test/conhecimentoTelas.test.tsx`

**Interfaces:**
- Produces: `FormaDoTipo({ kind, className? })`, um `span` com `aria-hidden` e `data-forma={kind}`.

- [ ] **Step 1: Write the failing tests:**
  - no Grafo, cada ponto tem `data-forma`: `nota` é `circle`, `conteudo` é `rect` quadrado, `livro` é `rect` mais alto que largo, `frase` é `rect` com `rotate(45)`; o nome acessível diz "Livro" e "Frase".
  - filtros Notas, Aprendizado, Livros, Frases; com `localStorage["flow.conhecimento.grafo.tipos"] = "nota,conteudo"` da entrega 1, livros e frases aparecem; desligar Frases tira os pontos delas e, depois de reabrir, continua desligado.
  - a frase com origem aparece ligada ao livro, e a lateral do livro a lista em "Citado em".
  - Notas › Tudo lista livro e frase com o tipo; a vista Notas não.
- [ ] **Step 2: Run** os dois arquivos. Expected: FAIL.
- [ ] **Step 3: Implement.** Preferência nova `flow.conhecimento.grafo.escondidos` (padrão `""`, tipos separados por vírgula); a antiga deixa de ser lida. Raio base: frase 3, livro 4,5. Distância: ligação com livro segue a de conteúdo; entre frase e origem, menor que a de nota.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(conhecimento): livros e frases no Grafo e em Notas`.

---

### Task 8: A tela Livros e "Novo livro"

**Files:**
- Create: `pages/Livros.tsx`, `components/CapaDoLivro.tsx`, `components/Estrelas.tsx`, `components/ContadorDeLivros.tsx`, `components/LivroNaEstante.tsx`, `components/TabelaDeLivros.tsx`, `components/NovoLivroDialog.tsx`
- Test: `src/test/livrosTela.test.tsx`

**Interfaces:**
- Consumes: `usePaginas`, `useAssuntos`, `useArquivos`, `useBuscaDeLivros`, `useNovoLivro`, `lib/livros.ts`, `ESTANTE`, `contarCitacoes`, `AssuntosDialog`.
- Produces: `CapaDoLivro({ pagina, urlDe, className? })` (2:3; sem imagem, título e autor); `Estrelas({ valor, onMudar? })` (com `onMudar`, cinco botões "1 estrela"… "5 estrelas" com `aria-pressed`; sem, `role="img"` "Nota 4 de 5"); `NovoLivroDialog({ aberto, onFechar, paginas, criar })`.

- [ ] **Step 1: Write the failing tests** (hooks simulados, como em `conhecimentoTelas.test.tsx`; sistema em 22/12/2026):
  - o contador mostra os cinco números da chamada 16 e não muda com busca nem assunto.
  - Estante com Lendo, Quero ler e Lidos nas ordens do desenho; seção fechada é lembrada (`flow.conhecimento.livros.fechados`); linha de cada um: "Desde 02/12/2026", "576 páginas", estrelas com a data; seção sem livro some.
  - busca e assunto valem para Estante, Quadro e Tabela; só aparecem assuntos que têm livro; filtro sem resultado diz "Nenhum livro com esses filtros.".
  - Quadro: soltar em Lendo chama `atualizar(id, { status: "em_andamento" })`; no celular não há Quadro. Tabela: as sete colunas, com a contagem de frases.
  - sem livros: vazio com "Novo livro". "⋯ Assuntos" abre a gestão. A vista fica em `flow.conhecimento.livros.vista`.
  - Novo livro:
    - mostra os resultados com capa, autor, ano e páginas; livro repetido mostra "Já está em Lidos" e clicar abre a página dele;
    - Escolher com "Entra em" Lido chama `adicionar(livro, "concluido")`, mostra "Adicionando…" com os outros botões desligados, fecha e dá `toast.success` com a ação "Abrir"; se falhar, a janela fica aberta;
    - `erro` mostra "A busca de livros não respondeu", "Tentar de novo" e "Preencher à mão"; nada encontrado diz isso e oferece "Preencher à mão"; buscando mostra o aviso com `role="status"`;
    - "Preencher à mão" chama `aMao(texto, status)` e abre a página com `focoNoTitulo`.
- [ ] **Step 2: Run** `npx vitest run src/test/livrosTela.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** no molde de `pages/Aprendizado.tsx`. Números com `tabular-nums` e `toLocaleString("pt-BR")`. A janela usa `ui/dialog`; o foco começa na busca; as capas dos resultados vêm de `urlDaCapa(capa, "M")` com `loading="lazy"`.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(conhecimento): tela Livros`.

---

### Task 9: A página do livro e as frases dele

**Files:**
- Create: `components/campos/Linha.tsx`, `CampoAssunto.tsx`, `CampoLink.tsx`, `CampoTags.tsx`, `CampoTexto.tsx`, `CampoNumero.tsx`, `CampoData.tsx`, `CampoOrigem.tsx`; `components/CabecalhoDoLivro.tsx`, `components/FrasesDaOrigem.tsx`, `components/FormularioDaFrase.tsx`
- Modify: `components/CamposDaPagina.tsx` (fica só a montagem), `pages/Pagina.tsx`
- Test: `src/test/livroPagina.test.tsx`, `src/test/conhecimentoTelas.test.tsx`

**Interfaces:**
- Produces:
```ts
CampoTexto({ rotulo, valor, max, placeholder?, onGravar(v: string | null): Promise<boolean> })   // Enter ou sair grava; Esc desiste
CampoNumero({ rotulo, valor: number | null, min: number, max: number, onGravar(v: number | null): Promise<boolean> })
CampoData({ rotulo, valor: string | null, max: string, validar(v: string): string | null, onGravar(v: string | null): Promise<boolean> })
CampoOrigem({ valor: string | null, paginas: Pagina[], onEscolher(id: string | null): void })    // livros e conteúdos, sem acento
FormularioDaFrase({ origem: Pagina | null, fixa: boolean, paginas: Pagina[], onGuardar(d: DadosDaFrase): Promise<boolean>, onFechar(): void })
FrasesDaOrigem({ origem: Pagina, paginas: Pagina[], citacoes: Map<string, number>, onGuardar(d: DadosDaFrase): Promise<boolean>, onAbrir(p: Pagina): void })
```

- [ ] **Step 1: Write the failing tests:**
  - página do livro: capa em pé com Trocar e Remover (sem capa: a tipográfica e "Adicionar capa"), título, Autor, Status com Quero ler/Lendo/Lido, Sua nota, Páginas, Começou, Terminou, Assunto, Tags, Criado em; sem Fonte, Link e "Mudar para".
  - página da nota e do conteúdo: o campo Autor (`CampoTexto`, até 200), opcional, grava e apaga.
  - Começou só em Lendo e Lido; Terminou só em Lido; estrela marcada clicada manda `rating: null`; Páginas `"0"`, `"20001"` e `"abc"` mostram "As páginas vão de 1 a 20.000." e não gravam; apagar manda `null`; Terminou antes de Começou e data futura mostram a mensagem de `erroNasDatas` e não gravam.
  - "Frases deste livro · 3" na ordem de `frasesDaOrigem`, com "p. 9" e "citada em 2"; clicar abre a frase. No conteúdo: "Frases deste conteúdo". Na nota, a seção só aparece se ela tiver frases (conteúdo que virou nota), sem "+ Frase".
  - "+ Frase" abre o formulário com a origem fixa; guardar chama `criar` com `kind: "frase"`, `source_note_id`, o assunto do livro e o nome como função; depois a frase e a página ficam vazias, "Quem disse" continua, o foco volta para a frase e a lista já mostra a nova; falha mantém tudo; frase vazia não guarda; clique duplo guarda uma.
  - excluir livro com 2 frases: "2 frases ficam sem a origem e guardam o autor."; junto com o aviso de quem cita, quando houver. Sem frases, o aviso de hoje.
  - endereço `/conhecimento/livros/:id` de página que não existe oferece "Ir para Livros".
  - os testes da página da entrega 1 passam sem mudar o esperado.
- [ ] **Step 2: Run** os dois arquivos. Expected: FAIL.
- [ ] **Step 3: Implement.** Primeiro mova os campos para `components/campos/` sem mudar nada e rode os testes; depois os novos. Em `Pagina.tsx`, `todas` passa a ser `Pagina[]`, com a página aberta por cima da lista (campos que a rede e o editor leem); a contagem de "quem cita" enquanto carrega vem de `contarCitacoes`, sem as frases de origem. Datas com `<Input type="date" max={hoje}>`.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** em dois: `refactor(conhecimento): campos da página em arquivos próprios` e `feat(conhecimento): página do livro com frases`.

---

### Task 10: A tela Frases e a página da frase

**Files:**
- Create: `pages/Frases.tsx`, `components/FraseDoDia.tsx`, `components/CartaoDeFrase.tsx`, `components/LateralDaFrase.tsx`, `components/NovaFraseDialog.tsx`, `components/CabecalhoDaFrase.tsx`
- Modify: `pages/Pagina.tsx`
- Test: `src/test/frasesTela.test.tsx`

**Interfaces:**
- Consumes: `lib/frases.ts`, `FormularioDaFrase`, `CampoOrigem`, `CampoTexto`, `useCitacoes`, `mudarFrase` e `sairDaFrase`.

- [ ] **Step 1: Write the failing tests:**
  - Frase do dia igual a `fraseDoDia(frases, diaDeSaoPaulo())`; "Outra" passa para a seguinte e volta à primeira no fim; reabrir a tela mostra a do dia; com uma frase só, sem "Outra"; "Ver ao lado" a escolhe na lateral (no celular, "Abrir" vai para a página).
  - cartões da mais nova para a mais antiga, com a frase inteira, a origem (ou "Sem origem") e "citada em N"; os quatro filtros; busca sem acento; sem resultado, "Nenhuma frase encontrada.".
  - no computador, clicar no cartão mostra a lateral: a frase uma vez, De onde veio (abre a origem), Página, Quem disse, Assunto, "Abrir página" e "Citada em" com os trechos; no celular, vai para a página.
  - "Nova frase" abre a janela com o formulário sem origem; guardar mantém aberta; só com "Quem disse" vale. Sem frases: vazio com "Nova frase".
  - página da frase: o texto grande com `aria-label` "Frase", escrever chama `mudarFrase`, sair chama `sairDaFrase`, limite de 2.000; Nome com o erro embaixo; De onde veio, Página ("Minuto ou página" quando a origem é conteúdo), Quem disse, Assunto, Tags, Criado em; sem capa e sem "Mudar para"; o caminho mostra Frases › nome.
  - excluir frase citada em 2: "2 páginas citam esta frase. Nelas fica só o nome, sem o texto."; não citada: "Nenhuma página cita esta."
- [ ] **Step 2: Run** `npx vitest run src/test/frasesTela.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.** O Nome reaproveita `TituloDaPagina` com uma aparência menor (`tamanho?: "grande" | "campo"`, rótulo "Nome"). Classes da frase em destaque como no mockup, com as aspas desenhadas pela tela, não no texto.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(conhecimento): tela Frases e página da frase`.

---

### Task 11: Menu, rotas, documentos e a conferência final

**Files:**
- Modify: `src/App.tsx`, `src/components/layout/navigation.ts`, `CLAUDE.md`, `docs/roteiro.md`
- Test: `src/test/estrutura.test.ts`, `src/test/navigation.test.ts`

- [ ] **Step 1: Write the failing tests:** `estrutura.test.ts` pede as telas `Livros` e `Frases` e as rotas `/conhecimento/livros`, `/conhecimento/livros/:id`, `/conhecimento/frases`, `/conhecimento/frases/:id`; `navigation.test.ts`: Livros e Frases `pronto`, fora de `emBreveItems()`.
- [ ] **Step 2: Run** os dois. Expected: FAIL.
- [ ] **Step 3: Implement.** Telas novas com `lazy` e `carregando(...)`; `:id` usa `PaginaPage`. No menu, `pronto("Livros", …, BookOpen)` e `pronto("Frases", …, Quote, ["Citações", "Caderno de frases"])`.
- [ ] **Step 4: Documentos.**
  - `CLAUDE.md`: Livros e Frases em "O que é" e em "Pastas"; na seção Conhecimento, as colunas novas e para que tipo valem, os dois gatilhos, `![[Nome]]` e onde ele é lido, a frase do dia sem gravação, a consulta à Open Library (o que sai para fora), o autor guardado antes de excluir e a migration `20261222100000_livros_frases.sql`.
  - `docs/roteiro.md`: data; entrega 2 feita, com a frase do dia no topo de Frases até a tela Hoje existir; "livros" sai de Coleções nas duas passagens.
- [ ] **Step 5: Run** `npm test`, `npm run lint`, `npx tsc --noEmit -p tsconfig.app.json` e `npm run build`. Expected: tudo passa, e o editor continua fora do pacote principal (o tamanho do `index-*.js` não cresce mais que uns poucos kB sobre a `main`).
- [ ] **Step 6: Commit** `feat(conhecimento): Livros e Frases no menu`, e `git push`.
- [ ] **Step 7: Entregar ao Lucas** o SQL da migration para aplicar, o roteiro "Como conferir" do desenho e o que só dá para ver no navegador: arrastar o bloco da frase, a capa copiada da Open Library e a tela no celular.
