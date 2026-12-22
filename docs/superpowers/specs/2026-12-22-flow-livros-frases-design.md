# Flow: Livros e Frases (Conhecimento, entrega 2)

**Data:** 22/12/2026 · **Situação:** aprovado pelo Lucas em 22/12/2026

- **Base:** a entrega 1 (`2026-12-21-flow-conhecimento-design.md`), publicada em 21/12/2026. O que não está
  dito aqui segue como lá: editor, links, salvamento, conflito, armazenamento, celular.
- **Mockup:** "Flow · Conhecimento", segunda fileira (Livros, Um livro aberto, Frases):
  https://claude.ai/artifact/PvDKKg9DJq1XwkUM7vwZDX

## O que é e por quê

O Lucas quer guardar os livros (os que quer ler, os que está lendo e os que já leu) com as anotações de cada
um, e um caderno das frases que marcaram. As frases vêm de livros, mas também de outros lugares, e **ele quer
citá-las em outras notas**. Por isso a frase é uma página da rede, como uma nota, e não um item preso ao livro.

**Metas**
- Ver a estante com capas e saber o que leu, quando e que nota deu.
- Guardar uma frase em segundos, durante a leitura.
- Citar uma frase numa nota e ver a frase inteira ali, com a origem.
- Reencontrar as frases: uma por dia, pela busca, pelo livro e pelo Grafo.

**Fora desta entrega**
- A tela Hoje. A frase do dia fica no topo de Frases até ela existir.
- Progresso de leitura (página atual), releituras, metas de leitura, empréstimos, ISBN e editora.
- Importar destaques do Kindle; trazer livros do Notion (entrega 4).
- Mostrar dentro de uma nota o texto inteiro de outra nota. Só a frase aparece inteira.

**Antimetas**
- Cadastrar um livro virar trabalho: digitar o nome tem que bastar na maioria dos casos.
- Uma citação perder o texto ou a ligação quando a frase é renomeada ou corrigida.
- Mudar o Markdown das páginas que já existem.

## Decisões do Lucas

- Frase vem de livros e de outros lugares, e **pode ser citada em qualquer nota**.
- O livro tem **autor, capa, páginas, nota e quando leu**, "bem parecido com aprendizados".
- Viu o mockup e não pediu mudança.
- Deixou o "como construir" comigo.
- Campo de **autor também em notas e conteúdos**, opcional (22/12/2026): "acho que seria válido a gente ter um
  campo de autor, pra ter noção de quem é a ideia. Caso tenha, né, algum criador da ideia em específico."

## Abordagens

1. **Livro e frase como tipos novos de página, na tabela `notes`** — *escolhida por mim, como ele deixou*. É a
   chamada 3 da entrega 1. Editor, `[[links]]`, Grafo, busca, "Citado em" e assuntos passam a valer para os
   dois sem código novo de base. Custo: a tabela ganha colunas que só valem para um tipo, seguradas por uma
   regra do banco.
2. **Tabelas próprias para livros e frases.** Cada tabela fica mais enxuta, mas links, Grafo, busca, título
   único e renomear teriam que juntar três tabelas. Descartada.
3. **Frase como trecho marcado dentro do texto do livro** (o `^bloco` do Obsidian). Não precisa de página, mas
   a frase solta ou de vídeo não teria onde morar, e não haveria autor, página nem lista de frases sem ler
   todos os textos. Descartada.

**A base de livros.** Testei em 22/12/2026, sem conta e sem chave:

| Base | Resultado |
|---|---|
| **Open Library** — *escolhida* | Achou os 24 títulos testados, muitos brasileiros; em 20 deles a edição em português com capa era o primeiro resultado. O navegador pode consultar e copiar a capa. |
| Google Books | Recusou todas as consultas sem chave (cota pública estourada). Exigiria uma chave do Lucas. |
| Apple Books | Boa em títulos brasileiros, mas não traz o número de páginas. Fica como opção se a Open Library decepcionar. |

## Chamadas minhas

**Frases**
1. **A frase tem um campo próprio para o texto dela** (`quote`), em texto puro. O texto da página (`content`)
   fica para o que ele escrever sobre a frase.
2. **O nome da frase é feito com as primeiras palavras**: até 60 caracteres, cortado no fim de uma palavra, sem
   `[ ] | # ^`, sem aspas nas pontas e sem pontuação no fim. Nome já usado ganha " (2)", " (3)"… Corrigir a
   frase depois **não** muda o nome; ele se muda no campo Nome.
