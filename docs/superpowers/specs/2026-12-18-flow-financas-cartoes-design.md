# Cartões — desenho

Data: 18/12/2026 · Fase 0 parte 4 (Finanças tela por tela) · Mockup aprovado pelo Lucas: artefato
"Flow · Cartões reorganizada" (quadros "Cartões · proposta", "Fatura do cartão · proposta" e
"Benefícios do cartão · proposta").

## Por quê

- A tela Cartões e o detalhe da fatura já mostram quase tudo; nas palavras do Lucas, "é mais reorganizar e
  melhorar o design", no visual novo, como Visão geral e Transações.
- **Erro do limite:** entre o fechamento e o vencimento, a fatura fechada sai do limite usado e aparece
  como "compras de ciclos passados não pagas" (aviso de reconciliação), embora ainda não tenha vencido.
  Achado na Visão geral (`2026-12-16-flow-financas-visao-geral-design.md`) e guardado para esta tela.
- **Benefícios:** ele quer anotar o que cada cartão dá (salas VIP, pontos, seguros...) e contar os acessos
  às salas VIP.

## Objetivos

1. **Lista de Cartões** (`/cards`): resumo no topo e uma linha por cartão com a fatura fechada, a aberta e
   o limite; pagar a fatura fechada dali mesmo.
2. **Tela do cartão** (`/cards/:id`): cabeçalho com o cartão e o limite, e duas abas, **Faturas** e
   **Benefícios**.
3. **Aba Faturas:** uma faixa com as faturas lado a lado (no lugar das setas e do histórico), a fatura
   escolhida com as compras e "Por categoria" em barras.
4. **Aba Benefícios:** um bloco por tipo de benefício, com contagem dos acessos às salas VIP e o quanto
   falta para a isenção da anuidade.
5. **Regra nova do limite usado**, a mesma na lista, na tela do cartão e na Visão geral.

## Fora do escopo

- O aviso automático "cartão em X% do limite" (`generate-notifications`): fica com a regra dele, que já
  soma tudo o que está pendente (fatura fechada incluída). A função não é republicada.
- Pagamento parcial de fatura (continua não aceito: paga-se o total pendente do ciclo).
- Um catálogo pronto de benefícios por banco. As regras mudam toda hora e variam por banco; são anotações
  do Lucas.
- Sala VIP que renova no aniversário do cartão (a contagem é por ano civil).
- Benefícios na lista de Cartões.
- O erro antigo de editar uma compra já paga e ela voltar a pendente (sessão à parte).

## O que não pode acontecer

- "Desfazer pagamento" deixar de achar pagamentos já feitos. Ele procura o lançamento pela descrição
  `Pagamento Fatura — <cartão> (<Mês de Ano>)`, em que o mês é o do fechamento. A descrição continua
  exatamente assim, mesmo com a fatura chamada pelo dia do fechamento na tela.
- Lista, tela do cartão e Visão geral mostrarem limites diferentes para o mesmo cartão.
- "Pagar fatura" marcar como pagas compras de outra fatura.
- O app quebrar antes da alteração do banco ser aplicada: sem as tabelas novas, só a aba Benefícios mostra
  um erro; o resto funciona.

## Jeitos considerados

**Regra do limite usado**

1. **Contar tudo o que não foi pago** (escolhido; decisão do Lucas): fatura fechada a pagar ou vencida,
   fatura aberta e parcelas futuras, como o banco faz. Fatura vencida aparece em vermelho com "Pagar
   fatura". Risco aceito: compras antigas nunca marcadas como pagas sobem o limite usado até ele pagar
   essas faturas no app.
2. Contar só a fechada não vencida e deixar a vencida fora, com o aviso. Corrige o erro, mas o limite
   continua diferente do banco quando ele atrasa.
3. Manter como está. Não corrige o erro.

**Onde guardar os benefícios** (o Lucas deixou o como comigo)

1. **Duas tabelas** (escolhido): `card_benefits`, um bloco por tipo por cartão, com os campos do tipo num
   `jsonb` validado no app; e `card_benefit_uses`, um registro por uso de sala VIP. Os usos ficam fáceis
   de contar por ano e de apagar um por um.
2. Uma coluna `jsonb` em `cards` com tudo, usos inclusive. Menos banco, mas a lista de usos cresce dentro
   da linha do cartão e salvar o cartão pode apagar um uso gravado ao mesmo tempo.
3. Uma coluna para cada campo de cada tipo. Mais rígido: cada campo novo vira migration.

