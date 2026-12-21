# Investimentos — desenho

Data: 18/12/2026 · Fase 0 parte 4 (Finanças tela por tela) · Mockup aprovado pelo Lucas: artefato
"Flow · Investimentos reorganizada" (quadros "Investimentos · proposta", "Tela de um investimento · proposta" e
"Atualizar valores · proposta").

## Por quê

- A tela Investimentos é a mais longe do visual novo (números em negrito, cores escritas à mão, um cartão
  grande por investimento com tudo dentro). Como nas outras telas: reorganizar e trazer o visual do Flow.
- **Evolução (decisão do Lucas):** ele quer ver como os investimentos cresceram ao longo do tempo, num
  gráfico investido × valor mês a mês. Hoje isso não existe: "Atualizar valor" troca o número e o anterior
  se perde.
- **Buracos achados na tela atual**, consertados junto:
  1. Aporte ou resgate lançado errado não tem desfazer: o banco sabe estornar (`invest_delete_movement`),
     mas nenhuma tela chama, e o extrato não deixa editar a linha (ela é do investimento).
  2. O aporte recorrente, depois de criado, não aparece em lugar nenhum e não dá para parar.
  3. A Visão geral mostra a rentabilidade sem o ganho já resgatado; a tela Investimentos mostra com.
  4. Investimento criado pela tela não registra a "abertura" (o movimento que diz quanto já estava
     aplicado), então a linha do investido sairia errada para ele.
  5. Excluir um investimento fica bloqueado para sempre depois de qualquer movimento, até um já resgatado
     todo.
  6. Aporte agendado (data futura) não tem como virar pago: nenhuma tela chama `invest_settle`, e o
     "Marcar como pago" da Agenda é recusado pela trava do extrato (`guard_investment_tx`).
  7. "Agendar" um investimento planejado grava direto em `investments` com `current_value`, que é coluna
     gerada: deve falhar no banco real, e mesmo funcionando não registraria abertura nem débito de conta.

## Objetivos

1. **Lista de Investimentos** (`/investments`): resumo no topo, o gráfico de evolução, a distribuição por
   tipo em barras e uma linha por investimento, com quanto tempo faz que o valor foi conferido.
2. **Tela do investimento** (`/investments/:id`): cabeçalho com as ações (Aportar, Resgatar, Atualizar
   valor, Editar), o resumo, o gráfico só dele, o aporte recorrente (editar e parar), a meta e as
   movimentações com desfazer.
3. **Atualizar valores:** uma janela com todos os investimentos, uma data (pode ser passada) e um campo de
   valor para cada um; salva tudo de uma vez.
4. **Pontos de valor no banco:** cada atualização vira um ponto com data; o valor de hoje sai sempre do
   ponto mais recente.
5. **Visão geral** com a mesma rentabilidade da tela Investimentos.

## Fora do escopo

- Comparar com CDI, Ibovespa ou inflação (precisaria buscar dados fora do app).
- Cotação automática ou importação de extrato de corretora.
- Aviso "atualize os valores do mês" (exigiria publicar de novo a função de notificações).
- O aviso de ±5% (`generate-notifications`) continua com as fotos diárias dele; a função não é republicada.
- Os aportes recorrentes futuros na projeção do caixa e o disparo do recorrente pelo servidor (limitações
  antigas, anotadas na memória do projeto).
- Mudar a aba Planejados além do visual.

## O que não pode acontecer

- Atualizar um valor mexer no saldo de qualquer conta. Ponto de valor não é dinheiro.
- O investido deixar de bater com a soma dos movimentos (`Σ invested_delta` consolidado = `amount_invested`),
  que é a regra que segura o saldo desde a integração dos investimentos.
- Desfazer um aporte ou resgate deixar a conta e o investimento desencontrados.
- A lista, a tela do investimento e a Visão geral mostrarem valores ou rendimentos diferentes para o mesmo
  investimento.
- Publicar o app antes da alteração do banco: a lista abre sem ela (mostra um aviso no lugar do gráfico),
  mas criar investimento e atualizar valores dependem dela. O merge só vem depois de o Lucas aplicar a
  migration, como em Cartões.

## Jeitos considerados (onde guardar o histórico)

1. **Tabela nova de pontos de valor** (escolhido; o Lucas deixou o como comigo). Cada atualização é uma
   linha (investimento, data, valor). O gráfico é montado na tela a partir dos pontos e dos movimentos, que
   já estão gravados. Aceita data passada e apagar um ponto. Custo: uma migration.