3. **Citar é `![[Nome da frase]]` sozinho numa linha**, a escrita do Obsidian. Detalhe em "O Markdown".
4. **Escolher uma frase na busca do `[[` insere a frase inteira.** Para citar só pelo nome, no meio de um
   texto, escreve-se `[[Nome]]` até o fim. A busca do `[[` acha a frase pelo nome e pelo texto dela.
5. **A origem é um livro ou um conteúdo**, opcional, com o lugar (página ou minuto) e "quem disse".
   - Sem "quem disse", vale o autor da origem.
   - A frase nasce com o assunto da origem.
   - A linha da origem fica "Sêneca · Sobre a brevidade da vida, p. 14", "25 mandamentos do dinheiro (vídeo),
     aos 12:40" ou "Epicteto". Sem nada, "Sem origem", apagado.
6. **A origem conta como ligação**: no Grafo e em "N ligações", é como se a frase citasse o livro. Frase que
   também escreve `[[Livro]]` no texto conta uma ligação só.
7. **O "+ Frase" existe também na página do conteúdo**, porque um vídeo também dá frase.
8. **Depois de guardar, o formulário continua aberto e limpo**, para registrar várias em seguida. No mockup ele
   fechava.
9. **Frase do dia sem gravar nada.** As frases criadas antes de hoje, em ordem do id (que é sorteado), uma por
   dia. Dá a mesma frase em todos os aparelhos, não muda durante o dia quando entra uma nova e passa por todas
   antes de repetir (uma frase nova ou apagada pode mudar a volta a partir do dia seguinte). "Outra" mostra a
   seguinte, só naquele momento. Se todas são de hoje, vale a lista toda.

**Livros**
10. **Status com os nomes Quero ler, Lendo e Lido**, nos valores que já existem.
11. **Começou e Terminou são datas, editáveis e apagáveis.** Quando o status muda:
    - para Lendo, Começou vira hoje, se Começou e Terminou estiverem vazios;
    - para Lido, Terminou vira hoje, se estiver vazio ou for antes de Começou;
    - voltar o status **esconde** as datas que não valem, sem apagar: arrastar por engano não perde nem troca
      uma data que já existe. Só o livro Lido sem nenhuma data ganha as de hoje nesse vai e volta, o que fica
      aceito (dá para apagar).
12. **"Entra em" na busca**: Quero ler (padrão), Lendo ou Lido, para cadastrar o que ele já leu. Entrando como
    Lendo, começa hoje. Entrando como **Lido, fica sem datas**, para um livro antigo não contar como lido
    neste ano.
13. **A nota vai de 1 a 5 estrelas, sem meia.** Clicar na estrela marcada tira a nota. Vale em qualquer status.
14. **Livro repetido**: mesmo título e mesmo autor (sem acento e sem maiúscula) mostra "Já está em Lidos" e
    abre o livro. Se o título já é de outra página, o livro novo entra como "Mindset (Carol S. Dweck)".
15. **A capa é copiada para o armazenamento do Flow.** Se a cópia falhar, a capa usa o endereço de fora.
16. **O contador** mostra Lidos no ano atual, Lendo, Quero ler, Páginas lidas no ano e Frases guardadas. "No
    ano" conta livros Lidos com Terminou no ano; livro sem páginas soma zero.
17. **O livro nasce com o texto vazio**, como no mockup, sem o modelo do Aprendizado.
18. **Apagar um livro ou conteúdo não apaga as frases dele.** Antes de apagar, o app grava em "quem disse" das
    frases que não têm o autor da página apagada (livro ou conteúdo; o título, se não houver autor). O aviso diz quantas frases ficam
    sem a origem.
19. **Livro e frase não mudam de tipo.** O "Mudar para" continua só entre nota e conteúdo.
20. **No Grafo**, nota é círculo, conteúdo é quadrado, **livro é retângulo em pé e frase é losango**, em tons
    de cinza. Entram os filtros Livros e Frases.
21. **Apagar uma frase citada** deixa nas notas só o nome dela, pontilhado, como todo link sem destino. O
    aviso diz quantas páginas citam a frase. Clicar no nome não faz nada (no link comum, criaria uma nota).
22. **O texto da frase é gravado como um campo**, não como o texto da página: sem rascunho no aparelho e sem
    aviso de conflito, vale a última gravação. É um texto curto, e o risco fica aceito.
