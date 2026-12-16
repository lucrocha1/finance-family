# Finanças reorganizada: Visão geral e menu (Fase 0, parte 4)

## Intenção

As telas de Finanças já têm tudo o que o Lucas precisa; o que falta é organização. Na Visão geral, os nove
cards têm quase o mesmo tamanho e nada se destaca, e dois deles repetem números. Esta parte reorganiza a
Visão geral sem tirar informação, tira do menu o que não se usa e separa caixa (DFC) de resultado (DRE),
que hoje se confundem no card "Fluxo do período". As outras telas de Finanças vêm depois, uma por uma, do
mesmo jeito.

Proposta aprovada no Claude Design: https://claude.ai/artifact/AV9ejmtk4cq9ZtoXjjYt1t (números de
exemplo).

## Metas

- Em cima, grande, o que o Lucas quer saber primeiro: saldo atual, saldo previsto para o fim do mês e o
  gráfico do caixa dia a dia, com o que já aconteceu e o que está previsto.
- Cada número aparece uma vez só na tela.
- Caixa (DFC) e resultado (DRE) separados e com nome, para não haver dúvida de qual é qual.
- Menu de Finanças só com o que se usa: sem Importar CSV; "Metas & Orçamento" vira "Orçamento"; as metas
  vão para o espaço Metas.
- Sem o título repetido no topo das telas: o menu já mostra onde se está.

## Não-metas

- Redesenhar as outras telas de Finanças (vêm depois, cada uma com a sua proposta).
- Mudar o que é gravado no banco, ou as regras comuns que outras telas também usam (o caixa projetado, o
  limite usado do cartão). Ler uma coluna ou tabela a mais para montar a tela pode.
- Apagar tabelas do banco (`csv_imports` fica, sem uso).
- Metas pessoais (peso, treino...) e revisões: Fase 9.

## Antimetas (falhou, mesmo que "funcione")

- Alguma informação da Visão geral de hoje sumir sem estar em outro bloco.
- O "Previsto para 31/12" e o fim da linha tracejada do gráfico mostrarem valores diferentes.
- Uma meta ou um aporte do Lucas sumir, ou um aviso de meta abrir a tela de Orçamento.
- Um aviso de orçamento estourado deixar de abrir o Orçamento.

## Abordagens

1. **Proposta no Claude Design, uma tela por vez, depois o código (escolhida pelo Lucas).** Cada tela vira
   um desenho com números de exemplo; ele comenta, aprova, e só então vira código.
2. Refazer direto no código e mostrar no app. Mais rápido por tela, mas cada ajuste de disposição custa
   uma volta de código.
3. Desenhar todas as telas antes de codar qualquer uma. Mais coerente entre telas, mas adia o uso.

## Parte 1: menu de Finanças

- **Importar CSV sai:** a linha do mapa (`navigation.ts`), a rota `/import` e a tela
  `src/modules/financas/pages/ImportCsv.tsx`. Some também do Ctrl+K, que lê o mapa. A tabela
  `csv_imports` fica no banco.
- **"Metas & Orçamento" vira "Orçamento":** mesmo endereço `/goals` (os avisos de orçamento estourado e
  em atenção já apontam para lá), só com a parte de orçamento: some a escolha Orçamento/Metas.
- **Metas vão para o espaço Metas:** a parte de metas da tela de hoje (lista, criar/editar/pausar/excluir,
  aportes) vira o módulo `src/modules/metas/`, na tela "Metas do ano" (`/metas`), que passa de "em breve"
  para pronta. "Revisões" continua em breve. As metas pessoais da Fase 9 entram nessa mesma tela. O
  módulo Metas não importa nada de Finanças (as metas e os aportes não dependem de lá).
- **Avisos de meta:** os de meta atingida, 90% e 50% (`goal_done`, `goal_90`, `goal_50`) foram gravados
  com `/goals`. O app passa a abri-los em `/metas` pelo tipo do aviso (uma regra comum, usada pelo sino e
  pelo aviso que aparece na tela). A rotina `generate-notifications` passa a gravar `/metas` para esses
  tipos. Ela só muda no Supabase quando o Lucas a publicar (o login é dele). Pode ser publicada sozinha,
  logo depois de juntar na `main`: desde a última publicação ela só mudou em comentários, e não depende
  da etapa 2. Até lá, tocar num aviso de meta no celular abre o Orçamento, porque o aviso do celular só
  leva o endereço, sem o tipo; no sino e no aviso da tela já abre Metas.
  A busca do Ctrl+K leva as metas para `/metas`.