2. Foto automática no fim de cada mês, pelo servidor. Grava o mesmo valor como se fosse conferido quando
   ele não atualizou, não preenche o passado e exige publicar uma função no Supabase pelo terminal dele.
3. Pontos na tabela de movimentações (`investment_movements`), como um tipo "marcação". Sem tabela nova,
   mas mistura o que mexe em dinheiro com o que não mexe, na tabela que garante o investido.

**Histórico de antes (minha chamada):** desde abril/2026 a função de notificações grava todo dia uma foto
do valor de cada investimento (`investment_snapshots`, para o aviso de ±5%). Essas fotos são o que o app
mostrava em cada dia, não valores conferidos. O gráfico as usa como começo tracejado da linha do valor,
nos meses antes do primeiro ponto de cada investimento. Não viram pontos.

## Como os números funcionam

**Ponto de valor:** quanto um investimento valia num momento. Origem: `manual` (Atualizar valores),
`abertura` (o "vale hoje" de quem cria o investimento) ou `resgate` (o valor que ele confirma ao resgatar,
já descontado o resgate). No máximo um ponto `manual`/`abertura` por investimento por dia (salvar de novo
no mesmo dia troca o valor); o ponto de `resgate` é uma linha à parte, ligada à transação do resgate, e
não apaga o ponto do dia.

**Ordem (decidida na revisão):** pontos e movimentos se ordenam pela data e, no mesmo dia, pela hora em que
foram registrados. O ponto vale a sua data e a hora do registro (`updated_at`, que muda quando o ponto do
dia é trocado); o movimento vale a sua data e a hora em que foi consolidado (`consolidado_em`, coluna nova).
Assim, atualizar o valor de manhã e aportar à tarde soma o aporte; um ponto com data passada digitado hoje
inclui os movimentos daquela data já registrados (é o valor do extrato).

**Valor de hoje** (`investments.current_value`, coluna gerada = `amount_invested + unrealized_pnl`): o
ponto mais recente, mais os aportes e menos os resgates registrados depois dele. O banco guarda isso em
`unrealized_pnl`, recalculado sempre que um ponto ou um movimento muda:

```
ponto = o ponto mais recente do investimento (maior valor_em; no empate, maior updated_at)
se não há ponto: unrealized_pnl fica como está (investimentos antigos até o primeiro ponto)
depois = soma dos movimentos consolidados com date > ponto.valor_em,
         ou date = ponto.valor_em e consolidado_em > ponto.updated_at:
         aporte +amount, abertura +amount, resgate −amount
unrealized_pnl = ponto.valor + depois − amount_invested
```

Aporte agendado (pendente) não conta até ser pago, como hoje. `amount_invested` continua sendo o
custo-base que o resgate usa para separar o ganho; ele não aparece na tela.

**Investido (decisão do Lucas: "o que saiu do bolso, menos o que voltou"):** soma dos movimentos
consolidados até a data, aporte e abertura somando `amount`, resgate subtraindo `amount`. É o dinheiro
líquido, não o custo-base: depois de um resgate com ganho os dois se separam, e é este que vai para o
resumo e para a linha do gráfico. Assim, valor − investido é o rendimento em qualquer mês.

**Valor numa data passada** (para o gráfico e para a diferença na janela de atualizar):
1. Com ponto até a data: o último ponto até a data, mais aportes e menos resgates entre ele e a data.
2. Sem ponto, com foto diária até a data: a última foto até a data.
3. Sem nenhum dos dois: o investido na data mais o `unrealized_pnl` de hoje.

**Conferido ou estimado:** um mês de um investimento é conferido se ele tem um ponto dentro do mês; senão é
estimado. No total, o mês é conferido se todos os investimentos que existiam no mês têm ponto no mês. No
gráfico, o trecho entre dois meses é tracejado quando um dos dois é estimado; os meses conferidos ganham
uma bolinha. O último ponto do gráfico é hoje, no lugar do fim do mês corrente.

**Rendimento:** valor de hoje − investido (o líquido). Dá o mesmo número da regra de hoje da tela
(valor − custo-base + ganho já resgatado). O % é sobre o total aportado (aportes e abertura, sem descontar
resgates), porque sobre o líquido ele dispara depois de um resgate grande (ex.: aportou 1.000, chegou a
1.500, resgatou 750: rendimento 500, 50% do aportado; sobre o líquido seriam 200%). Sem nada aportado,
mostra só o valor. A Visão geral passa a usar a mesma regra.