23. **O que sai para fora**: só o que ele digita na busca de livro vai para `openlibrary.org`, direto do
    navegador, sem nada do Flow nem dele.

## O banco

Migration nova (`supabase/migrations/20261222100000_livros_frases.sql`), numa transação, com diagnóstico no
cabeçalho, sem `security definer`. O Lucas aplica no SQL Editor antes de publicar. O app publicado hoje tem que
continuar funcionando depois dela.

**Colunas novas em `notes`**, todas opcionais:

| Coluna | Tipo e regra | Vale para |
|---|---|---|
| `author` | texto, 1 a 200, sem espaço nas pontas | livro (autor), frase (quem disse), nota e conteúdo (de quem é a ideia) |
| `pages` | inteiro, 1 a 20.000 | livro |
| `rating` | inteiro, 1 a 5 | livro |
| `started_on`, `finished_on` | data | livro |
| `quote` | texto, 1 a 2.000, sem espaço nas pontas | frase (obrigatório) |
| `place` | texto, 1 a 40, sem espaço nas pontas | frase |
| `source_note_id` | página de origem; apagada a origem, fica nulo | frase |

**Regras**
- `kind` passa a aceitar `livro` e `frase`.
- `notes_kind_fields` passa a dizer, por tipo:
  - nota: sem status, sem fonte e, das colunas novas, só `author`;
  - conteúdo: com status e, das colunas novas, só `author`;
  - livro: com status, sem fonte, sem `quote`, `place` e `source_note_id`;
  - frase: com `quote`, sem status, sem fonte, sem capa e sem `pages`, `rating` e datas.
- Um gatilho confere a origem ao gravar `source_note_id`: existe, é do mesmo usuário e não é uma frase. O app
  só oferece livros e conteúdos. Um conteúdo que depois vira nota continua valendo como origem.
- Um gatilho põe as datas do livro (chamadas 11 e 12), no dia de São Paulo. Data enviada junto na gravação
  prevalece.
- O banco **não** exige Terminou depois de Começou, porque uma data escondida poderia travar a gravação. Quem
  confere é o app, no livro Lido.
- Índice em `source_note_id`.

**Busca**: `search` passa a incluir a frase e o autor (peso B, com o texto). Como é uma coluna gerada, é
recriada com o índice. `search_notes` monta o trecho com a frase antes do texto.

**Sem mudança**: a extração de links e o `rename_note` já entendem `![[Nome]]`, porque procuram o `[[`. Os
testes seguram isso.

## O Markdown

| Bloco | Markdown |
|---|---|
| Frase citada | `![[Nome da frase]]`, sozinho na linha |

- No editor é um bloco único: a frase entre aspas, com as quebras de linha dela, e a linha da origem embaixo.
  Não se edita ali. Clicar abre a frase. Dá para selecionar, arrastar e apagar como os outros blocos.
- O texto mostrado vem da lista de páginas já carregada. Por isso corrigir a frase muda em todas as notas, sem
  reescrever nenhuma.
- **O nome não é de uma frase**: se é outra página, o bloco mostra o título dela como link; se não existe,
  mostra o nome pontilhado, como o link sem destino. O Markdown não muda.
- **Digitar `![[Nome]]` inteiro** numa linha vazia também cria o bloco.
- **`![[Nome]]` no meio de um texto** é um `!` seguido do link, e volta igual. Hoje o editor regrava como
  `\![[Nome]]`; isso precisa mudar.
- **Em lista**, a frase inteira só vale abaixo do texto do item (`- texto` e, na linha de baixo, recuado,
  `![[Nome]]`). `- ![[Nome]]` fica como `!` e link, e volta igual. As listas não mudam de estrutura, para não
  arriscar as notas de hoje.
- **Colado numa linha de texto** (sem linha em branco entre os dois), também vira bloco, e na primeira edição
  ganha a linha em branco da forma do contrato.
- `#âncora` e `|texto` depois do nome voltam iguais.
- Onde o bloco não cabe (dentro de um título ou num item de lista vazio), escolher a frase insere o link
  simples.
- Prévias e trechos não mostram o `!`: a citação sai do trecho de "Citada em" e, na prévia da página, aparece
  só o nome.
- A regra de ida e volta da entrega 1 vale: aberto e gravado sem mudança, volta igual.

## As telas

