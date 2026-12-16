# Flow: o mapa do sistema (Fase 0, parte 3, entrega 1)

16/12/2026. Decidido com o Lucas na conversa; o que é escolha minha está marcado como **chamada minha**.

## Intenção

O Lucas quer ver o sistema inteiro montado antes de construir os módulos: o menu lateral com todos os
espaços que o Flow vai ter, inclusive os que ainda não existem, para bater o olho e saber "vai ter tudo
isso aqui". Depois disso, cada tela é construída uma por uma (desenho, lógica e banco), e cada área vai
ganhando o que surgir no uso. É "o nosso computador para gerir a vida".

## Metas

- O menu mostra o mapa inteiro do Flow, por espaços, cada um com as suas telas.
- O que já existe (Finanças) continua funcionando igual, nos mesmos endereços.
- O que ainda não existe abre uma tela "Em breve" que diz o que vai ter ali e em que fase do roteiro.
- O Ctrl+K leva a qualquer tela pelo nome, além de buscar os dados de finanças como hoje.
- O mapa fica num arquivo só: mudar o nome, a ordem ou o lugar de uma tela é mudar uma linha.

## Não-metas

- Nenhum módulo novo funciona nesta entrega: só o lugar dele no mapa e a tela "Em breve".
- Nada muda no banco.
- Código por módulo, componentes base, Tailwind 4 e limpeza do Lovable são as próximas entregas (abaixo).

## Antimetas (falhou, mesmo que "funcione")

- Um link de notificação ou um atalho de Finanças que parava numa tela e agora para em outra (ou em 404).
- Um menu que vira um paredão de 40 itens e esconde o que já funciona.
- Uma tela "Em breve" que parece quebrada ou vazia em vez de dizer o que vem.

## O mapa

Os espaços, nesta ordem. Espaço com uma tela só vira link direto.

| Espaço | Telas (endereço) | Fase |
|---|---|---|
| Hoje | `/hoje` | 1 |
| Inbox | `/inbox` | 1 |
| Agenda | `/agenda` | 6 |
| Tarefas & Projetos | Tarefas `/tarefas`, Projetos `/tarefas/projetos`, Áreas `/tarefas/areas` | 1 |
| Conhecimento | Notas `/conhecimento/notas`, Diário `/conhecimento/diario`, Livros `/conhecimento/livros`, Aprendizado `/conhecimento/aprendizado`, FEA USP `/conhecimento/faculdade`, Frases `/conhecimento/frases` | 5 |
| Hábitos & Métricas | Hábitos `/habitos`, Métricas `/habitos/metricas` | 3 |
| Esportes | Academia `/esportes/academia`, Jiu-jitsu `/esportes/jiu-jitsu`, Corpo `/esportes/corpo`, Performance `/esportes/performance` | 3 |
| Finanças | Visão geral `/dashboard`, Transações `/transactions`, Cartões `/cards`, Investimentos `/investments`, Watchlist `/investments/watchlist` (em breve, Fase 4), Dívidas & Empréstimos `/debts`, Agenda de pagamentos `/schedule`, Metas & Orçamento `/goals`, Relatórios `/reports`, Ferramentas `/tools`, Importar CSV `/import` | pronto |
| Coleções | Filmes & Séries `/colecoes/filmes-series`, Wishlist `/colecoes/wishlist`, Carros `/colecoes/carros`, Guarda-roupa `/colecoes/guarda-roupa`, Receitas `/colecoes/receitas`, Lazer `/colecoes/lazer` | 7 |
| Vida | Saúde `/vida/saude`, Casa `/vida/casa`, Viagens `/vida/viagens`, Pessoas `/vida/pessoas`, Documentos `/vida/documentos`, Logins `/vida/logins` | 8 |
| Metas | Metas do ano `/metas`, Revisões `/metas/revisoes` | 9 |

Configurações (`/settings`) fica no pé do menu, fora dos espaços.

Decisões do Lucas:
- **Conhecimento** substitui "Notas" e leva o **Livros** (que saiu de Coleções).
- **Esportes** é um espaço próprio, fora de Vida: academia (treino, carga de cada máquina), jiu-jitsu, e o
  corpo (peso e % de gordura do dia) para acompanhar a performance.
- **Vida** tem Saúde.
- **Metas**: metas do ano e pessoais (juntar X mil reais, chegar a X kg, levantar X kg), ligadas às outras áreas.
- **Filmes & Séries** entra em Coleções: guardar o que quer ver, está vendo e já viu.
- **Finanças** fica com o que já é útil hoje.
- **Carros** (pedido de 16/12): os carros que quer comprar, com o preço da tabela FIPE e a ficha técnica,
  para comparar um com o outro.
- **Watchlist** (pedido de 16/12): uma lista para acompanhar.

Chamadas minhas:
- **Aprendizado** em Conhecimento: foi como entendi "jogar por aprendizado" no áudio. Em 16/12 o Lucas
  confirmou e separou: Aprendizado é o que ele estuda fora da faculdade; a faculdade tem a tela própria
  **FEA USP**, logo abaixo (endereço `/conhecimento/faculdade`; o Ctrl+K acha por "faculdade").