**Atualizado há:** dias desde o ponto mais recente. Mais de 35 dias, ou nenhum ponto ("sem valor
conferido"), aparece em amarelo (`warning`).

## Banco — uma migration (`supabase/migrations/20261218120000_investment_values.sql`)

O Lucas aplica no SQL Editor antes do merge. Diagnóstico antes: `to_regclass('public.investment_values')`
nulo e `investment_movements.family_id` aceitando nulo (vem da `20261215120000_family_optional`).

1. **Tabela `investment_values`:** `id` uuid; `user_id` padrão `auth.uid()` (→ auth.users, cascade);
   `investment_id` (→ investments, cascade); `valor_em` date; `valor` numeric(14,2) ≥ 0; `origem` em
   (`manual`, `abertura`, `resgate`), padrão `manual`; `transaction_id` (→ transactions, cascade; só no
   ponto de resgate); `created_at`, `updated_at` com o gatilho `set_updated_at_timestamp`;
   um índice único parcial `(investment_id, valor_em) where origem <> 'resgate'`; índice
`(investment_id, valor_em desc, updated_at desc)`. RLS ligada, só leitura do
   próprio (`user_id = auth.uid()`): os pontos mudam o valor do investimento, então só se gravam pelas
   funções abaixo, como os movimentos.
2. **Coluna `investment_movements.consolidado_em`** (timestamptz): preenchida com `created_at` nos
   existentes; o gatilho `apply_investment_movement` passa a gravar `now()` quando consolida (e limpar
   quando estorna sem apagar). Abertura nova nasce com `now()`.
3. **`_invest_recompute(p_investment_id)`**, interna (sem execute para `authenticated`): a regra do valor
   de hoje, acima.
4. **`invest_set_values(p_data date, p_itens jsonb)`** → quantos gravou. `p_itens` é uma lista de
   `{investment_id, valor}`. Confere login, data até hoje, valor ≥ 0, investimento do usuário, e a data não
   antes do primeiro movimento do investimento. Grava ou troca o ponto do dia (`origem` vira `manual`,
   `transaction_id` nulo) e recalcula cada um. A janela "Atualizar valores" e o "Atualizar valor" da tela do
   investimento usam esta.
5. **`invest_delete_value(p_id)`**: apaga um ponto `manual` ou `abertura` do usuário e recalcula. Ponto de
   `resgate` só sai desfazendo o resgate. Sem ponto nenhum depois, o valor fica o último calculado.
6. **`invest_create(...)`** → id: nome, tipo, instituição, meta (valor e data), notas, `p_aplicado`,
   `p_vale_hoje`, `p_data`. Cria o investimento com `amount_invested = p_aplicado` e
   `unrealized_pnl = coalesce(p_vale_hoje, p_aplicado) − p_aplicado`; se `p_aplicado > 0`, grava o
   movimento `abertura` consolidado na data e o ponto `abertura` com o valor de hoje. Com `p_aplicado = 0`,
   nasce vazio (o dinheiro entra pelo Aportar).
7. **Funções que mudam (mesma assinatura, `create or replace`):**
   - `invest_contribute`: recalcula no fim. Continua criando a transferência pendente e só depois marcando
     paga (o conserto de agosto).
   - `invest_settle`: passa também a data do movimento para hoje (a da transferência já passava) e
     recalcula.
   - `invest_redeem`: depois de pagar, grava um ponto de `resgate` de hoje com `p_market_value − p_amount`
     e o `transaction_id` (linha nova, sem tocar no ponto manual do dia), e recalcula. (O valor de mercado que ele confirma ao resgatar é um valor
     conferido.)
   - `invest_delete_movement`: apaga o ponto ligado à transação, se houver, apaga a transação (os
     gatilhos estornam conta e investido, como hoje) e recalcula.
   - `invest_delete`: passa a bloquear só quando há aporte ou resgate; apaga junto a abertura e os pontos.
   - `invest_run_recurrences` continua chamando `invest_contribute` (recalcula por ela).
8. **Reparo da abertura:** para cada investimento em que `amount_invested` passa da soma dos movimentos
   consolidados por mais de R$ 0,005, grava a abertura que falta (a diferença), consolidada, na data de
   criação do investimento. Não muda `amount_invested`. Diferença negativa não é mexida: o diagnóstico
   depois lista quantos investimentos ainda não batem.
9. **Reparo de agosto, de novo:** o mesmo bloco da `20260826110000` (aplica os movimentos não consolidados
   cuja transferência já está paga). Não se sabe se aquela migration chegou ao banco real; o bloco só age
   onde há caso, e roda antes do reparo da abertura.
10. `revoke` de `public`/`anon`, `grant` para `authenticated` nas funções públicas, e `notify pgrst`.

Diagnóstico antes também: quantos movimentos estão presos (não consolidados com a transferência paga) e
quantos investimentos não batem com a soma dos movimentos, para o Lucas saber o que os reparos vão mexer.

Diagnóstico depois: a tabela existe; as funções novas existem; a soma dos movimentos bate com
`amount_invested` em todos os investimentos (ou a lista dos que não batem).

## Telas

Visual do Flow, como Cartões: `PageHeader`, vidro, números em JetBrains Mono, ciano para o dado, verde e
vermelho para ganho e perda, amarelo para atenção. Cor dos gráficos por `src/lib/chartColors.ts`.

**Lista (`/investments`):**
- Topo: abas Atuais / Planejados (`SegmentedControl`, com a contagem dos planejados), a descrição e os
  botões "Atualizar valores" e "Novo investimento".
- Resumo: Valor atual (com "N investimentos" e, se houver, "N sem atualizar há mais de 35 dias" em
  amarelo); Investido ("o que saiu da conta, menos o que voltou"); Rendimento (valor e %, com "R$ X de
  ganho já resgatado" quando houver); Aporte recorrente (soma das regras ativas por mês, quantos investimentos e a
  próxima data). Sem regra ativa, o quarto número some.
- Evolução: valor (ciano) e investido (cinza), tracejado e bolinhas como acima, períodos 6m, 12m e Tudo
  (desde o mês do primeiro movimento). Abaixo, uma linha explicando o tracejado quando o mês corrente
  ainda não foi conferido, com o link "Atualizar valores".
- Por tipo: barras pelo valor atual, `toCategorySlices` (5 maiores e "Outros"), com % e valor. Sai a
  rosca e saem as pílulas de filtro por tipo.
- A lista: uma linha por investimento (ícone do tipo, nome, tipo · instituição, a pílula do recorrente
  "R$ X todo dia N", o valor, o rendimento em R$ e %, "atualizado dd/mm" ou "há N dias"/"sem valor
  conferido" em amarelo), levando à tela dele. Ordenar por: Maior valor (padrão), Maior rendimento,
  Atualizado há mais tempo, Nome. Investimentos encerrados (valor e investido zerados) ficam num grupo
  recolhido "Encerrados" no fim.
- O pé: o rendimento soma o ganho já resgatado; investimentos ficam fora do saldo das contas e entram no
  patrimônio da Visão geral.
- Planejados: o mesmo conteúdo de hoje (planejar, agendar, editar, excluir), no visual novo.

**Tela do investimento (`/investments/:id`):**
- Link de volta "Investimentos", e o cabeçalho com ícone, nome, tipo · instituição · "desde dd/mm/aaaa"
  (data da abertura ou do primeiro movimento) e os botões Aportar, Resgatar, Atualizar valor e Editar.
- Resumo: Valor atual (com "atualizado dd/mm (há N dias)" e, se houver movimento depois do ponto, "mais
  o aporte de dd/mm"); Investido; Rendimento (com o que está em aberto e o já resgatado).
- Evolução dele (o mesmo gráfico, um investimento).
- Aporte recorrente: cada regra ativa (valor, dia, conta, próximo aporte) com Editar (valor, dia, conta) e
  Parar (pede confirmação; "Parar não desfaz os aportes já feitos"). Pela RLS da tabela, direto do app:
  parar grava `active = false`.
- Meta (só se houver): valor e data, barra de progresso em ciano (não é barra de uso, então não passa por
  `usageBarClass`), quanto falta e quanto por mês até a data.
- Movimentações: aportes, resgates, abertura e pontos de valor, do mais novo ao mais antigo, com o filtro
  Todas / Aportes e resgates / Valores e "Ver mais" a cada 10. Aporte e resgate têm **Desfazer**; aporte
  agendado tem **Confirmar** (`invest_settle`, quando o dinheiro saiu) e **Cancelar**; ponto `manual` ou
  `abertura` tem **Apagar**; o ponto de `resgate` e a abertura não têm ação.
  Desfazer, cancelar e apagar pedem confirmação dizendo o efeito ("O dinheiro volta para a conta Nubank
  e sai do investido").
- O pé: o que desfazer e apagar fazem, e as notas do investimento.

**Atualizar valores (janela):** a data (padrão hoje, até hoje); uma linha por investimento não encerrado
com o nome, "último R$ X em dd/mm" (ou "sem valor conferido") e, se diferente, "estimado R$ Y" na data
escolhida; o campo de valor (em branco = não muda; se já há ponto na data, vem preenchido) e a diferença
contra o estimado, verde ou vermelha. O pé conta os preenchidos e o botão "Salvar N valores" chama
`invest_set_values` uma vez. O "Atualizar valor" da tela do investimento abre a mesma janela com só ele.

**Novo investimento:** nome, tipo, instituição e "De onde vem o dinheiro":
- "Já está aplicado" (não mexe em conta): quanto aplicou, quanto vale hoje (padrão: o aplicado) e desde
  quando (padrão hoje) → `invest_create`.
- "Sai de uma conta agora": a conta, o valor e a data → `invest_create` com zero e depois
  `invest_contribute`.
- Meta e notas, opcionais.

**Editar:** nome, tipo, instituição, meta e notas. Valores não se editam aqui (saem dos aportes, resgates e
pontos). Excluir só sem aporte nem resgate; senão o botão explica por quê.

**Aportar e Resgatar:** a janela de hoje (`InvestmentMovementDialog`) no visual novo. No resgate, o valor de
mercado vem preenchido com o valor de hoje, e um atalho "Resgatar tudo" põe o valor inteiro.

**Visão geral:** o painel de investimentos passa a mostrar o investido líquido e o rendimento da regra
acima (lendo os movimentos consolidados, ou o equivalente `amount_invested − realized_gain_total`).

**Agenda (conserto pequeno):** "Marcar como pago" numa linha de aporte de investimento chama
`invest_settle` em vez de gravar o status; essas linhas não têm "Desfazer" na Agenda (desfaz-se na tela
do investimento).

**Planejados — Agendar:** vira um aporte agendado de verdade. A janela de agendar, para investimento,
pede o tipo, a conta e a data; cria o investimento vazio (`invest_create` com zero) e o aporte
(`invest_contribute`, pendente se a data for futura). O planejado sai da lista e o aviso de hoje ("Aporte
de R$ X para dd/mm") continua.

## Testes e guardas

- As regras dos números (valor numa data, série mensal, conferido/estimado, rendimento, atualizado há)
  numa lib pura em `src/modules/financas/lib/`, com testes de unidade.
- Teste de texto da migration (como `migrationCardBenefits.test.ts`): a tabela, a RLS só de leitura, as
  funções novas e as alteradas com o recálculo.
- `pieSlices.test.ts` espera pelo menos 3 telas com pizza; Investimentos deixa de ter a dela, e o mínimo
  cai para 2.
- As guardas de sempre: `noHardcodedColors`, `estrutura` (lib nova na lista, se a lista pedir),
  `semLovable`, `noFamily`.

## O que fica com quem constrói

- Como desenhar o tracejado por trecho no Recharts (duas séries de valor que se encontram nos meses de
  borda, ou equivalente).
- A divisão em componentes e hooks (seguindo `components/cartoes/` e `useBeneficios` de Cartões).
- Os textos curtos de ajuda e dos estados vazios (sem investimento; sem ponto ainda; tabela nova não
  aplicada).
- A paginação das leituras (movimentos, pontos e fotos em páginas de 1000, com `fetchAllRows`).

## Chamadas minhas (para o Lucas conferir)

- O histórico vai numa tabela nova de pontos (jeito 1).
- As fotos diárias do aviso de ±5% viram o começo tracejado do gráfico, sem virar pontos.
- No mesmo dia, ponto e movimento se ordenam pela hora em que foram registrados.
- O valor que ele confirma ao resgatar vira um ponto à parte; desfazer o resgate apaga esse ponto. Limite
  aceito: dois resgates no mesmo dia e desfazer o primeiro deixa o valor estimado errado até a próxima
  atualização (conta e investido ficam certos).
- O % do rendimento é sobre o total aportado.
- Aporte agendado se confirma na tela do investimento ou na Agenda; não se confirma sozinho.
- "Agendar" um planejado cria um aporte agendado de uma conta.
- A migration reaplica o reparo de agosto, que só age onde há movimento preso.
- Ponto não pode ter data antes do primeiro movimento do investimento (o investido começa ali).
- Investimento novo nasce pela função nova, com a abertura e o primeiro ponto; o reparo grava a abertura
  que falta nos criados pela tela antiga.
- Excluir passa a valer para quem não tem aporte nem resgate; os encerrados vão para um grupo recolhido.
- Saem a rosca e o filtro por tipo (as barras por tipo ficam no lugar).
- "Desatualizado" a partir de 35 dias.
