# Ferramentas — desenho

Fase 0 parte 4 (Finanças, tela por tela). Mockup aprovado ("curti, pode seguir pro desenho"): artefato "Flow ·
Ferramentas" (https://claude.ai/artifact/NcycNvtQaQCGWhgC9JjXSq), com as três ferramentas no computador e a primeira
no celular.

## Por quê

A tela de hoje (`/tools`, `pages/Tools.tsx`, 170 linhas) tem duas calculadoras soltas, juros compostos e empréstimo
(Price), que não usam nada do que está no app: tudo começa vazio e a resposta é um número sem decisão. O Lucas deixou a
escolha da proposta comigo ("pode escolher a proposta e ir pro mockup") e aprovou o mockup.

A proposta: trocar por **contas que ajudam a decidir**, partindo dos números dele, e que só dão para fazer com a
calculadora e o app juntos.

## Objetivos

1. **À vista ou parcelado:** dado o parcelado (parcelas × valor) e o preço à vista, dizer qual sai mais barato e
   quanto se economiza, contando que o dinheiro não gasto rende; e o desconto que empata.
2. **Quitar ou investir:** para uma dívida em aberto (do app ou digitada), dizer se vale quitar hoje ou manter as
   parcelas e deixar o dinheiro rendendo, e quanto isso vale.
3. **Quanto vai render:** projetar a carteira (o valor de hoje mais um aporte por mês) por alguns anos, com quanto foi
   posto e quanto rendeu, e quando chega numa meta.
4. Uma **taxa só** ("Seu dinheiro rende X% ao ano") vale para as três e fica guardada no aparelho, com a sugestão de
   quanto a carteira rendeu.

## Fora do escopo

- O simulador de empréstimo (Price) sai: os empréstimos que o Lucas tem ficam em Dívidas, e pegar um novo é raro.
- Amortizar parte de uma dívida, inflação (IPCA) automática, imposto por prazo, cenários lado a lado.
- Gravar qualquer coisa no banco, ou mexer no banco (nenhuma migration).
- Levar a conta para outras telas (um "Quitar?" em Dívidas): fica para depois.

## O que não pode acontecer

- A tela **gravar** algo no banco. Nem os aportes recorrentes que a tela de Investimentos dispara ao abrir
  (`runRecurrences` no `useInvestimentos`): as Ferramentas só leem.
- Um erro de leitura travar as contas: elas funcionam com o que for digitado.
- A estimativa de quitação parecer o valor oficial: ela sempre aparece como estimativa, com o aviso de pedir o valor ao
  credor, e dá para trocar.
- Mostrar resultado com taxa inválida (vazia, negativa, acima de 100% ao ano) ou campo faltando.
- Sugerir o rendimento da carteira apoiado em estimativa (sem ponto nem foto no começo do período).

## Jeitos considerados

1. **Só o visual novo** nas duas calculadoras de hoje. Barato, mas continuam sem decisão e sem os dados do app.
2. **Três contas de decisão com os dados do app (escolhido).** Abas, uma taxa compartilhada, campos que já começam com
   a carteira e as dívidas.
3. **Um painel de "o que fazer com o dinheiro"** juntando tudo numa resposta só. Esconde as contas e pede regras que o
   Lucas não deu.

## Regras (numa lib pura, `lib/ferramentas.ts`)

Dinheiro em centavos nas somas e no resultado (arredonda no fim de cada valor mostrado). Datas em ISO (AAAA-MM-DD).
"Hoje" é o dia local, como nas outras telas.

### A taxa

- Digitada em **% ao ano**, com vírgula ou ponto ("12", "10,5"). Vale de 0 a 100, inclusive. Vazia ou fora disso: as
  ferramentas não mostram resultado e pedem "Digite quanto o seu dinheiro rende, de 0 a 100% ao ano."
- Taxa mensal equivalente: `r = (1 + a)^(1/12) − 1` (12% ao ano → 0,9489% ao mês). A faixa mostra "≈ 0,95% ao mês"
  (duas casas) e "já sem imposto".
- Guardada no aparelho com `usePreferencia("flow.ferramentas.taxa", "10")`, com ponto como separador. Só um valor
  válido é guardado. Primeira vez: **10% ao ano**.

### À vista ou parcelado

Entradas: quantas parcelas (inteiro de 1 a 120), o valor da parcela, o preço à vista, e quando vence a primeira
parcela ("Daqui a 1 mês", o padrão, ou "Hoje"). Todas começam vazias, menos a escolha da primeira parcela.