## Parte 2: barra de cima

- **Computador:** a barra com o título some. O sino de notificações vai para o menu lateral, ao lado do
  logo (funciona também com o menu recolhido). O título continua na página só para leitor de tela.
- **Celular:** a barra fica, com o botão do menu, o título da tela e o sino. No celular o menu fica
  escondido, então o título não é repetido.
- Chamada minha: o sino no menu lateral, e não na linha de botões de cada tela (como no desenho), porque
  seis das dez telas de Finanças não têm essa linha comum; no menu ele fica num lugar só e não esbarra
  nos botões de cada tela.
- **Conta (chamada minha):** o avatar com o nome, que ficava na barra, vai para o pé do menu lateral,
  abaixo de Configurações, com o mesmo menu: Perfil, Configurações e Sair. Recolhido, só o avatar. No
  celular ele aparece no menu que abre pelo botão. É o único lugar com o "Sair" deste aparelho (as
  Configurações só têm "Sair de todas as sessões").

## Parte 3: Visão geral

De cima para baixo (no celular, na mesma ordem, um bloco por linha):

1. **Linha de controle:** mês (anterior, nome, próximo, "Mês atual") à esquerda; Adicionar, Transferir,
   Agendar e mais ações à direita.
2. **Caixa (DFC)**, o bloco grande, largura toda:
   - **Saldo atual:** soma das contas, com o número de contas.
   - **Previsto para o último dia do mês visto** ("Previsto para 31/12"): o caixa projetado de hoje
     (`computeProjectedCash`). Embaixo, a variação até o fim do mês e quanto entra e quanto sai.
   - **Gráfico do saldo dia a dia:** linha cheia até hoje (o realizado), tracejada de hoje até o fim do
     mês (o previsto), marca "Hoje". Ao passar o dedo ou o mouse num dia: o saldo e o que entrou e saiu
     naquele dia, ou o que vai entrar e sair, com o nome de cada lançamento. Sai a escolha
     Realizado/Projetado.
   - Mês passado: só a linha cheia, sem "Hoje"; o segundo número vira "Saldo em 30/11" (o saldo do fim
     daquele mês). Mês futuro: tudo tracejado, do saldo previsto no começo do mês ao previsto no fim.
3. **Resultado do mês (DRE)**, à esquerda, e **Próximos 7 dias**, à direita:
   - A DRE é uma tabela: Receitas, (−) Despesas e (=) Resultado; colunas Até hoje, Previsto no mês e o
     mês anterior. Embaixo: a variação do resultado contra o mês anterior, as parceladas (quantidade e
     quanto falta pagar) e as recorrentes do mês, e uma linha explicando a regra (compra no cartão conta
     no mês da compra; pagar a fatura não é despesa).
   - Fora do mês atual (chamada minha): a primeira coluna se chama "Realizado", com a mesma regra. Num
     mês futuro, a variação contra o mês anterior não aparece (os dois lados seriam quase zero).
   - Parceladas (chamada minha): quantidade = lançamentos parcelados do mês; "a pagar" = a soma dos que
     ainda não foram pagos. Hoje esse "A pagar" somava, por engano, os compromissos manuais da Agenda.
   - Agenda do mês (chamada minha): os compromissos lançados à mão na Agenda de pagamentos ainda não
     pagos no mês (o "Previsto" de receitas e despesas do Resumo rápido de hoje) ganham uma linha própria
     embaixo da DRE, "Agenda do mês: R$ X a receber · R$ Y a pagar", só quando houver algum. Eles não
     entram na DRE nem no caixa, como hoje (o caixa projetado é comum com Transações).
   - Próximos 7 dias: o antigo "Compromissos da semana", sem mudança de conteúdo.
4. **Por categoria**, à esquerda, e **Cartões**, à direita:
   - Por categoria: Despesas/Receitas; em despesas, Pago/A pagar; em receitas, Recebido/A receber.
     Rosca com as 5 maiores e "Outros", e a lista com valor, porcentagem e uma barra.
   - Cartões: um bloco por cartão, juntando "Gastos por cartão" e "Próximas faturas": cor do cartão,
     valor da fatura (aberta ou fechada), quando fecha e vence (vencimento perto em amarelo), próximas
     faturas, limite usado (barra de uso), disponível, e o aviso de compras de ciclos passados não pagas
     com o "Marcar como pagas". O aviso geral de reconciliação pendente continua quando existir.
   - As regras são as de hoje (chamada minha): a fatura mostrada é a do ciclo aberto, com "Fecha" e
     "Vence"; o limite usado e as compras de ciclos passados vêm da mesma conta da tela Cartões. O
     desenho mostrava uma "Fatura fechada"; isso fica para a tela Cartões (abaixo).
   - **Achado para a tela Cartões, sem mexer agora:** entre o fechamento e o vencimento, a fatura fechada
     conta como "compras de ciclos passados não pagas" (aparece o aviso de reconciliação) e sai do limite
     usado, embora ainda não tenha vencido. A correção muda a regra comum de Cartões, Detalhe da fatura e
     Visão geral, e entra quando a tela Cartões for reorganizada.
