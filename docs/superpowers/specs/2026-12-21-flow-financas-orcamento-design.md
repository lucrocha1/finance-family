# Orçamento — desenho

Fase 0 parte 4 (Finanças, tela por tela). Mockup aprovado ("curti, pode seguir pro desenho"): artefato "Flow · Orçamento
reorganizado" (https://claude.ai/artifact/N2AoJ1cb8NkYgNAr11FbcS): a tela no computador, a versão do celular e as janelas
Limite da categoria e Grupo de categorias.

## Por quê

O Orçamento (`/goals`, `pages/Budget.tsx`, 974 linhas) mostra limites por categoria e grupos com teto, mas:

- **"Gasto" mistura o que saiu com o que só foi lançado.** A leitura não olha a situação: uma conta pendente para o dia
  28 já enche a barra no dia 5.
- **Não há noção de ritmo.** 50% usado no dia 10 e no dia 28 aparecem iguais.
- **Despesa sem categoria some** (é somada numa chave "uncategorized" que nunca aparece).
- **Visual antigo:** emoji, bolinhas coloridas, selo "Estourou!", gráfico "Orçado vs Gasto" que repete as barras, cores
  da barra aos 70% e 90% enquanto o aviso do celular chega aos 80%.

## Objetivos

1. Tela como o mockup: resumo do mês (orçado, já gasto, ainda previsto, sobra e quanto dá por dia), mês com setas e
   "Este mês", uma lista só do que precisa de atenção primeiro, "Sem limite" e "Sem categoria".
2. **Separar o já gasto do previsto** e mostrar o **ritmo**: sobra por dia até o fim do mês e a marca de "hoje" na barra.
   O Lucas escolheu este caminho (o 2 dos três abaixo).
3. **Média dos últimos 3 meses** ao definir um limite ou o teto de um grupo, com "Usar a média".
4. Janela de grupo única: nome, teto e categorias juntos.

## Fora do escopo

- Os avisos do celular (`generate-notifications`): seguem contando como hoje (despesas do mês, pagas ou não) e já
  avisam aos 80% e ao estourar, os mesmos pontos das cores novas.
- Orçamento a partir da renda (planejar a entrada e distribuir): foi o jeito 3, não escolhido.
- Relatórios e Visão geral (não leem orçamento).
- Mudar o banco: as tabelas e as gravações ficam como hoje (ver "Banco").

## O que não pode acontecer

- O mesmo gasto contar duas vezes: numa categoria e no grupo dela, ou como gasto e como previsto.
- Um compromisso pago pela Agenda contar como previsto (ele já virou transação paga).
- Mudar o limite de um mês e alterar o dos meses que já passaram.
- Pagamento de fatura, repasse ou pagamento de dívida contar como gasto de categoria.
- A barra dizer "ok" com o mês estourado porque o previsto ficou de fora.

## Jeitos considerados

1. **Só o visual novo.** As mesmas regras de hoje; o "gasto" continua misturando pago e lançado.
2. **Gasto e previsto separados, com o ritmo (escolhido).** Cada linha mostra o que saiu, o que ainda vai sair no mês e
   quanto dá por dia; a média de 3 meses ajuda a definir o limite. Grupos e avisos como hoje.
3. **Orçamento a partir da renda.** Planejar a entrada do mês e distribuir entre categorias. Muda o uso e pede dado novo.

## Como funciona hoje (o que fica)

- **Limite "que continua"** (`lib/budgetSticky.ts`, cópia na função de avisos): o limite de uma categoria vale do
  `(year, month)` em que foi gravado em diante, até um registro mais novo. `amount = 0` marca o fim (sem limite dali em
  diante). Salvar num mês com registro daquele mês atualiza; senão cria um registro novo daquele mês (os meses
  anteriores ficam). Tirar o limite, hoje: apaga se o registro é do mês visto; senão grava o marcador 0. **Muda**
  (achado da revisão): apagar o registro do mês trazia de volta um limite mais antigo; passa a gravar sempre 0 no mês
  visto (atualiza o registro do mês ou cria um).
- **Grupos** (`budget_groups`, `budget_group_limits` com a mesma regra, `budget_group_categories` com uma categoria em
  no máximo um grupo, `unique (user_id, category_id)`): com teto ativo no mês, as categorias do grupo, a partir do mês
  em que entraram (`created_at`), contam só no grupo e o limite próprio delas não aparece. Sem teto ativo, cada uma
  volta ao próprio limite. Mover uma categoria de grupo é um `upsert` que zera o `created_at` (o mês de entrada).
- Categorias do orçamento: as de despesa (`type = 'expense'` ou nulo).
- Fica de fora do gasto: repasse (`repasse_id`) e pagamento de fatura (`isInvoicePayment`).

## Banco