- Total no papel: `n × parcela`. Valor de hoje do parcelado: `VP = Σ parcela / (1 + r)^k`, com `k = 1..n` (daqui a 1
  mês) ou `k = 0..n−1` (hoje).
- Desconto oferecido: `1 − à vista ÷ total` (uma casa; "sem desconto" quando o à vista não é menor que o total).
- Desconto que empata: `1 − VP ÷ total` (uma casa).
- Resposta pela diferença `VP − à vista`:
  - menos de R$ 1,00 para um lado ou outro: "Dá no mesmo";
  - positiva: "Pagar à vista", "Você economiza R$ X";
  - negativa: "Parcelar", "Você economiza R$ X deixando o dinheiro rendendo".
- Barras, todas do mesmo comprimento máximo (o maior dos três valores):
  - "À vista", em ciano;
  - "Parcelado, em dinheiro de hoje", em ciano mais apagado;
  - "Parcelado, no papel", em cinza.
- Quadro: "O desconto que empata é X%. Abaixo disso, parcelar e deixar o dinheiro rendendo sai mais barato." Com a
  taxa em 0, o desconto que empata é 0%.
- Conferência (o mockup), a 12% ao ano, 10 × R$ 450,00 contra R$ 4.200,00:
  - daqui a 1 mês: VP R$ 4.273,80; "Pagar à vista", economia de R$ 73,80; empata em 5,0%; oferecido 6,7%;
  - hoje: VP R$ 4.314,35; empata em 4,1%.

### Quitar ou investir

**Que dívidas aparecem:** as que eu devo (`direction = i_owe`), ativas (`status = active`), com restante
(`restante(d) > 0`) e com prazo: parceladas, ou com vencimento (`due_date`). A ordem é a do próximo vencimento. Por
último vem "Outra (digitar os números)". Sem nenhuma dívida, a escolha começa em "Outra", com o aviso "Você não tem
dívidas em aberto com parcelas ou vencimento. Digite os números de uma."

**O que falta pagar** (pagamentos com valor e prazo em meses, `meses = max(0, dias até o vencimento) × 12 ÷ 365`):

- Parcelada: as parcelas de `installments_paid + 1` até `total_installments`. A parcela k vence em
  `vencimentoParcela(d, k)` e vale `installment_amount`, menos a última, que fica no que sobra de `restante(d)`. Uma
  parcela atrasada conta como hoje (prazo 0).
- Não parcelada: um pagamento de `restante(d)` em `due_date`.
- Outra: parcela, quantas faltam (inteiro de 1 a 360), a primeira daqui a 1 mês e as outras mês a mês.

**Os juros da dívida** (taxa mensal), na ordem:

1. Parcelada: em `interest_type` "monthly", `interest_rate ÷ 100`; em "yearly", o mensal equivalente. No pagamento
   único, a regra 2 vem antes, porque o app cobra juros simples nele: a taxa composta sai do principal e do total, e a
   digitada só vale quando não dá para tirar (acerto da revisão final).
2. Senão, se o total (`total_with_interest ?? original_amount`) passa do principal (`original_amount +
   iof_amount`): a taxa que faz o principal, em `start_date`, igual a todos os pagamentos da dívida desde o começo.
   - Os pagamentos são as parcelas de 1 a `total_installments`, em `vencimentoParcela(d, k)`, ou o total em
     `due_date`.
   - A conta é por bisseção entre 0% e 100% ao mês.
   - Se não fechar (sem prazo depois do começo), a taxa fica desconhecida.
3. Senão (o total não passa do principal): 0, sem juros.
4. Outra: o campo "Juros ao mês (%)", opcional. Vazio, a taxa fica desconhecida.

**Para quitar hoje:**
- Com a taxa da dívida, o campo vem com a estimativa `Σ pagamento ÷ (1 + juros da dívida)^meses`, com o aviso
  "Estimado pelos juros da dívida. Peça ao credor o valor exato e troque aqui."
- O campo acompanha a estimativa até a pessoa digitar nele. Trocar de dívida volta à estimativa.
- Com a taxa desconhecida, o campo começa vazio e é obrigatório: "Pergunte ao credor quanto fica para quitar hoje e
  digite aqui."

**A resposta:**

- Manter, em dinheiro de hoje: `Σ pagamento ÷ (1 + r)^meses`, com a taxa da pessoa. Manter no papel: a soma dos
  pagamentos.
