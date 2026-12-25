# Conhecimento — desenho (Fase 5, entrega 1: a base, Notas, Grafo e Aprendizado)

21/12/2026. Decidido com o Lucas na conversa. O que é escolha minha está marcado como **chamada minha**
e listado em "Chamadas minhas"; confira na leitura. Mockup aprovado ("gostei bastante"):
https://claude.ai/artifact/PvDKKg9DJq1XwkUM7vwZDX (Grafo, Aprendizado e a página de um curso).

## Por quê

O Lucas estuda hoje numa página "Estudos" do Notion: uma base "Conteúdos" com capa, título, fonte
(YouTube, livro, curso, pesquisa) e área, vista agrupada por área ou em tabela. Cada conteúdo abre numa
página com os campos no topo e o texto em títulos que abrem e fecham, com tópicos dentro.

Ele quer juntar no Flow **o melhor dos dois mundos**:
- do **Obsidian**, a interligação e o design: tudo liga com tudo, cada página mostra quem a cita, e um
  grafo que "forma meio que uma rede neural";
- do **Notion**, as capas e a forma de anotar.

O roteiro avisa do maior risco: "virar um Notion que nunca termina". Por isso o Conhecimento sai em
entregas, e cada uma se usa no dia seguinte. Esta é a primeira; o modelo de dados já nasce pronto para
as outras.

## Entregas do Conhecimento (a ordem)

1. **A base, Notas, Grafo e Aprendizado** — este documento.
2. Livros e Frases.
3. Diário e FEA USP.
4. Trazer o Estudos do Notion (o Lucas quer trazer, mas por último).

Cada uma das próximas ganha o seu desenho curto quando chegar a vez. A ordem foi proposta por mim e o
Lucas seguiu com ela.

## Metas (entrega 1)

- **Páginas ligadas**: toda coisa do Conhecimento é uma página com um tipo. Nesta entrega existem dois
  tipos: **nota** (nota livre, de conceito) e **conteúdo** (o que se estuda no Aprendizado).
- **Editor no jeito do Notion**: "/" abre o menu de blocos; títulos que abrem e fecham, tópicos, lista de
  tarefas, destaques, citação, imagem; `[[` abre a busca de páginas para ligar.
- **O texto guardado em Markdown**, como no Obsidian.
- **Links e citações**: `[[Título]]` liga a uma página; cada página mostra "Citado em", "Menções sem link"
  (com o botão Ligar) e "Liga para". Renomear uma página atualiza os links que apontam para ela.
- **Grafo** (`/conhecimento/grafo`): a rede de todas as páginas, com cara de Obsidian.
- **Notas** (`/conhecimento/notas`): a lista das notas, com busca.
- **Aprendizado** (`/conhecimento/aprendizado`): cursos, vídeos e pesquisas, com capa, assunto, fonte e
  status; visões Por assunto, Quadro e Todos.
- **Capas**: imagem enviada ou colada; a miniatura do YouTube entra sozinha; sem imagem, uma capa feita
  com o título.
- **Busca em português**, sem ligar para acento.

## Não-metas (entrega 1)

- Livros, Frases, Diário e FEA USP (entregas 2 e 3) e a importação do Notion (entrega 4).
- Ligar páginas a Tarefas e Projetos (segunda etapa, decidida pelo Lucas).
- Ferramentas no MCP (entregável MCP). Esta entrega só deixa o texto num formato que o Claude lê e
  escreve.
- Notas no Ctrl+K do app (o Ctrl+K hoje só abre telas).
- Embutir uma página na outra (`![[ ]]`), link para um título ou bloco de outra página (`[[Nota#Seção]]`
  é aceito no texto, mas abre a página no topo), tags escritas no meio do texto (`#tag`).
- Modelos de página editáveis pelo Lucas, tabelas no texto, comentários, histórico de versões, edição
  sem internet, duas pessoas editando ao mesmo tempo, Canvas, publicar uma página.
- Limpar do armazenamento as imagens que saíram do texto.

## Antimetas (falhou, mesmo que "funcione")

- **Perder texto**: digitar e não salvar, fechar o app e perder o último parágrafo, ou outro aparelho
  sobrescrever sem avisar.
