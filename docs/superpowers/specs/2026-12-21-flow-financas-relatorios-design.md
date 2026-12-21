# Relatórios — desenho

Fase 0 parte 4 (Finanças, tela por tela). Mockup aprovado ("curti, pode seguir pro desenho"): artefato "Flow ·
Relatórios no tempo" (https://claude.ai/artifact/1MF5dntJKeNWUAmLZ1xxK1): a tela no computador e a do celular.

## Por quê

O Lucas perguntou se a tela era útil. A de hoje (`/reports`, `pages/Reports.tsx`, 532 linhas) repete o que a Visão
geral (o mês) e o Orçamento (categoria contra a média) já mostram, e erra:

- **Corta lançamentos sem avisar:** uma leitura só, sem páginas; o PostgREST devolve no máximo 1.000 linhas, então "Este
  ano" pode ficar faltando.
- **Pagamento de dívida conta como despesa** (a Visão geral tira).
- **Compra no cartão com data futura conta como realizada** (só olha `status = 'paid'` ou `card_id`, sem a data).

O papel que só ela tem: olhar **vários meses de uma vez**. O Lucas escolheu refazer focada nisso (o jeito 2 abaixo).

## Objetivos

Responder, para um período (os últimos 12 meses, o ano atual ou o anterior):
1. Quanto entrou, saiu e sobrou em cada mês, e quanto da renda foi guardado; o melhor e o pior mês.
2. O que mudou: as categorias que subiram e as que caíram nos últimos meses.
3. Para onde foi o dinheiro: o que saiu por categoria.
4. Os maiores gastos do período, fora as contas que se repetem.

## Fora do escopo

- O previsto (pendentes, compromissos): já está no Orçamento e na Agenda. Aqui só o que aconteceu.
- Período livre (de uma data a outra), exportar planilha, receitas por categoria, rendimento de investimentos.
- Mudar o banco (nenhuma migration).

## O que não pode acontecer

- O mês atual mostrar um número diferente do "Até hoje" da Visão geral para o mesmo mês.
- Faltar lançamento num período longo (corte de 1.000 linhas).
- Contar pagamento de fatura (as compras já contam), transferência, aporte, pagamento de dívida ou repasse.
- O mês atual, incompleto, decidir o "melhor mês" ou entrar em "o que mudou" como se tivesse acabado.

## Jeitos considerados

1. **Tirar a tela** e pôr um bloco "últimos 12 meses" na Visão geral. Uma tela a menos, sem espaço para análise.
2. **Refazer focada no tempo (escolhido).** As quatro perguntas acima, sem repetir o mês.
3. **Só o visual novo** com os mesmos gráficos, os números consertados.

## Regras (numa lib pura, `lib/relatorios.ts`)

**Período:** "Últimos 12 meses" (o mês atual e os 11 antes; padrão), o ano atual e o ano anterior. Meses depois de hoje
não entram (no ano atual, só até o mês atual). O mês atual vai até hoje e aparece marcado como incompleto. **O período
começa no primeiro mês com algum lançamento que conta** (o histórico do app começa em abril de 2026): os meses antes
dele não entram em nada (barras, médias, melhor e pior, "o que mudou"); daí em diante todo mês entra, mesmo vazio. Um
período sem nenhum lançamento mostra o vazio.

**O que conta** (a mesma regra do "Até hoje" da Visão geral, `computeMonthResult` em `lib/monthResult.ts`): receitas e
despesas (`type` `income`/`expense`) já acontecidas, ou seja, pagas **ou** compra no cartão, com data até hoje; fora
pagamento de fatura (`isInvoicePayment`), pagamento de dívida (`debt_payments.transaction_id`) e repasse
(`repasse_id`). Transferência e aporte não entram (não são receita nem despesa). Compromisso pago fora do app não tem
transação e fica de fora, como na Visão geral.

**Por mês:** entrou, saiu, sobrou (entrou − saiu) e guardou (sobrou ÷ entrou, em %, sem casas; sem entrada: nada).

**Resumo do período:** entrou e saiu (total e a média por mês, dividindo pelos meses do período até hoje, o atual
incluído), sobrou (verde, ou vermelho se negativo) com "você guardou X% do que entrou", e o melhor e o pior mês
(maior e menor "sobrou" entre os meses **fechados**; com menos de 2 meses fechados, não aparece).

**O que mudou:** por categoria de despesa, a média dos 3 últimos meses fechados do período contra a média dos meses
fechados anteriores a eles no período (12 meses: 8; ano anterior: 9; ano atual: os que houver). Entra a categoria com
variação de pelo menos 10% e diferença de pelo menos R$ 30 por mês, e com uma das médias de pelo menos R$ 50. Três que
mais subiram e três que mais caíram, pela diferença em reais. Com menos de 4 meses fechados no período, a seção diz que
ainda não há meses suficientes.