- Pela diferença `manter em dinheiro de hoje − para quitar hoje`:
  - menos de R$ 1,00: "Dá no mesmo";
  - positiva: "Quitar agora", "Você economiza R$ X em dinheiro de hoje";
  - negativa: "Manter as parcelas", "Você ganha R$ X deixando o dinheiro rendendo".
- Taxas comparadas:
  - "A dívida cobra X% ao mês", em vermelho. X é a taxa que faz o valor para quitar igual aos pagamentos, pela mesma
    bisseção; com a estimativa, é a taxa da dívida.
  - Se o valor para quitar não for menor que o papel, aparece "Quitar hoje não dá desconto" no lugar da taxa.
  - "Seu dinheiro rende Y% ao mês", em ciano.
  - As barras são proporcionais à maior das duas taxas.
- Linhas com barras: "Quitar hoje", "Manter as parcelas, em dinheiro de hoje" e "Manter, no papel".
- Os fatos da dívida, no lado das entradas:
  - a parcela, ou "Pagamento único" com o vencimento;
  - "Faltam N de T · R$ restante";
  - "Juros da dívida: X% ao mês", "sem juros" ou "não informados";
  - o link "Ver a dívida →" para `/debts/:id` (não aparece em Outra).
- Conferência (o mockup), com 18 parcelas de R$ 980,00 nos meses 1 a 18, juros de 1,89% ao mês e a taxa da pessoa
  de 12% ao ano:
  - para quitar hoje: R$ 14.835,28;
  - manter, em dinheiro de hoje: R$ 16.145,65;
  - manter, no papel: R$ 17.640,00;
  - resposta: "Quitar agora", economia de R$ 1.310,36.

### Quanto vai render

Entradas:
- "Hoje você tem": vem com o valor da carteira, a soma de `current_value` dos investimentos, com o aviso "sua carteira
  hoje, em Investimentos".
- "Põe por mês": vem com o aporte médio (abaixo), com o aviso "a média do que entrou na carteira nos últimos 6
  meses". Os dois campos podem ser trocados à vontade.
- "Por quanto tempo": em anos, inteiro de 1 a 50; o padrão é 10.
- "Meta": opcional.

- Mês a mês: `V0` = hoje; `Vt = Vt−1 × (1 + r) + por mês`, para `t = 1..12 × anos` (o aporte entra no fim do mês).
- Resultado:
  - "Em N anos · <mês/ano final>", com o valor final;
  - "R$ S seus + R$ R de rendimento", com `S = V0 + por mês × meses` e `R = final − S`.
- Gráfico, um ponto por ano mais hoje:
  - o valor, em ciano com área;
  - "o que você pôs", em cinza tracejado;
  - a meta, numa linha pontilhada, com uma marca no mês em que é alcançada.
- Meta:
  - o primeiro mês `t ≥ 1` com `Vt ≥ meta` gera "Você chega a R$ M em <mês/ano>, daqui a A anos e M meses.";
  - se o valor de hoje já basta: "Você já tem a meta.";
  - se não chega no prazo, a conta segue até 100 anos: "No prazo não chega: em N anos você tem R$ X. Mantendo o plano,
    chega em <mês/ano>.";
  - se nem em 100 anos: "Mantendo o plano, não chega à meta."
- Marcos: em 1 ano, no meio (anos ÷ 2, arredondado) e no fim, sem repetir ano.
- Nota de inflação: "Estes valores não descontam a inflação. Para ver em dinheiro de hoje, use a taxa acima da
  inflação (por exemplo, 6% em vez de 12%)."
- Conferência (o mockup), com R$ 48.320,00 hoje mais R$ 1.150,00 por mês, por 10 anos a 12% ao ano, contando de
  dezembro de 2026:
  - valor final R$ 405.294,13;
  - R$ 186.320,00 seus e R$ 218.974,13 de rendimento;
  - meta de R$ 300.000,00 no mês 97: "jan/2035, daqui a 8 anos e 1 mês";
  - valor por ano: 68.662, 91.445, 116.962, 145.540, 177.549, 213.398, 253.549, 298.519, 348.885 e 405.294 (em reais,
    arredondados).

### Quanto a carteira rendeu (a sugestão da taxa)

Retorno da carteira inteira pelo método de Dietz modificado, que desconta o efeito de aportes e resgates no meio do
período.

**O período:**
- O começo candidato é hoje menos 12 meses. Se o primeiro movimento consolidado da carteira for depois disso, é a
  data dele.