No menu, Livros e Frases passam a `pronto`. Rotas: `/conhecimento/livros(/:id)` e `/conhecimento/frases(/:id)`.
A tela da página é a mesma da entrega 1, com o que muda por tipo. No celular não há Quadro, e as laterais vão
para baixo.

### Livros

Como no mockup. **Estante | Quadro | Tabela** (escolha salva no aparelho), "Novo livro" e, no "⋯", Assuntos.

- **Contador** (chamada 16), depois a busca por título ou autor e os chips de assunto (só os que têm livro). Os
  filtros valem para as três vistas e não mexem no contador.
- **Estante**: Lendo, Quero ler e Lidos, que abrem e fecham (salvo no aparelho). Cada livro mostra a capa em
  pé, o título, o autor e uma linha: "Desde 02/12/2026", "576 páginas" ou as estrelas com a data. Ordem: Lendo
  e Lidos pela data mais recente (sem data no fim); Quero ler pelo adicionado por último.
- **Quadro**: Quero ler | Lendo | Lido. Arrastar muda o status, e a data nova aparece sem recarregar a tela.
- **Tabela**: Livro, Autor, Páginas, Status, Nota, Terminou e Frases.
- Sem capa: a capa tipográfica, com título e autor.
- Sem livros: o vazio, com "Novo livro".

### Novo livro

- Digitar 3 letras ou mais busca, cerca de 400 ms depois de parar. Só vale a resposta da última busca.
- Até 6 resultados, com capa, título, autor, ano e páginas, e "Escolher" ou "Já está em …" (chamada 14).
- "Entra em" (chamada 12) fica acima dos resultados.
- "Escolher" fecha a janela, põe o livro na estante e avisa, com "Abrir". Um clique duplo não cria dois.
- "Preencher à mão" cria o livro com o que foi digitado como título, ou "Sem título", e abre a página.
- Sem resposta em 10 segundos, erro ou sem internet: "A busca de livros não respondeu", com "Tentar de novo" e
  "Preencher à mão". Nada encontrado: diz isso, com "Preencher à mão".

**A consulta** (pontos que o teste mostrou):
- `https://openlibrary.org/search.json` com `q`, `limit`, `lang=pt` e, em `fields`, **`key` junto com
  `editions` e os `editions.*`**. Sem o `key`, vem o título em inglês e nenhuma edição.
- Título e capa vêm da edição; sem ela, da obra. As páginas vêm da edição escolhida
  (`/books/<id>.json`, `number_of_pages`) e, sem elas, da mediana da obra.
- Capa: `https://covers.openlibrary.org/b/id/<id>-L.jpg?default=false` (404 quando não existe). A cópia passa
  pela mesma redução e pelos mesmos limites das outras imagens.
- O título passa pela regra de títulos (sem `[ ] | # ^`, até 200).

### A página do livro

Capa em pé à esquerda, com Trocar e Remover (no celular, em cima). Ao lado: título, autor e os campos Status,
Sua nota, Páginas, Começou, Terminou, Assunto, Tags e Criado em. Começou aparece em Lendo e Lido; Terminou, só
em Lido. As datas vão até hoje, e Terminou antes de Começou mostra o erro no campo e não grava.

Embaixo, o editor e **Frases deste livro · N** com "+ Frase". A ordem é a da página, com as sem página no fim.
Cada uma mostra a frase, o lugar e em quantas páginas é citada, e abre a frase. Na página do conteúdo, a mesma
seção se chama "Frases deste conteúdo".

### O formulário da frase

O mesmo no livro, no conteúdo e em "Nova frase": a frase, De onde veio (busca entre livros e conteúdos; fixo
quando aberto dentro de um), Página (ou "Minuto ou página" para conteúdo) e Quem disse (opcional). As aspas das
pontas saem, porque a tela já põe. Uma falha ao guardar mantém o que foi digitado.

O lugar é texto livre. Número ou intervalo num livro aparece como "p. 42"; tempo (`12:40`) num conteúdo, como
"aos 12:40"; o resto, como foi escrito.

### Frases

Como no mockup.

- **Frase do dia** (chamada 9), com "Outra" e "Ver ao lado" (no celular, "Abrir").
- Busca no texto, no nome, em quem disse e na origem, sem acento. Filtros Todas | De livros | De conteúdos |
  Soltas.