- **O texto mudar sozinho**: abrir uma nota e salvar sem mexer altera o Markdown guardado.
- **Renomear quebra links**.
- **Grafo de arco-íris** (cor sem significado, contra o design system) ou que trava com centenas de páginas.
- **Capas e imagens públicas**: um endereço permanente que qualquer pessoa abre.
- Conhecimento com outra cara: as telas são irmãs de Tarefas e do mockup.

## Abordagens (como escrever e como guardar o texto)

1. **Editor no estilo Notion, texto guardado em Markdown** (TipTap) — **escolhida pelo Lucas**. Escreve-se
   como no Notion; guarda-se como no Obsidian. O Claude (MCP) lê e escreve sem tradução, e a exportação
   do Notion (Markdown) entra quase direto. Custo: cada bloco especial precisa de uma regra de ida e volta
   para o Markdown, coberta por testes.
2. **Editor "Notion pronto"** (BlockNote), texto num formato próprio dele — mais rápido de montar, mas o
   MCP e a importação teriam que traduzir, a conversão para Markdown perde coisas e trocar de editor fica
   difícil. Descartada.
3. **Markdown puro, como o Obsidian** (CodeMirror) — o mais fiel ao Obsidian, mas perde o jeito de anotar
   do Notion, que é metade do pedido. Descartada.

## Decisões do Lucas

- Do Obsidian, **a interligação e o design**; do Notion, **as capas e a forma de anotar**.
- **Tudo do Conhecimento liga com tudo** (conteúdos, livros, aulas, notas soltas, dias do diário, frases),
  com "citado em". Tarefas e Projetos ficam para uma segunda etapa.
- Design **muito semelhante ao do Obsidian**, um grafo que forma uma rede neural. Aprovou o mockup.
- **Livros ficam só em Livros.** O Aprendizado é de cursos, vídeos e pesquisas; um livro continua na rede
  (qualquer página pode citar um livro).
- **Assuntos são uma lista própria do Conhecimento**, separada das áreas das Tarefas.
- **Editor no estilo Notion com o texto em Markdown** (abordagem 1).
- **Trazer o Estudos do Notion**, mas por último.

## Chamadas minhas

1. **Grafo é uma tela própria, a primeira do espaço Conhecimento.** Está no mockup que ele aprovou.
2. **Tipo pela forma e pelo tom de cinza, nunca por cor**, no grafo e nas listas. Ciano só para link e
   destaque (passar o mouse, selecionada); as cores de status são as do quadro de Tarefas (amarelo, ciano,
   verde).
3. **Uma tabela só para todas as páginas**, com o tipo numa coluna (`notes.kind`). Os tipos das próximas
   entregas entram como tipos novos e campos novos, sem tabela nova de páginas. É o que deixa o grafo, os
   links e a busca valerem para tudo sem trabalho extra.
4. **O título é o endereço do link**, como no Obsidian: `[[A psicologia financeira]]`. Por isso o título é
   **único** entre todas as páginas do Lucas (sem diferença de maiúscula) e não pode ter `[ ] | # ^`. Uma
   nota e um curso com o mesmo nome precisam se diferenciar ("Design Thinking – G4").
5. **Os links são extraídos pelo banco**, num gatilho que lê o Markdown a cada gravação. Assim o app, o
   MCP e a importação mantêm os links certos sem repetir a regra.
6. **Link para página que não existe** é permitido (como no Obsidian): aparece apagado e pontilhado no
   texto, fica fora do grafo, e tocar nele cria uma nota com esse título e a abre. Quando a página passa a
   existir, o link já vale (o link guarda o título, não o id).
7. **Renomear** é uma função do banco que troca o título e reescreve os `[[...]]` das páginas que citam a
   antiga, na mesma transação.
8. **Títulos que abrem e fecham são os próprios títulos do Markdown** (`## Seção`). Tudo até o próximo
   título do mesmo nível ou maior se recolhe. É o "toggle heading" do Notion sem sujar o texto: o aberto
   ou fechado fica salvo no aparelho, por página, e na primeira vez tudo aparece aberto.
9. **Destaques no formato do Obsidian**: `> [!resumo]`, `> [!ideia]`, `> [!nota]`, `> [!atencao]`. O de
   atenção é amarelo; os outros são cinza com um ícone. Tipo desconhecido aparece como nota.