## Faturas: ciclo, nome e situação

- **Ciclo** (regra de hoje, `lib/cardCycle.ts`): do dia do fechamento anterior até a véspera do
  fechamento; compra no dia do fechamento já entra na fatura seguinte. Em mês mais curto que o dia de
  fechamento, fecha no último dia do mês. **Vencimento:** dia de vencimento ≥ dia de fechamento → mesmo
  mês do fechamento; senão, mês seguinte.
- **Nome:** a fatura é chamada pelo dia em que fecha (decisão do Lucas): "Fecha 12/01" (aberta e
  próximas), "Fechou 12/12" (já fechadas). Título da fatura escolhida: "Fatura · fecha 12/01" ou "Fatura ·
  fechou 12/12".
- **Situação:**
  - **Aberta:** o ciclo de hoje.
  - **Próxima:** ciclo futuro que já tem compra (parcelas).
  - **A pagar:** já fechou, tem compra pendente e hoje ≤ vencimento. Amarelo, com "em N dias".
  - **Vencida:** já fechou, tem compra pendente e hoje > vencimento. Vermelho, com "há N dias".
  - **Paga:** já fechou, tem compra e nenhuma pendente. Verde.
  - Ciclo fechado sem compra não aparece.
- **Faixa da aba Faturas:** toda fatura fechada não paga, de qualquer data (senão uma compra antiga
  pendente subiria o limite sem aparecer em lugar nenhum); as fechadas pagas dos últimos 12 meses que têm
  compra; a aberta (sempre, mesmo vazia); e as próximas que têm compra, em ordem de fechamento. Cada item:
  nome, total e situação. Rola de lado no celular e no computador quando não cabe. Ao abrir, fica
  escolhida a fatura fechada não paga mais antiga; sem nenhuma, a aberta. (Minha chamada.)
- **Próximas:** o total mostra todas as compras do ciclo (parcelas, assinaturas e compras agendadas), como
  vão aparecer na fatura; o limite usado conta só as parcelas (abaixo).
- **"Fecha dd/mm" é sempre o dia do fechamento**, também na Visão geral (lá hoje aparece a véspera, o
  último dia de compra do ciclo).

## Limite usado (regra nova)

Fonte única: `computeSpentByCard` (`lib/cardSpent.ts`), reescrita. Para cada cartão, soma as compras
**pendentes** (`type = expense`, `status ≠ paid`):

- de **qualquer ciclo já fechado** (a pagar ou vencido) — antes ficavam fora, como "em atraso";
- do **ciclo aberto**, todas;
- de **ciclos futuros**, só as parcelas (`is_installment`). Recorrentes e compras avulsas futuras não
  contam (como hoje).

Devolve por cartão: usado, limite, disponível (`max(limite − usado, 0)`), porcentagem, a divisão do usado
(fechadas, aberta, parcelas futuras) e as faturas fechadas não pagas (fechamento, vencimento, valor
pendente, situação). Acima do limite: "Limite estourado em R$ X" em vermelho. A barra usa `usageBarClass`.

O limite é sempre o de hoje. A tela do cartão deixa de calcular o limite "do ponto de vista" da fatura
escolhida (o `virtualToday` de hoje sai).

## Lista de Cartões (`/cards`)

- **Topo:** descrição "Faturas e limite de cada cartão." e o botão "Novo cartão" (`PageHeader`).
- **Resumo** (um painel): limite total (e quantos cartões), usado (com barra), disponível (% do limite) e
  **faturas a pagar**: a soma das fechadas não pagas, com "N vencidas · próxima vence em N dias".
- **Uma linha por cartão**, em ordem de nome:
  - mini cartão com o degradê da cor dele, nome, bandeira, final, "fecha dia X · vence dia Y";
  - **fatura fechada:** a mais recente já fechada, com a situação. A pagar ou vencida: valor pendente,
    "Fechou dd/mm · vence dd/mm (em N dias)" e o botão **Pagar fatura**. Paga: "Última fatura", valor em
    cinza, "Fechou dd/mm · paga em dd/mm" (data do lançamento de pagamento; sem ele, só "Fechou dd/mm").
    Se houver outras fechadas não pagas mais antigas: "e mais N faturas vencidas (R$ X) →", levando à
    tela do cartão. Sem nenhuma fatura fechada com compra, o bloco não aparece;
  - **fatura aberta:** total, "Fecha dd/mm (em N dias) · vence dd/mm" e quantas compras;
  - **limite:** barra, "Usado R$ X de R$ Y", "Disponível R$ Z" e a divisão (fechada · aberta · parcelas
    futuras), só com as partes que têm valor;
  - editar (ícone) e "Ver faturas →".