**Para onde foi:** o que saiu no período por categoria (as despesas que contam, o mês atual incluído), com a parte de
cada uma; as 7 maiores e "Outras N" juntando o resto; "Sem categoria" entra como uma categoria.

**Maiores gastos:** as despesas que contam, do período, fora as que se repetem (`is_recurring` ou
`recurrence_parent_id`), da maior para a menor: 5 na tela e "Mostrar os 20 maiores" abre a lista ali mesmo. **Compra
parcelada vira uma linha só** (as parcelas com o mesmo `installment_group_id`): o valor é a soma das parcelas que
contam no período, a data é a da primeira delas no período, o nome é a descrição sem o "(3/10)" e a linha mostra
"10×" (`installment_total`).

## Leitura

Um hook (`useRelatorios`): as transações do período (`type` `income`/`expense`, data no período), **em páginas**
(`fetchAllRows`, ordem por data e id), com `id, type, amount, date, status, card_id, description, is_invoice_payment,
category_id, repasse_id, is_recurring, recurrence_parent_id, installment_group_id, installment_total, categories(id,
name)`; e `debt_payments.transaction_id`.
Erro em qualquer leitura é erro da tela, com "Tentar de novo".

## Tela

Visual do Flow, como Orçamento e Agenda: `PageHeader`, vidro, números em JetBrains Mono, verde para o que sobrou,
vermelho para o que faltou, amarelo para a categoria que subiu, verde para a que caiu, ciano nas barras de categoria;
"Outras" em cinza.

- Descrição "Como o seu dinheiro andou ao longo dos meses: o que sobrou, o que mudou e para onde foi." e o período em
  `SegmentedControl` ("Últimos 12 meses", "2026", "2025"; no celular, "12 meses").
- Resumo: "Entrou", "Saiu", "Sobrou", "Melhor e pior mês" (como o mockup).
- "Quanto sobrou em cada mês": uma barra por mês (para cima verde, para baixo vermelha, a do mês atual riscada) com o
  valor curto; embaixo, a tabela com Entrou, Saiu e Guardou por mês (rola de lado no celular); "* <mês> até hoje".
- "O que mudou": "Subiram" e "Caíram", com "R$ antes → R$ agora" e a variação; o texto de baixo do título diz os meses
  comparados.
- "Para onde foi o dinheiro": barras de categoria em ciano, valor e parte.
- "Maiores gastos do período": data, descrição, categoria e valor; "fora as contas que se repetem todo mês".
- Pé: a nota do mockup.
- Vazio (nada no período): `EmptyState` "Nada aconteceu neste período".

## Testes e guardas

- As regras na lib pura com testes de unidade, com o cenário do mockup (12 meses de 2026, dezembro até o dia 21).
- O hook com o cliente simulado (páginas, as exclusões, o erro).
- O teste de hoje em `repasses.test.ts` que lê `Reports.tsx` passa a olhar a lib nova (o repasse continua fora).
- As guardas de sempre (`noHardcodedColors`, `estrutura`, `semLovable`, `noFamily`, `flowAdjustments`). O riscado do mês
  atual é uma classe em `src/index.css`, com a cor do token.

## O que fica com quem constrói

- A divisão em componentes (seguindo `components/orcamento/`).
- Os textos curtos de ajuda e de erro.
- Se as barras são CSS (como o mockup) ou Recharts.

## Chamadas minhas (para o Lucas conferir)

- A mesma regra do "Até hoje" da Visão geral, para o mês atual bater nas duas telas; por isso o compromisso pago fora
  do app fica de fora aqui (no Orçamento ele conta).
- Média por mês divide pelos meses até hoje, o mês atual incluído (como os totais).
- Melhor e pior mês só entre os meses fechados.
- "O que mudou": 3 últimos meses fechados contra os fechados antes deles no período; corte de 10%, R$ 30 por mês e base
  de R$ 50, para não aparecer variação de centavos.
- "Para onde foi": 7 categorias e "Outras".
- Maiores gastos: 5 na tela e os 20 maiores ali mesmo (Transações não tem ordem por valor pelo endereço, então o link
  do mockup vira "Mostrar os 20 maiores").
- Saem os gráficos de hoje: pizza de categorias, tendência por categoria e fluxo acumulado.
- Revisão: o período começa no primeiro mês com lançamento (senão os meses de antes do app contariam como zero e
  estragariam médias, o pior mês e "o que mudou").
- Revisão: compra parcelada aparece como uma compra só em "Maiores gastos", com o que caiu no período e "10×".
- Revisão: o texto de "o que mudou" diz quantos meses foram comparados (no mockup estava fixo em 9).