10. **Imagens no texto e capas num armazenamento privado do Supabase** (bucket `conhecimento`, cada
    usuário na sua pasta). Elas aparecem por um link assinado de curta duração. No Markdown e na capa, um
    arquivo do bucket é escrito `flow-arquivo:<caminho no bucket>`; um endereço `https://` é usado como
    está.
11. **Imagem reduzida no aparelho antes de subir** (lado maior até 1600 px), só imagens. Os 5 MB valem depois
    da redução (uma foto copiada chega em PNG, bem maior); antes dela, até 30 MB.
12. **Miniatura do YouTube automática**: ao gravar o link de um conteúdo, se for do YouTube e a página não
    tiver capa, a capa vira a miniatura do vídeo. Sem capa e sem vídeo, o cartão mostra uma **capa
    tipográfica** (o título e o ícone da fonte sobre o vidro), como no mockup.
13. **Status com valores genéricos** (`quero`, `em_andamento`, `concluido`) e nomes por tipo: no conteúdo,
    "Quero estudar, Estudando, Concluído"; no livro (entrega 2), "Quero ler, Lendo, Lido".
14. **Fontes do conteúdo**: curso, vídeo, artigo, podcast, pesquisa e outro.
15. **Tags só no campo Tags** do topo da página, com `/` para aninhar (`financas/valuation`).
16. **Modelo de página novo por tipo**, fixo no código. O conteúdo nasce com um destaque Resumo e os títulos
    "O que ficou" e "Anotações" (o "o que ficou de cada um" do roteiro); a nota nasce vazia.
17. **Salva sozinho** cerca de 1 segundo depois de parar de digitar, ao sair da página e ao esconder o app.
    Mostra "Salvando…" e "Salvo".
18. **Conflito entre aparelhos é avisado, não sobrescrito**. A gravação confere o `updated_at` que a
    página tinha ao abrir. Se mudou em outro lugar (outro aparelho, o Claude), aparece: "Esta página mudou
    em outro lugar" com "Ver a versão nova" e "Manter a minha".
19. **Excluir pede confirmação** dizendo quantas páginas citam esta; os links delas ficam sem destino
    (apagados, chamada 6). A capa sai do armazenamento junto.
20. **Mudar o tipo**: uma nota pode virar conteúdo e vice-versa, pelo menu "⋯" da página.
21. **Endereço de cada página pelo tipo**: `/conhecimento/notas/:id` e `/conhecimento/aprendizado/:id`. O
    caminho no topo mostra "Aprendizado › Título". Um link no texto leva ao endereço do tipo da página.
22. **"Ligações"** de uma página = quantas páginas diferentes ela cita ou a citam.
23. **Grafo com d3-force e desenhado em SVG**, carregando só título, tipo e links (sem o texto). Deve
    ficar fluido com 1.000 páginas; se não ficar, quem constrói pode desenhar em canvas, mantendo o
    teclado e o leitor de tela.
24. **As telas do Conhecimento carregam sob demanda** (`React.lazy`): o editor e o grafo são pesados e quem
    abre Finanças não paga por eles.
25. **Sem Quadro no celular**, como em Tarefas. No celular a lateral da página (Nesta nota, Second Brain,
    Citado em…) vai para baixo do texto, em seções recolhíveis.
26. **Testar o SQL num Postgres de verdade (PGlite) dentro dos testes do repositório**, não só ler a
    migration como texto. É a lição das partes anteriores.
27. **Markdown fora da forma** se normaliza na primeira edição de verdade. O que o editor não conhece fica
    num bloco cru, gravado igual. A quebra de linha simples é quebra de linha. Detalhe em "O texto em
    Markdown".
28. **Rascunho no aparelho**: enquanto uma mudança não foi gravada no banco, o texto da página fica guardado
    no aparelho, junto com o `updated_at` em que se baseou.
    - Ao abrir a página de novo com um rascunho pendente, se o banco não mudou desde aquele `updated_at`, o
      rascunho volta e é gravado.
    - Se o banco mudou, aparece o aviso de conflito da chamada 18.
    - Gravou, o rascunho some.
    - Não é edição sem internet: sem internet a página não abre. O rascunho só cobre o app fechado no meio
      de uma gravação.