- `S` é o primeiro dia, a partir do candidato, em que o começo é confiável: todo investimento com movimento
  consolidado até esse dia tem, nele, valor de ponto ou de foto (`valorNaData` com base diferente de `estimado`), ou
  está zerado nele (custo e valor zerados, a mesma exceção do `serieMensal`).
- A base só muda num dia com ponto ou foto, então bastam como candidatos o próprio começo e as datas de pontos e
  fotos depois dele.
- Fotos e pontos `legado` contam: são o valor que o app tinha naquele dia. O `paraPonto` não muda.
- O período de `S` até hoje precisa de pelo menos 180 dias; sem um `S` assim, não há sugestão.
- Pelo desenho de Investimentos, as fotos começam em abril de 2026. Com elas, a sugestão deve aparecer já, como "nos
  últimos 8 meses" (não conferi no banco).

**Os valores:**
- `VS` é a soma de `valorNaData(inv, …, S, hoje)` dos investimentos com movimento consolidado até `S`.
  - A foto é da manhã (10:00 UTC). Quando o valor vem de uma foto, soma os movimentos depois dela até `S`, inclusive
    os do mesmo dia registrados mais tarde, menos a abertura desse dia (acerto da revisão final).
- `VE` é a soma de `current_value`.

**Os movimentos e a conta:**
- Entram os movimentos consolidados com `S < data ≤ hoje`: aporte e abertura somam `amount`, resgate subtrai.
- Cada um pesa `dias(data → hoje) ÷ dias(S → hoje)`.
- `R = (VE − VS − Σ mov) ÷ (VS + Σ peso × mov)`. Se o divisor for menor que R$ 100, não há sugestão.
- Com menos de 365 dias, a taxa vira anual: `(1 + R)^(365 ÷ dias) − 1`.
- Só aparece entre −50% e 100% ao ano; fora disso, os dados devem estar errados e não há sugestão.

**O texto, com uma casa:**
- "Sua carteira rendeu 11,4% nos últimos 12 meses", ou "Sua carteira rendeu o equivalente a 11,4% ao ano nos últimos
  8 meses" quando o período é mais curto.
- O botão "Usar 11,4%" põe esse número na taxa. Ele some quando a taxa já é essa, e não aparece quando o número é
  negativo (a taxa das contas vai de 0 a 100): aí fica só o texto, com o sinal de menos.

### O aporte médio

- Considera os 6 meses fechados antes do mês atual: a soma dos aportes menos os resgates consolidados, sem as
  aberturas.
- Divide pelo número desses meses que vêm depois do mês do primeiro movimento consolidado da carteira, ou são o
  próprio mês dele. Sem nenhum mês assim, o aporte médio é 0.
- Negativo vira 0.

## Leitura

Um hook próprio, `hooks/useFerramentas.ts`, que só lê e não chama `runRecurrences`:

- `debts` com `select("*")`, pelo `paraDivida` de `useDividas.ts`;
- `investments` com `select("*")`, pelo `paraInvestimento`;
- em páginas (`fetchAllRows`, com ordem por data e id), pelos `paraMovimento` e `paraPonto` de `useInvestimentos.ts`
  (o `paraPonto` passa a ser exportado):
  - `investment_movements`;
  - `investment_values`;
  - `investment_snapshots`.

Enquanto carrega, a tela mostra o `PageSkeleton`. Se der erro:
- em dívidas ou investimentos: as contas aparecem do mesmo jeito, com os campos vazios, a lista de dívidas só com
  "Outra" e o aviso "Não deu para ler seus investimentos e dívidas. As contas funcionam com o que você digitar.", com
  "Tentar de novo";
- em pontos ou fotos: só some a sugestão da carteira.

## Tela

Visual do Flow, como Orçamento e Relatórios: `PageHeader`, vidro, números em JetBrains Mono.
- Ciano: dado e barras.
- Verde: a economia.
- Vermelho: a taxa da dívida.
- Cinza: o "no papel" e o "Dá no mesmo".

O layout:
- Descrição "Contas para decidir antes de gastar, partindo dos seus números." e as ferramentas em `SegmentedControl`:
  "À vista ou parcelado", "Quitar ou investir" e "Quanto vai render" (no celular, "À vista?", "Quitar?" e "Render").
  A aba fica guardada com `usePreferencia("flow.ferramentas.aba", "avista")`; um valor guardado que não seja de uma
  aba volta para "avista".
- Faixa da taxa, comum às três: "Seu dinheiro rende [__]% ao ano ≈ Y% ao mês, já sem imposto", com a sugestão da
  carteira e "Usar". No celular, mais curta, como no mockup.