- **Esportes na Fase 3**, junto com Hábitos & Métricas: os dois são registro do dia e o roteiro já punha
  academia e jiu-jitsu ali. Peso sai de Vida > Saúde e vai para Esportes > Corpo.
- **Nada sai de Finanças.** Se alguma tela não for mais útil, sai depois, com o Lucas apontando qual.
- **Finanças mantém os endereços em inglês** (`/dashboard`, `/goals`...): as notificações gravadas no
  banco apontam para eles. Os espaços novos usam endereços em português.
- **"Dashboard" vira "Visão geral"** e **"Agenda" de Finanças vira "Agenda de pagamentos"**, para não
  confundir com o espaço Agenda.
- **Casa fica só em Vida** (mercado e manutenção); "itens de casa" sai de Coleções para não ter dois lugares.
- **Carros em Coleções**, ao lado da Wishlist: é uma lista do que quer comprar, com campos próprios. Fase 7.
- **Watchlist é de ativos** (ações, FIIs, cripto que acompanha sem ter), em Finanças ao lado de
  Investimentos, na Fase 4 (ajuste do financeiro): foi como entendi "deixar os ativos também, uma
  watchlist" no áudio. Se for dos carros ou dos filmes, muda de lugar. É a única tela em breve dentro de
  Finanças; o endereço segue o inglês de Finanças.
- **Nome antigo acha a tela:** o Ctrl+K acha a Visão geral por "dashboard".

## Como funciona

**Arquivo do mapa** (`src/components/layout/navigation.ts`): os espaços, com rótulo, ícone e telas. Cada
tela tem rótulo, endereço, ícone, situação (`pronto` ou `em-breve`) e, se em breve, a fase do roteiro e
o que vai ter ali (2 ou 3 linhas). Funções puras: achar a tela de um endereço (exato, ou o pai para
`/cards/:id` e `/debts/:id`) e buscar telas por texto, sem acento e sem maiúscula.

**Menu lateral:**
- Aberto: um espaço por linha. Espaço com várias telas abre e fecha ao clicar e mostra as telas
  recuadas embaixo; abre um espaço de cada vez. O espaço da tela atual já vem aberto, e a tela atual tem
  a pílula branca, como hoje.
- Telas em breve aparecem com o texto apagado (`text-faint`), para separar o que já funciona do que vem.
  Nenhuma cor nova.
- Recolhido: só o ícone de cada espaço, com o nome ao passar o mouse; o clique leva à primeira tela
  pronta do espaço (ou à primeira, se nenhuma estiver pronta). O espaço atual fica destacado.
- No celular, a gaveta usa o menu aberto.

**Título do cabeçalho:** vem do mapa. `/cards/:id` mostra "Cartões" e `/debts/:id` "Dívidas &
Empréstimos" (hoje mostravam "Dashboard").

**Tela "Em breve"** (`src/pages/EmBreve.tsx`): uma só para todas as telas novas. Mostra o espaço, o nome
da tela, uma pílula neutra "Em breve", a lista "O que vai ter aqui" e "Fase N do roteiro". Substitui o
`PagePlaceholder` do Lovable, que ninguém usa.

**Rotas:** as telas prontas continuam escritas no `App.tsx`; as em breve são geradas do mapa, dentro do
`AppLayout` protegido.

**Ctrl+K:** um grupo "Telas" no topo dos resultados, a partir de 1 letra ("acad" acha Academia,
"transacoes" acha Transações), com o espaço ao lado e "em breve" quando for o caso. Mostra até 12 telas,
o bastante para todas as de um espaço ("financas"). A busca nos dados continua a partir de 2 letras,
como hoje.

**Entrada:** o login continua levando a Finanças > Visão geral (`/dashboard`) até a tela Hoje existir.

## Próximas entregas da parte 3 (cada uma com plano próprio)

2. **Fundação do código** (feita: `docs/superpowers/specs/2026-12-16-flow-fundacao-codigo-design.md`):
   pastas por módulo, componentes base (cabeçalho de página, estado vazio, abas), limpeza do que sobrou
   do Lovable, CLAUDE.md. Lista, quadro e painel de detalhes ficaram para a Fase 1.
3. **Tailwind 4.**

Depois, tela por tela, na ordem do roteiro. A etapa 2 de "sair da família" segue separada.

## O que fica com quem constrói

Ícones de cada tela, os textos exatos de "O que vai ter aqui" (curtos, a partir do roteiro e do que o
Lucas disse), o recuo e o tamanho das telas dentro de um espaço.

## Como conferir

- Logado, o menu mostra os 11 espaços na ordem acima e Configurações no pé.
- Finanças abre com as 10 telas de antes, que funcionam como antes, e a Watchlist em breve; um link de notificação para `/goals` abre Metas & Orçamento.
- Esportes > Academia abre "Em breve" com o que vai ter ali e "Fase 3 do roteiro".
- Ctrl+K com "filmes" leva a Filmes & Séries.
- Menu recolhido e celular continuam usáveis.