29. **Link assinado de 1 hora** para as capas e as imagens, renovado antes de vencer enquanto a tela está
    aberta. O arquivo não tem endereço público permanente. Quem copiar um link assinado vê a imagem até ele
    vencer, o que fica aceito para capas e imagens de estudo.
30. **Renomear com a página aberta em outro aparelho**: se outro aparelho tinha mudanças não gravadas numa
    página que citava o nome antigo e escolher "Manter a minha", o link antigo volta e fica sem destino.
    Esse caso raro fica aceito. O link sem destino aparece pontilhado, e corrigir é escrever o nome novo.

## O banco

Migration nova em `supabase/migrations/` (o Lucas aplica no SQL Editor antes de publicar o app), numa
transação só, no molde da de Hábitos: diagnóstico no cabeçalho, `user_id uuid not null default auth.uid()`
referenciando `auth.users` com `on delete cascade`, RLS com as quatro políticas `user_id = auth.uid()` (`to
authenticated`), `created_at` e `updated_at` com o `set_updated_at_timestamp` que já existe. Nada de
`family_id`. Funções e gatilhos com os direitos de quem chama (sem `security definer`), para a RLS valer.

**`knowledge_subjects`** — os assuntos (Finanças, Gestão…).
- `name text` (1 a 40 caracteres, sem espaço nas pontas), único por usuário sem diferença de maiúscula.
- `position int`.

**`notes`** — as páginas.
- `kind text`: `nota` ou `conteudo` (as próximas entregas acrescentam `livro`, `frase`, `dia`, `aula`…).
- `title text`: 1 a 200 caracteres, sem espaço nas pontas, sem `[ ] | # ^`. Único por usuário em
  `lower(title)`.
- `content text` não nulo, padrão `''`: o Markdown. Até 1.000.000 caracteres.
- `subject_id` → `knowledge_subjects` (`on delete set null`), opcional, em qualquer tipo.
- `tags text[]` não nulo, padrão vazio: cada tag sem espaço, minúscula, até 60 caracteres, `/` para
  aninhar.
- `cover text` opcional: `flow-arquivo:<caminho>` ou `https://…`.
- `source text` opcional: `curso`, `video`, `artigo`, `podcast`, `pesquisa`, `outro`. Só no conteúdo.
- `status text` opcional: `quero`, `em_andamento`, `concluido`. Obrigatório no conteúdo, nulo na nota.
- `url text` opcional: o link do curso ou do vídeo, `https://` ou `http://`, até 2.000 caracteres.
- `completed_at timestamptz` opcional: preenchido por gatilho quando o status vira `concluido`, limpo
  quando sai.
- Busca: uma coluna gerada com o `tsvector` em português do título (peso maior) e do texto, sem acento
  (função `unaccent` imutável), com índice GIN.

**`note_links`** — quem cita quem.
- `from_note_id` → `notes` (`on delete cascade`), `to_title text` (o título citado, em `lower(btrim())`),
  `user_id`.
- Único por (`from_note_id`, `to_title`). Índice em (`user_id`, `to_title`).
- Uma página cita uma página quando `to_title = lower(title)` dela. Sem página com esse título, é um link
  sem destino.

**Gatilho que extrai os links** (depois de inserir e de mudar `content` em `notes`): apaga os links da
página e insere os `[[...]]` do texto novo. O título citado é o que vem antes de `|`, `#` ou `^`, sem
espaço nas pontas. Link para a própria página não conta. Um `[[...]]` dentro de código também conta
(aceito).

**`rename_note(p_note_id uuid, p_title text)`**: troca o título e, nas páginas que citavam o antigo,
reescreve `[[Antigo]]`, `[[Antigo|texto]]` e `[[Antigo#…]]` para o novo, sem diferença de maiúscula no
antigo e preservando o `|texto` e o `#…`. Tudo numa transação; o gatilho refaz os links. Título repetido
devolve erro legível.

**`note_unlinked_mentions(p_note_id uuid)`**: as páginas cujo texto menciona o título desta como palavra
inteira, sem acento e sem diferença de maiúscula, e que não a citam com `[[ ]]`. Devolve id, título, tipo e
um trecho de até 160 caracteres em volta da menção. No máximo 20, as mais recentes primeiro.