- Cartões da mais nova para a mais antiga, com a frase, a origem e "citada em N".
- No computador, clicar mostra a frase na lateral: texto, campos, "Abrir página" e **Citada em**, com o trecho
  de cada nota em volta da citação. O mockup repetia a frase em cada nota; aqui ela aparece uma vez só, em
  cima. No celular, clicar abre a página.
- Sem frases: o vazio, com "Nova frase".

### A página da frase

A frase em destaque no topo, editável no lugar: grava 1 segundo depois de parar, ao sair do campo, ao trocar de
página e ao esconder o app. Vazia não grava e volta ao que era. Depois os campos Nome (renomeia, com o erro ali), De onde veio, Página, Quem disse,
Assunto, Tags e Criado em. Embaixo, o editor para o que ele pensa sobre ela. A lateral é a de sempre.

Excluir segue a chamada 21.

### O que muda no que já existe

- **Grafo**: as formas e os filtros da chamada 20, e as ligações de origem.
- **Notas › Tudo**: lista livros e frases com o tipo. A busca acha pelo texto da frase e pelo autor.
- **Página da nota e do conteúdo**: ganha o campo Autor, opcional.
- **Prévia do link**: na frase, o texto dela e a origem; nas outras páginas, também o autor, quando houver.
- **Excluir** livro ou conteúdo: a chamada 18.

## O código

- Tudo em `src/modules/conhecimento/`, no molde da entrega 1, com cor e componentes do design system. Telas
  novas com `React.lazy`. Nenhuma dependência nova.
- Todo lugar que hoje trata o tipo como "conteúdo ou nota" passa a cobrir os quatro (ícone e forma da capa,
  Grafo, legenda, `mudarTipo`, criação, endereço).
- Regras puras em `lib/`, testadas: nome da frase, linha da origem, lugar, frase do dia, contador, ordem da
  estante, leitura da resposta da Open Library, livro repetido e nome do livro.
- Depois de mudar o status, a tela usa as datas que o banco devolveu.
- `CLAUDE.md` (telas, colunas, `![[ ]]`, a busca de fora) e `docs/roteiro.md` (entrega 2 feita; "livros" sai de
  Coleções).
- Testes:
  - a migration no PGlite, aplicada sobre a da entrega 1 com notas e conteúdos já gravados: as regras por tipo,
    a origem de outro usuário recusada, as datas, a busca, `![[ ]]` na extração e no `rename_note`, e apagar a
    origem;
  - apagar todas as páginas de um usuário de uma vez, com livros e frases ligados, funciona;
  - a ida e volta do Markdown com a frase citada: sozinha, depois de texto, no meio de um texto, em destaque,
    abaixo do texto de um item, sozinha num item (tópico, numerada e tarefa) e com nome que não existe;
  - as datas do livro em todos os vai e volta de status, com e sem datas já preenchidas;
  - as telas, com a Open Library simulada (resposta boa, vazia, lenta, erro e fora de ordem).

## Como conferir

- "Novo livro", digitar "hábitos atômicos", escolher: entra em Quero ler com capa, autor e páginas. Buscar de
  novo mostra "Já está em Quero ler".
- Arrastar para Lendo e depois para Lido: as datas de hoje aparecem e o contador sobe. Voltar para Lendo e de
  novo para Lido: a data continua. O mesmo num livro que só tem Terminou.
- Adicionar um livro já como Lido: entra sem data e não conta no ano. Pôr Terminou em 2026: passa a contar.
- Num livro, guardar três frases seguidas, uma sem página.
- Numa nota, digitar `[[` e uma palavra do meio da frase: ela aparece; escolher mostra a frase inteira.
- Corrigir a frase: a nota mostra a correção. Renomear: a citação continua.
- Guardar uma frase solta, só com quem disse.
- Apagar um livro com frases: elas continuam, com o autor, sem a origem.
- No Grafo, os losangos em volta do livro; desligar Frases reorganiza a rede.
- Abrir Frases no celular e no computador no mesmo dia: a mesma frase do dia.
- Sem internet, "Novo livro" avisa e deixa preencher à mão.
- Uma nota da entrega 1 abre igual e não é regravada.

## O que fica com quem constrói

- Nomes de componentes, arquivos, funções do banco e gatilhos.
- Tamanhos, animações, ícones e textos exatos que não estão aqui.
- Se o cartão, o quadro e a tabela do Aprendizado são generalizados ou ganham irmãos para livros.
- Como o bloco da frase citada é lido no Markdown, desde que siga as regras acima.
- As distâncias dos novos pontos no Grafo.