5. **Investimentos**, faixa larga: valor atual com a rentabilidade em %, investido, rentabilidade em
   reais e patrimônio (contas + investimentos).

Some da tela: o bloco escuro do saldo bancário, a faixa de três números (saldo atual, caixa projetado,
variação prevista) e os cards Fluxo do período e Resumo rápido; os números deles estão nos blocos acima.

## Regras dos números

- **DFC (o gráfico e o previsto):** é dinheiro nas contas. Compra no cartão não mexe no caixa; o
  pagamento da fatura mexe, no vencimento. Entram também aportes e resgates de investimento e as
  parcelas de dívidas e empréstimos (pagas por mim saem; pagas a mim entram).
- **O fim da linha tracejada é o "Previsto":** o previsto de cada dia sai dos mesmos lançamentos que o
  `computeProjectedCash` soma (pendências fora do cartão de hoje até o fim do mês, faturas que vencem na
  janela, dívidas que vencem na janela), então o último ponto é igual ao número do topo. O que vence hoje
  e ainda não foi pago entra no ponto de hoje da linha tracejada; o que venceu antes de hoje no mês e não
  foi pago também (o caixa projetado já conta essas pendências, e elas ainda vão sair).
- **A linha cheia termina no saldo atual (chamada minha):** o saldo de cada dia passado é o saldo de hoje
  menos o que foi pago depois daquele dia. Um lançamento marcado como pago antes da data dele (a conta
  paga adiantada) já saiu da conta: para o gráfico ele conta como pago hoje. Assim o ponto de hoje é
  sempre o "Saldo atual", e num mês passado o fim da linha é o saldo do fim daquele mês.
- **DRE:** receitas e despesas pela data em que aconteceram; compra no cartão conta pela data da compra;
  pagamento de fatura fica fora; **parcelas de dívidas e empréstimos ficam fora** (decisão do Lucas: só
  no caixa). "Até hoje" = pago ou compra no cartão, com data até hoje (chamada minha: uma parcela do
  cartão com data no fim do mês entra no dia dela, não antes). "Previsto no mês" = tudo do mês, pago e
  pendente, sem as dívidas. Mês anterior = o realizado do mês anterior, pela mesma regra.
- **Dívida já paga também fica fora da DRE (chamada minha, da decisão "só no caixa"):** pagar uma parcela
  cria uma transação paga, sem categoria ("Pagamento de dívida"). A tela lê `debt_payments.transaction_id`
  e deixa essas transações fora da DRE e do "Por categoria" (senão entrariam como "Sem categoria"). No
  caixa elas continuam, porque o dinheiro saiu.
- Diferença que continua como hoje: os compromissos manuais da Agenda aparecem em "Próximos 7 dias", mas
  não na linha tracejada (o caixa projetado nunca os contou).
- A mudança da DRE muda um número que existia: a "Projeção do mês" de hoje soma as dívidas do mês; o
  "Previsto no mês" novo não soma.

## O que fica para quem constrói

- Como montar a série dia a dia (uma função pura em `src/modules/financas/lib/`, com teste que prova que o
  último ponto bate com o `computeProjectedCash`).
- Como quebrar a Visão geral em componentes (a tela tem 1.197 linhas; cada bloco pode virar o seu).
- Como separar o arquivo de Metas & Orçamento sem mudar o que cada parte faz.
- O tooltip do gráfico no celular (toque) e o que mostrar quando um dia não tem lançamentos.

## Como conferir

- Testes: o mapa sem Importar CSV, com Orçamento em Finanças e Metas do ano pronta; a regra dos avisos de
  meta; a série do caixa batendo com o previsto; a DRE sem as dívidas.
- No app (dados reais, sem salvar nada): a Visão geral abre com os blocos na ordem acima, no mês atual, num
  mês passado e num futuro, em tela larga e no celular; o previsto do topo é o fim da linha; Orçamento e
  Metas do ano abrem com os dados de antes.
- `npm run build`, `npm run lint` (sem erro novo) e a prévia da Vercel.