**Armazenamento**: bucket `conhecimento`, privado, até 5 MB, só `image/png`, `image/jpeg`, `image/webp` e
`image/gif`. Políticas em `storage.objects` para `authenticated`: ler, gravar, mudar e apagar só onde
`bucket_id = 'conhecimento'` e a primeira pasta do caminho é o `auth.uid()`. Caminho:
`<user_id>/<uuid>.<extensão>`.

**O que o app lê**:
- Listas e grafo: páginas sem o `content` (id, tipo, título, assunto, tags, capa, fonte, status, datas)
  e todos os `note_links`.
- Ao abrir uma página: ela inteira, as que a citam (com o texto, para o trecho em volta do link) e as
  menções sem link.

## As telas

### Menu (`navigation.ts`)

No espaço Conhecimento, **Grafo** entra em primeiro (`/conhecimento/grafo`). Grafo, Notas e Aprendizado
passam a `pronto`; Diário, Livros, FEA USP e Frases continuam em breve. As rotas entram no `App.tsx`,
incluindo `/conhecimento/notas/:id` e `/conhecimento/aprendizado/:id`.

### Grafo (`/conhecimento/grafo`)

Desde 24/12/2026 a tela se chama **Second Brain** (pedido do Lucas). O endereço e os nomes no código continuam
`grafo`, e o Ctrl+K também a acha por "Grafo".

Como no mockup (`Main.dc.html`):

```
Grafo                         [Tudo | Ao redor da selecionada]  [1 | 2 níveis]
[busca]  (Notas) (Aprendizado)                                  [− + ⌖]
┌──────────────────────────────────────────────┐ ┌ prévia ───────────┐
│        ·   ·─────●                            │ │ Discurso          │
│     ●───────●        ·                        │ │ Nota · 6 ligações │
│        ·        ●─────·                       │ │ trecho...         │
│                                               │ │ Liga para · 3     │
└──────────────────────────────────────────────┘ │ Citado em · 3     │
                                                  └───────────────────┘
```

- Cada página é um ponto. O tamanho cresce com as ligações. Os links são linhas finas e retas.
- O tipo aparece pela forma e pelo tom de cinza (chamada 2), com a legenda nos filtros.
- **Passar o mouse** (ou focar pelo teclado) acende em ciano o ponto e os vizinhos, com um brilho leve,
  apaga o resto e mostra a prévia na lateral.
- **Clicar** seleciona: a lateral fixa a página, com "Abrir", "Liga para" e "Citado em".
- **Arrastar** um ponto move só ele, com a física; arrastar o fundo move a vista; a roda e a pinça dão
  zoom. Há os botões − + e centralizar.
- **Os nomes nunca se sobrepõem** (24/12/2026): têm sempre o mesmo tamanho na tela e só aparecem os que cabem,
  embaixo, em cima ou ao lado do ponto. Sem espaço para todos, vêm antes o ponto sob o mouse e a selecionada
  (sempre aparecem), os vizinhos acesos e depois as páginas com mais ligações. Aproximar mostra mais nomes. Eles
  aparecem encurtados e se completam de perto ou com o ponto aceso. Com mais de 40 páginas, os nomes novos
  esperam a rede se arranjar (no máximo 2,5 segundos) para não piscar.
- Os **filtros por tipo** tiram os pontos e reorganizam a rede.
- A **busca** acende as páginas cujo título bate (sem acento).
- **Ao redor da selecionada**: só a página escolhida, no centro, e as ligações dela em 1 ou 2 níveis.
  Clicar em outra recentraliza.
- Pontos sem nenhuma ligação também aparecem.
- Com movimento reduzido, a rede se arranja sem animação.
- Sem página nenhuma: o vazio, com "Nova nota" e "Novo conteúdo".

### Notas (`/conhecimento/notas`)

```
Notas                                   [Notas | Tudo]      [+ Nova nota]
[buscar no título e no texto]   Assunto ▾   Tag ▾
  Discurso                    comunicação          6 ligações   há 2 dias
  Rapport                     comunicação · vendas 3 ligações   12/12/2026
```

- A lista das notas, da editada por último para trás. Cada linha mostra o título, o assunto, as tags, as
  ligações e quando mudou.