- Painel da ferramenta: as entradas à esquerda (cerca de 380px) e a resposta à direita. No celular, empilha.
- Campos de dinheiro com o `CampoDinheiro` (`components/investimentos/campos.tsx`, centavos digitados); taxas e
  números inteiros em campo de texto com teclado numérico.
- Sem resultado (campo faltando ou inválido), a resposta diz o que falta, sem números.

## Testes e guardas

- A lib pura com testes de unidade, com os números de conferência acima e mais:
  - a taxa: a mensal equivalente e os limites (vazia, negativa, 100, acima de 100);
  - à vista ou parcelado: "Dá no mesmo", parcelar vencendo, à vista sem desconto, taxa 0 e 1 parcela;
  - quitar: a taxa da dívida pelos quatro caminhos, parcela atrasada, última parcela menor, pagamento único, valor
    para quitar acima do papel e a taxa da dívida desconhecida;
  - render: a meta já alcançada, alcançada depois do prazo e nunca alcançada; e os marcos para 1, 2, 3 e 10 anos;
  - rendimento da carteira:
    - sem movimentos no período;
    - com aporte e resgate no meio;
    - período curto anualizado;
    - menos de 180 dias;
    - começo estimado (sem sugestão);
    - começo que anda até a primeira foto;
    - investimento encerrado antes do começo, que não segura a sugestão;
    - resultado negativo (o texto, sem "Usar");
    - fora da faixa;
  - aporte médio: sem histórico, histórico curto, só aberturas e resgate maior que os aportes.
- O hook com o cliente simulado:
  - lê as cinco tabelas, em páginas;
  - não grava nada (nenhum `insert`, `update`, `delete` ou `rpc`);
  - erro de dívidas ou investimentos e erro só de pontos.
- A tela:
  - as abas e a aba guardada;
  - a taxa: guardada, inválida e "Usar";
  - cada ferramenta com o cenário de conferência;
  - "Outra" e a lista vazia;
  - o aviso de erro com "Tentar de novo".
- As guardas de sempre: `noHardcodedColors`, `estrutura` (a tela continua `Tools`), `semLovable` (o `Card` do shadcn
  continua usado em Metas e Configurações), `noFamily` e `navigation`.

## O que fica com quem constrói

- A divisão em componentes, em `components/ferramentas/`, seguindo `components/orcamento/`.
- O gráfico: Recharts, como o `EvolucaoGrafico`, ou SVG, como o mockup. As cores vêm de `useChartColors` e dos tokens.
- Os textos curtos de ajuda e de erro dos campos.
- A tolerância e o número de passos da bisseção (centavos bastam).

## Chamadas minhas (para o Lucas conferir)

- A taxa começa em 10% ao ano: um número redondo e conservador para o que sobra depois do imposto. Ela fica guardada
  no aparelho.
- "Dá no mesmo" quando a diferença fica abaixo de R$ 1,00.
- Nas dívidas do app, o prazo conta pelos dias até cada vencimento (ano de 365 dias). Na compra e em "Outra", em meses
  inteiros.
- Os juros da dívida: o que foi digitado (mensal ou anual). Se não houver, a taxa que sai do principal e das parcelas.
  Sem nada disso, o valor para quitar é obrigatório.
- Na lista, só as dívidas que eu devo, ativas, com parcelas ou vencimento. As que me devem não entram.
- O valor para quitar é uma estimativa pelos juros compostos da dívida. O credor pode cobrar outro, e o aviso diz isso.
- A sugestão da carteira usa o Dietz modificado. Ela aparece com 12 meses de histórico, ou anualizada a partir de 6
  meses, e só com ponto ou foto no começo.
- Revisão: o começo anda para a frente até o primeiro dia com ponto ou foto de todos (senão, com as fotos só desde
  abril, a sugestão levaria meses para aparecer). Fotos e pontos legados valem como começo.
- Revisão: um investimento encerrado antes do começo não segura a sugestão.
- Revisão: rendimento negativo aparece só como texto, sem "Usar".
- O aporte médio deixa de fora as aberturas, que muitas vezes registram dinheiro que já existia.
- A projeção põe o aporte no fim de cada mês, em anos inteiros de 1 a 50.
- Saem o simulador de empréstimo e o `parseBRNumber`. Os campos de dinheiro passam a ser o `CampoDinheiro`.
- No banco nada é gravado. Só a taxa e a aba ficam guardadas, no aparelho.