- **Rodapé:** "O limite usado soma tudo o que ainda não foi pago: fatura fechada, fatura aberta e parcelas
  futuras. Assinaturas dos próximos meses não contam. Compra feita no dia do fechamento já entra na fatura
  seguinte."
- Sai o aviso amarelo "Reconciliação pendente".
- **Novo cartão / Editar:** o formulário de hoje (nome, final, bandeira, limite, fechamento, vencimento,
  cor, excluir), no visual dos formulários de Transações (`components/transacoes/formulario.ts`).

## Tela do cartão (`/cards/:id`)

- Topo: "← Cartões" e o botão "Editar cartão" (abre o mesmo formulário).
- **Cabeçalho:** mini cartão, nome (o `title` do `PageHeader`), "Bandeira •••• final · fecha dia X ·
  vence dia Y", e o limite (barra, % usado, usado, disponível).
- **Abas** (`SegmentedControl`): "Faturas" e "Benefícios N" (N = blocos cadastrados). A aba fica no
  endereço (`?aba=beneficios`), para voltar a ela ao recarregar. (Minha chamada.)

### Aba Faturas

- A faixa de faturas (acima).
- **A fatura escolhida:** título com o dia do fechamento e a situação; **total**; **vence** (com "em N
  dias" ou "há N dias" quando não está paga); **compras** (quantas, "de dd/mm a dd/mm"); botão "Pagar
  fatura" só em fatura fechada com pendência (a pagar ou vencida), "Desfazer pagamento" quando está paga.
  Fatura aberta e próximas não têm botão de pagar (ver "Pagar fatura").
- **Compras:** data, descrição (parcela com o selo "i/N"; repasse com "Repasse · Pessoa" na categoria e
  valor em cinza), categoria, valor; total no pé. Clicar abre a edição de hoje (descrição, valor, data,
  categoria, notas; a situação não muda por ali).
- **Por categoria:** barras com valor e % das 5 maiores e "Outros" (`toCategorySlices`); repasses juntos
  como "Repasses"; nota "Repasse aparece na fatura, mas fica fora do resultado do mês."

### Pagar fatura

- Só para fatura **já fechada** com compra pendente (a pagar ou vencida). (Minha chamada.) Hoje dá para
  pagar a aberta e as próximas, mas pagar duas vezes o mesmo ciclo (pagar antes de fechar e depois comprar
  mais) grava dois pagamentos com a mesma descrição, e o "Desfazer" acha o pagamento pela descrição. Pagar
  uma próxima é adiantar parcelas, que não é o caso de uso.
- O mesmo `pay_card_invoice` de hoje, com as compras pendentes do ciclo e o total delas. Formulário: conta
  (a primeira por padrão), data (hoje), valor fixo. Descrição sem mudança (ver "O que não pode
  acontecer"). Um componente só, usado na lista e na aba Faturas.
- **"Já paguei fora do app"** (opção no mesmo formulário; minha chamada): marca as compras pendentes do
  ciclo como pagas, sem lançar pagamento nem mexer em conta. Serve para fatura antiga que foi paga no banco
  e nunca marcada aqui (com a regra nova, ela sobe o limite usado); pagar pelo app tiraria o dinheiro da
  conta de novo. Funciona com um `update` direto nas compras (a RLS já deixa). A fatura fica "Paga", com
  "marcada como paga" no lugar de "paga em dd/mm".
- **Desfazer:** procura o lançamento de pagamento (`is_invoice_payment` e a descrição do ciclo). Achou →
  `undo_card_invoice_payment` de hoje, sem mudança. Não achou (foi "já paguei fora do app") → volta as
  compras do ciclo para pendente com um `update` direto. A mesma busca dá a data do "paga em dd/mm".

### Aba Benefícios

- Topo: "O que este cartão dá, para lembrar na hora de usar." e o botão "Novo benefício".
- **Tipos fixos**, no máximo um bloco de cada por cartão, nesta ordem: **Sala VIP**, **Anuidade**,
  **Pontos**, **Seguros e assistências**, **Outros**.
- Todo bloco tem **linhas livres** "nome → detalhe" (até 20; nome 1–60 caracteres, detalhe até 120) e uma
  **observação** opcional (até 280), mostrada em letra menor no pé.
- **Sala VIP:**
  - campos: programa (texto, ex.: LoungeKey), acessos grátis por ano (0–99, obrigatório), convidados
    grátis por ano (0–99, opcional) e "convidado gasta um acesso meu" (sim/não);
  - mostra "N de M restantes" no ano, com um tracinho por acesso, convidados restantes (quando o
    convidado não gasta acesso), "Renova em 01/01/AAAA" e o último uso (data · lugar);
  - **"Usei um acesso"** abre: data (hoje), lugar (opcional, até 60, ex.: Guarulhos) e convidados (0–20).
    Grava um uso. A contagem é por ano civil;
  - restantes = acessos − usos do ano − (convidados do ano, se o convidado gasta acesso). Pode passar do
    grátis: mostra "0 restantes · N acima do grátis";
  - "Ver usos do ano": a lista, com excluir em cada um, para corrigir engano.
- **Anuidade:** valor (texto livre, ex.: "12× R$ 85,00") e "isenta quando a fatura passa de" (R$,
  opcional). Com esse valor, barra do total da **fatura aberta** (pagas e pendentes) contra o mínimo:
  "Faltam R$ X para não pagar a anuidade deste mês" ou, ao passar, "Isenta nesta fatura" em verde.
  (Comparar com a fatura é minha chamada.)
- **Pontos:** programa (texto), acúmulo (texto, ex.: "2,2 pontos por US$"), validade (texto) e saldo
  (inteiro, opcional), com a data em que foi anotado (gravada sozinha quando o saldo muda).
- **Seguros e assistências** e **Outros:** só linhas e observação.
- "Novo benefício" pergunta o tipo (só os que ainda não existem) e abre o formulário dele. O lápis de cada
  bloco abre o mesmo formulário, com "Excluir" (confirma; leva os usos junto).
- Vazio: estado vazio com "Novo benefício".

## Visão geral

`CartoesPanel` passa a usar a regra nova: o limite muda junto. Saem o aviso "compras de ciclos passados
não pagas" e o quadro "Reconciliação pendente". Quando o cartão tem fatura fechada não paga, o bloco
ganha uma linha "Fatura fechada R$ X · vence dd/mm" com a situação (a pagar ou vencida), levando à tela do
cartão.

## Banco

Migration `supabase/migrations/20261218090000_card_benefits.sql` (o Lucas aplica no SQL Editor):

- `card_benefits`: `id uuid` (padrão `gen_random_uuid()`), `user_id uuid not null default auth.uid()`,
  `card_id uuid not null` → `cards(id) on delete cascade`, `tipo text not null` em (`sala_vip`,
  `anuidade`, `pontos`, `seguros`, `outros`), `dados jsonb not null default '{}'`, `linhas jsonb not null
  default '[]'`, `observacao text` (até 280), `created_at`, `updated_at` (gatilho
  `set_updated_at_timestamp`, que já existe). Único `(card_id, tipo)`. Índice em `card_id`.
- `card_benefit_uses`: `id`, `user_id` (como acima), `benefit_id` → `card_benefits(id) on delete
  cascade`, `usado_em date not null`, `lugar text` (até 60), `convidados int not null default 0` (0–20),
  `created_at`. Índice `(benefit_id, usado_em)`.
- RLS nas duas: `user_id = auth.uid()` para ler, criar, mudar e apagar; ao criar e mudar, o cartão (ou o
  benefício) também tem que ser do usuário. Sem `family_id`.
- `dados` por tipo, validado com zod no app: sala VIP `{programa?, acessosPorAno, convidadosPorAno?,
  convidadoGastaAcesso}`; anuidade `{valor?, isencaoMinimo?}`; pontos `{programa?, acumulo?, validade?,
  saldo?, saldoEm?}`; seguros e outros `{}`. `linhas`: `[{nome, detalhe}]`.
- `notify pgrst, 'reload schema'` no fim.

## Ordem de publicação

1. O Lucas aplica a migration.
2. Merge no `main` com o OK dele (publica na Vercel).

Se o app for antes da migration, só a aba Benefícios mostra "Não foi possível carregar os benefícios".

## Deixado para quem constrói

- Como dividir as telas em componentes (sugestão: `src/modules/financas/components/cartoes/`, como em
  Transações) e as funções puras em `lib/` com testes (ciclos e situação das faturas, limite, contagem da
  sala VIP, progresso da anuidade).
- Celular: as linhas da lista empilham; a faixa de faturas rola de lado; as abas ficam no topo.
- O CLAUDE.md ganha `card_benefits` e `card_benefit_uses` na lista de tabelas.