- **Notas | Tudo**: "Tudo" lista todas as páginas do Conhecimento, com o tipo indicado.
- A busca procura no título e no texto, em português e sem acento, e mostra o trecho que bateu.
- Filtros por assunto e por tag.
- "Nova nota" cria uma nota "Sem título" (ou "Sem título 2"…) e a abre com o título em foco.
- Sem notas: o vazio, com "Nova nota".

### Aprendizado (`/conhecimento/aprendizado`)

Como no mockup (`Aprendizado.dc.html`):

- Topo:
  - a descrição "Cursos, vídeos e pesquisas que você estuda fora da faculdade";
  - nas ações, **Por assunto | Quadro | Todos** (escolha salva no aparelho) e "Novo conteúdo";
  - embaixo, a busca e os chips de fonte (Todas, Curso, Vídeo, Artigo, Podcast, Pesquisa, Outro).
  - Os filtros valem para as três visões.
- **Por assunto**:
  - galerias agrupadas por assunto, cada grupo com a contagem e "Sem assunto" no fim;
  - cada grupo abre e fecha, e o estado fica salvo no aparelho;
  - cada cartão mostra a capa e, embaixo dela, o título, o status e a fonte em chips, e "N ligações". O título não
    vai por cima da capa (24/12/2026, pedido do Lucas: muitas capas já têm texto).
- **Quadro**: colunas Quero estudar | Estudando | Concluído (amarelo, ciano, verde, com o `KanbanBoard`).
  Arrastar muda o status.
- **Todos**: uma tabela com Título, Assunto, Fonte, Status, Ligações e Criado em.
- O menu "⋯" do topo abre **Assuntos**: renomear, reordenar e apagar. Apagar um assunto deixa as páginas
  dele sem assunto.
- "Novo conteúdo" cria a página com o modelo (chamada 16) e status Quero estudar, e a abre com o título em
  foco.

### A página (nota ou conteúdo)

Como no mockup (`Nota.dc.html`):

```
[capa]
Aprendizado › A Base da Comunicação Efetiva em Negócios – G4          ⋯
A Base da Comunicação Efetiva em Negócios – G4
Assunto  Gestão          Fonte  Curso        Status  Concluído
Link     https://...     Tags   comunicação  Criado em 12/04/2025
┌ Resumo ─────────────────────────────┐   Nesta nota
│ ...                                 │   Second Brain
└─────────────────────────────────────┘   Citado em · 2
▾ O que ficou                              Menções sem link · 1  [Ligar]
  • Discurso é ... [[Rapport]]             Liga para · 5
▸ Anotações
```

- **Capa**: "Adicionar capa" e "Trocar" abrem uma janelinha pronta para o Ctrl+V (24/12/2026): cola a imagem
  copiada ou o link dela, ou escolhe um arquivo. No celular, quem cola é o botão Colar. O link só vale se abrir
  como imagem, e continua de fora (não é copiado para o Flow). "Remover" tira. Altura fixa, imagem cortada no
  centro.
- **Título**: editável no lugar. Renomear usa `rename_note` (chamada 7); um título repetido mostra o erro
  ali.
- **Campos**, editáveis no lugar como no Notion:
  - na nota: Assunto e Tags;
  - no conteúdo: Assunto, Fonte, Status, Link (abre numa aba nova) e Tags;
  - Criado em só leitura.
  - O Assunto cria um assunto novo ao digitar um nome que não existe ("Criar «Marketing»").
- **Editor**:
  - "/" abre o menu de blocos: texto, título 1 a 3, tópicos, lista numerada, lista de tarefas, destaque,
    citação, divisória, imagem e código.
  - Atalhos de Markdown ao digitar (`## `, `- `, `[] `, `> `).
  - Arrastar um bloco pela alça ao lado.
  - Colar ou soltar uma imagem envia para o armazenamento.
  - Os títulos abrem e fecham (chamada 8).
- **Links**:
  - `[[` abre a busca de páginas por título, sem acento, com o tipo de cada uma. A última opção é "Criar
    «texto»". Enter insere `[[Título]]`.
  - No texto, o link é ciano e leva à página; o link sem destino fica apagado e pontilhado (chamada 6).
  - No computador, parar o mouse sobre um link mostra a prévia da página (título, tipo, as primeiras
    linhas e "citada em N").