Sem migration (chamada minha). As leituras e gravações usam as mesmas tabelas e colunas de hoje
(`budgets`: `user_id, category_id, amount, month, year`, único em `(user_id, category_id, month, year)`; os três de
grupos como acima). **Só o mês atual e os futuros mudam**: num mês passado a tela é só de leitura (sem lápis, "Novo
limite", "Novo grupo" nem "Definir limite"), porque gravar num mês passado mudaria também os meses seguintes até hoje.
Excluir um grupo continua apagando o grupo inteiro (os tetos e as categorias dele, também nos meses passados, que
voltam a mostrar as categorias pelo limite próprio). Salvar um grupo continua em passos, na ordem nome → teto → categorias; se o teto de um grupo novo
falhar, o grupo recém-criado é apagado (como hoje); se uma categoria falhar, o aviso diz que nem todas foram salvas e a
tela recarrega (cada passo deixa um estado válido, e salvar de novo completa).

## Regras da tela (numa lib pura, `lib/orcamento.ts`)

**Leituras do mês visto M** (início e fim de M, hoje H do aparelho):
- despesas (`transactions`, `type = 'expense'`) de 3 meses antes de M até o fim de M, em páginas (`fetchAllRows`):
  `id, category_id, amount, date, status, card_id, description, is_invoice_payment, repasse_id`;
- `debt_payments.transaction_id` (pagamento de dívida fica fora, como na Visão geral);
- compromissos da Agenda a pagar e não pagos com vencimento em M (`scheduled_payments`: `type = 'payable'`,
  `is_paid` não verdadeiro): `category_id, amount`;
- compromissos a pagar pagos **fora do app** (`is_paid`, `transaction_id` nulo) com `paid_at` na janela das
  despesas: `category_id, amount, paid_amount, paid_at` (o dia é o de São Paulo, como na Agenda);
- categorias, `budgets` e as três tabelas de grupos (todas as linhas: a regra do limite precisa do histórico).

**Cada despesa de M** (fora repasse, fatura e pagamento de dívida):
- **já gasto**: `status = 'paid'` **ou** compra no cartão (`card_id`) com data até hoje;
- **previsto**: o resto: pendente sem cartão (atrasada ou futura dentro de M) e compra no cartão com data depois de
  hoje (a parcela do dia 28 é previsto até o dia 28; num mês futuro, todas);
- **compromisso não pago de M**: previsto, na categoria dele. Pago pela conta, ele já é uma transação (entra acima);
- **compromisso pago fora do app**: já gasto, no dia do pagamento, valor `paid_amount` (sem ele, `amount`), na categoria
  dele.
- Sem categoria: vai para "Sem categoria".

**Itens com limite:** grupos com teto ativo em M e categorias com limite ativo em M que não estão num grupo com teto
(a regra de hoje, com o mês de entrada). Cada item: `limite`, `gasto`, `previsto`, `total = gasto + previsto`,
`sobra = limite − total`, `pct = total / limite`, situação `estourou` (total > limite), `atencao` (pct ≥ 80%) ou `ok`.
Grupo: soma das categorias que entraram até M. Ordem: maior `pct` primeiro; empate pelo nome.

**Por dia:** só com sobra > 0. Mês atual: sobra ÷ dias que faltam contando hoje (dia 21 de 31 → 11). Mês futuro: ÷ dias
do mês. Mês passado: não há (aparece "sobrou R$ x" ou "estourou R$ x").

**Barra:** parte cheia = gasto ÷ limite; parte riscada = previsto (até completar o limite); estourou = barra inteira
vermelha. Marca de hoje só no mês atual, em `dia de hoje ÷ dias do mês` (21 de 31 = 67,7%). Cor: ciano (`data`) ok,
amarelo (`warning`) a partir de 80%, vermelho (`destructive`) acima de 100%.

**Resumo de M:** orçado (soma dos limites dos itens), já gasto e previsto (só dos itens com limite), sobra (orçado −
gasto − previsto, pode ser negativa), por dia (regra acima, sobre a sobra total), quantos estouraram e quantos
lançamentos previstos (transações + compromissos) há nos itens.

**Sem limite:** categorias sem limite ativo em M e fora de grupo com teto, com total > 0 em M (gasto e previsto
somados) e a média; grupos sem teto ativo em M (com "Definir teto"); e "Sem categoria" (total e quantos lançamentos).
As categorias sem gasto ficam atrás de "Mostrar as N categorias sem gasto no mês".

**Mês futuro:** só os compromissos que já existem com vencimento nele (um compromisso que repete só tem a próxima
ocorrência, como na Agenda; não há projeção).

**Média de 3 meses:** soma das despesas (pagas ou não, mesmas exclusões, com os compromissos pagos fora do app) dos 3
meses inteiros antes de M ÷ 3 (mês sem
gasto conta como zero). Do grupo, na janela: a soma das médias das categorias marcadas.

## Telas

Visual do Flow, como Dívidas e Agenda: `PageHeader`, vidro, números em JetBrains Mono, sem emoji (a categoria aparece
pelo nome, com um ícone genérico; grupo com o ícone de camadas). Sem o gráfico "Orçado vs Gasto".

**Orçamento (`/goals`):** como o mockup.
- Descrição "Quanto você pode gastar em cada categoria no mês, o que já saiu e o que ainda vai sair." e os botões "Novo
  grupo" e "Novo limite".
- Resumo: "Orçado em <mês>", "Já gasto" ("80% do orçado · 1 categoria estourou"), "Ainda previsto" ("2 contas até
  31/12"), "Sobra" em ciano ("dá R$ x por dia até 31/12"; negativa em vermelho, "passou R$ x do orçado").
- Mês: setas, "Dezembro de 2026", "Este mês"; a legenda (já gasto, previsto, "hoje · dia 21 de 31" só no mês atual).
- Lista "Com limite · N": linha com ícone, nome, "R$ x de R$ y" (e "· R$ z previsto"), barra, à direita "sobra R$ x" e
  "R$ y por dia" (ou "estourou R$ x" em vermelho, "no limite" em amarelo), e o lápis. O grupo mostra "grupo · …" e as
  categorias dele com o gasto de cada uma.
- "Sem limite · N": nome, "média de 3 meses R$ x", o total do mês e "Definir limite"; "Sem categoria" leva a Transações.
- Pé: a nota do mockup.
- Mês passado: a linha "Mês fechado: os limites mudam do mês atual em diante." no lugar dos botões de editar.
- Vazio (nenhum limite e nenhum gasto no mês): `EmptyState` com "Novo limite".
- Celular: a mesma lista em linhas empilhadas; tocar numa linha abre o limite (ou o grupo).

**Limite da categoria (janela):** título "Limite de <categoria>" (novo: "Novo limite", com a escolha da categoria entre
as que não têm limite e não estão num grupo com teto), "Limite por mês", a caixa da média com "Usar a média" e as barras
dos 3 meses e do mês até hoje, o texto "Vale de <mês de ano> em diante, até você mudar. Os meses que já passaram
continuam com o limite que tinham.", "Tirar o limite" (com confirmação) e "Salvar limite". Limite > 0.

**Grupo de categorias (janela):** "Novo grupo" / "Editar grupo", nome (1 a 60), "Teto por mês" (> 0), a média das
marcadas com "Usar a média", a lista das categorias de despesa (marcadas em cima; selo "em <outro grupo>" ou "tem limite
próprio"), "O teto vale de <mês de ano> em diante, até você mudar.", "Excluir grupo" (confirmação: as categorias voltam
ao limite próprio; nenhuma transação é apagada) e "Salvar grupo". Pelo menos uma categoria marcada.

## Testes e guardas

- As regras na lib pura (`lib/orcamento.ts`) com testes de unidade, com o cenário do mockup.
- Leitura e gravações num hook e num arquivo de banco, testados com o cliente simulado (como Agenda).
- Os testes de hoje que leem o texto de `Budget.tsx` (`repasses.test.ts`: o repasse fica fora do gasto) passam a olhar
  a lib nova; `metasModulo.test.ts` (as rotas) continua valendo.
- As guardas de sempre (`noHardcodedColors`, `estrutura`, `semLovable`, `noFamily`, `flowAdjustments`). O riscado do
  previsto é uma classe em `src/index.css`, com a cor do token (sem cor escrita à mão na tela).

## O que fica com quem constrói

- A divisão em componentes e hooks (seguindo `components/agenda/` e `useAgenda`).
- Os textos curtos de ajuda e de erro.
- O ícone genérico da categoria.

## Chamadas minhas (para o Lucas conferir)

- Sem migration: as gravações continuam como hoje, em passos; uma falha no meio deixa um estado válido.
- Compra no cartão conta como gasto na data dela, mesmo antes de pagar a fatura (é dinheiro já comprometido); com
  data depois de hoje, é previsto (revisão).
- Mês passado só de leitura: limites e grupos mudam do mês atual em diante (revisão: gravar no passado mudava os meses
  seguintes até hoje).
- Compromisso pago fora do app conta como gasto no dia do pagamento (revisão: senão o gasto sumia do orçamento).
- Tirar o limite grava 0 no mês, em vez de apagar o registro (revisão: apagar trazia de volta o limite antigo).
- Mês futuro não projeta compromissos que repetem (só o que já existe na Agenda).
- Excluir um grupo apaga o histórico dele também nos meses passados (como hoje).
- Conta pendente atrasada (sem cartão) é previsto, não gasto: o dinheiro ainda não saiu.
- Compromisso a receber não entra; o a pagar não pago do mês entra como previsto.
- Pagamento de dívida fica fora do orçamento, como na Visão geral (senão cairia em "Sem categoria").
- Média = 3 meses inteiros antes do mês visto ÷ 3, contando mês sem gasto como zero.
- Grupo sem teto no mês aparece em "Sem limite", com "Definir teto".
- Grupo novo precisa de pelo menos uma categoria.
- Por dia: no mês atual conta hoje; mês futuro divide pelo mês inteiro; mês passado não tem.
- Categoria sem emoji, com ícone genérico.
- "Sem categoria" leva a Transações sem filtro (Transações não tem filtro por endereço).
- Sai o gráfico "Orçado vs Gasto".