- **Lateral**:
  - **Nesta nota**: os títulos; clicar rola até o título e o abre.
  - **Second Brain** (o grafo local): a página e os vizinhos de 1 nível; clicar num ponto abre a página.
  - **Citado em · N**: as páginas que citam esta, cada uma com o trecho em volta do link.
  - **Menções sem link · N**: as de `note_unlinked_mentions`. "Ligar" troca a primeira menção solta
    naquela página por `[[Título]]` e grava.
  - **Liga para · N**: as páginas citadas aqui; as sem destino aparecem apagadas.
- **Menu "⋯"**: Mudar para conteúdo / nota (chamada 20) e Excluir (chamada 19).
- Salva sozinho (chamada 17) e avisa conflito (chamada 18).

## O texto em Markdown (o contrato)

O Markdown é o que o MCP e a importação vão ler e escrever. Cada bloco do editor tem uma forma fixa:

| Bloco | Markdown |
|---|---|
| Títulos | `#`, `##`, `###` |
| Tópicos, numerada | `- `, `1. ` (tópicos aninham com 2 espaços, a numerada com 3) |
| Lista de tarefas | `- [ ] ` e `- [x] ` |
| Negrito, itálico, riscado, código, realce | `**`, `*`, `~~`, `` ` ``, `==` |
| Link para página | `[[Título]]`, `[[Título\|texto mostrado]]` |
| Link para fora | `[texto](https://…)` |
| Destaque | `> [!resumo] Título opcional` e as linhas seguintes com `> ` |
| Citação | `> ` |
| Imagem | `![legenda](flow-arquivo:<caminho>)` ou `![legenda](https://…)` |
| Código | bloco com três crases e a linguagem |
| Divisória | `---` |

Dentro de um item de lista, cada bloco fica no recuo do item, colado no de cima, ou depois de uma linha em branco quando,
colados, os dois se misturariam; o primeiro item, sem texto, é só `-`. O texto que a leitura tomaria por numerada leva uma
barra (`1\. Introdução`, `J\. Silva`; na linha do marcador, a letra não precisa), o endereço com espaço vai entre `<` e `>`,
e a definição de link repetida fica num bloco cru.

**Regra de ida e volta**: um Markdown nessa forma, aberto e gravado sem mudança, volta igual (antimeta).

**Markdown fora da forma** (escrito pelo Claude ou importado) — chamada 27:
- Abre sem perder texto.
- Ao abrir e sair sem editar, nada é gravado.
- Na primeira edição de verdade, a página inteira é gravada na forma do contrato. A formatação
  equivalente se normaliza (`*` vira `-`, `__` vira `**`), sem perder conteúdo.
- O que o editor não conhece (tabela, HTML, nota de rodapé…) vira um **bloco de Markdown cru**. Ele aparece
  como texto em fonte mono, editável, e é gravado de volta exatamente como estava: a tabela continua
  tabela.
- **Uma quebra de linha simples dentro de um parágrafo é quebra de linha**, como no Obsidian; no editor, é
  Shift+Enter. Parágrafos são separados por uma linha em branco.

## O código

- Módulo novo `src/modules/conhecimento/`, no molde dos outros, com:
  - `pages/` (Grafo, Notas, Aprendizado, Pagina);
  - `components/` (o editor, o grafo, a capa, os campos, a lateral);
  - `lib/` (as regras puras);
  - `hooks/`.
- Telas com os componentes base: `PageHeader`, `EmptyState`, `SegmentedControl`, `PageSkeleton`,
  `GroupedList`, `KanbanBoard`.
- Dependências novas: TipTap 3 (MIT; `@tiptap/react`, `@tiptap/pm`, `@tiptap/starter-kit`,
  `@tiptap/markdown`, `@tiptap/suggestion`, lista de tarefas, imagem, placeholder, file handler, alça de
  arrastar) e `d3-force`. Para os testes, `@electric-sql/pglite` (dev).
- Regras puras em `lib/`, testadas:
  - extrair links (a mesma regra do gatilho, para a prévia no app);
  - id do vídeo do YouTube e a miniatura;
  - os títulos de "Nesta nota";
  - vizinhança de 1 e 2 níveis;
  - o trecho em volta do link;
  - o próximo "Sem título N";
  - os nomes de status por tipo;
  - o caminho `flow-arquivo:`.
- Atualização otimista com volta atrás nas listas (`useLista`), como em Tarefas.
- `CLAUDE.md`: o módulo, as três tabelas, o bucket, o contrato do Markdown e as funções. No mapa, as três
  telas ficam `pronto`. No roteiro, a entrega 1 da Fase 5 fica feita.
- Testes:
  - a migration lida como texto (no molde das anteriores);
  - o SQL rodado no PGlite (chamada 26): o gatilho dos links, `rename_note`, `note_unlinked_mentions`, o
    único em `lower(title)`, o `completed_at` e a RLS com dois usuários;
  - a ida e volta do Markdown, bloco a bloco e numa página inteira de exemplo;
  - as regras puras;
  - as telas, com os hooks no lugar do banco.

## Como conferir

- Criar o conteúdo "A Base da Comunicação Efetiva em Negócios – G4": curso, assunto Gestão (criado ali),
  status Estudando.
  - Escrever no modelo, com títulos e tópicos.
  - Recolher "Anotações", sair e voltar: continua recolhido.
- Escrever `[[Discurso]]` (ainda não existe): o link fica apagado. Tocar cria a nota Discurso, e ela
  mostra "Citado em · 1".
- Na nota Rapport, escrever "Discurso" sem colchetes: em Discurso aparece "Menções sem link · 1"; Ligar
  transforma em link.
- Renomear Discurso para "Discurso persuasivo": o curso passa a mostrar `[[Discurso persuasivo]]`.
- Colar o link de um vídeo do YouTube num conteúdo novo: a capa vira a miniatura.
- Enviar uma capa: ela aparece. O endereço do arquivo sem assinatura não abre, e o link assinado para de
  abrir depois de 1 hora.
- Digitar um parágrafo e fechar o app logo em seguida, antes do "Salvo": ao abrir a página de novo, o
  parágrafo está lá.
- No Aprendizado:
  - trocar entre Por assunto, Quadro e Todos;
  - arrastar no Quadro de Estudando para Concluído;
  - buscar e filtrar por fonte.
- No Grafo:
  - passar o mouse acende os vizinhos;
  - "Ao redor da selecionada" com 1 e 2 níveis;
  - desligar Aprendizado reorganiza a rede.
- Abrir a mesma página em dois aparelhos, mudar nos dois: o segundo a gravar vê o aviso de conflito.
- Abrir uma página escrita à mão no SQL Editor com Markdown na forma do contrato, gravar sem mudar: o
  `content` fica igual.
- No celular: a lateral embaixo do texto, sem Quadro, o grafo com pinça e arrastar.

## O que já se sabe das próximas entregas

- **Entrega 2 — Livros e Frases**:
  - tipo `livro` (autor, status com os nomes Quero ler, Lendo e Lido, capa);
  - tipo `frase` (o texto da frase e de onde veio, ligada a um livro ou conteúdo);
  - a frase do dia na tela Hoje.
- **Entrega 3 — Diário e FEA USP**:
  - tipo `dia`, uma página por data, aberta pela tela Hoje;
  - matérias e aulas da FEA; os trabalhos ligados a Tarefas na segunda etapa.
- **Entrega 4 — Notion**: a exportação do Estudos (Markdown e CSV) vira conteúdos com assunto, fonte e
  capa (as imagens sobem para o bucket). Os títulos que abrem e fecham do Notion viram títulos.
- **MCP**: buscar, ler, criar e acrescentar texto a uma página, direto sobre o Markdown. Os links se
  mantêm sozinhos pelo gatilho.
- **Ler a Bíblia**: o "Anotar" do hábito já abre o Aprendizado de verdade. Apontar direto para uma página
  fica para depois.

## O que fica com quem constrói

- Ícones, textos exatos, animações e tamanhos (pontos, capa, cartões).
- As forças do grafo, desde que pareça o mockup.
- Os nomes dos componentes e arquivos.
- A ordem fina das colunas da migration.
- O nome exato da função `unaccent` imutável.
- Como a regex do gatilho é escrita, desde que siga a regra acima.
- Onde fica o "Salvo" na página.
- A ordem e os textos do menu "/".
