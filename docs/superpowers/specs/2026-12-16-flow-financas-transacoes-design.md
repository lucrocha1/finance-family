# Finanças reorganizada: Transações (Fase 0, parte 4)

## Intenção

A tela de Transações já tem tudo o que o Lucas usa: a lista do mês, os filtros, os totais, as
planejadas e o formulário. O que falta é organização: quatro cards soltos para os totais, filtros
espalhados, e um formulário longo em que Repetir e Parcelar são dois interruptores que se excluem. Esta
parte reorganiza a tela sem tirar informação, do mesmo jeito que foi feito com a Visão geral.

Proposta aprovada no Claude Design (página "Transações"): https://claude.ai/artifact/AV9ejmtk4cq9ZtoXjjYt1t
(números de exemplo). O Lucas pediu para enxugar a primeira versão, manter a tabela como a de hoje e
deixar o Resultado do mês com menos detalhe; aprovou a versão enxuta em 16/12.

## Metas

- Resumo do mês numa faixa só, com quatro números: Receitas, Despesas, Resultado do mês e Saldo previsto
  no fim do mês.
- Filtros numa linha, sem painel: mês, tipo e os menus Situação, Categoria, Conta e Cartão.
- A tabela de hoje (Data, Descrição, Categoria, Valor, Conta, Ações), com as cores do design system.
- Planejadas com o resumo num painel só e a mesma tabela de hoje.
- Formulário de transação na ordem da proposta: tipo, valor, descrição, categoria e data, de onde sai o
  dinheiro, situação e "Quando" (Uma vez, Repete, Parcelado).
- O "Resultado do mês" desta tela usa a mesma regra da Visão geral.

## Não-metas

- O botão "Novo repasse" (gasto pago pela mãe ou pelo pai): tem o seu próprio desenho, em conversa.
- Mudar o banco ou o que se grava: o formulário grava as mesmas colunas, do mesmo jeito.
- Mudar as regras comuns (caixa projetado, ciclo do cartão, recorrências).
- Busca por descrição: saiu da proposta enxuta.

## Antimetas (falhou, mesmo que "funcione")

- Alguma ação de hoje sumir: exportar CSV, os cinco filtros, marcar como paga, editar, excluir (com as
  escolhas de parcela e de recorrência), editar todas as parcelas ou ocorrências, encerrar recorrência,
  e nas planejadas: agendar, editar, excluir, filtrar e ordenar.
- Sem filtro nenhum, o Resultado do mês desta tela diferir do "Previsto no mês" da Visão geral.
- Uma compra no cartão ganhar o botão de marcar como paga.
- Uma compra parcelada ou recorrente gravar diferente de hoje (valor de cada parcela, datas, status).

## Abordagens

1. **Reescrever a tela no mesmo arquivo, com a tabela, os filtros e o resumo em componentes do módulo
   (escolhida, chamada minha).** A lógica de salvar e excluir fica onde está; a divisão das parcelas e os
   textos de ajuda viram funções testadas em `lib/`.
2. Só trocar classes no arquivo de hoje. Menos mudança, mas o arquivo segue com 1.400 linhas e nada fica
   testado.
3. Separar também o formulário num componente. Mais limpo, mas mexe no estado de salvar, que hoje funciona;
   fica para quando o "Novo repasse" exigir.

## Lista

- **Topo:** abas Transações e Planejadas (com o número de planejadas, sem parênteses) e, à direita,
  "Exportar CSV" e "Nova transação" (botão branco). Em Planejadas: "Despesa planejada" e "Receita
  planejada".
- **Filtros, numa linha sem painel:** o mês com as setas; o tipo em pílulas (Todos, Receitas, Despesas,
  Transferências); e quatro menus. O menu mostra o nome do filtro quando está em "todas" e o valor
  escolhido quando não está. Situação: Todas, Pago, Pendente, Atrasado. Categoria e Conta: Todas e a
  lista. Cartão: Todos, Sem cartão e a lista.
- **Resumo:** um painel com quatro números separados por linhas finas, sem selos nem notas:
  - Receitas (verde) e Despesas (vermelho);
  - Resultado do mês (verde se positivo, vermelho se negativo);
  - Saldo previsto em DD/MM (o fim do mês visto), com "hoje R$ X" embaixo.
- **Tabela:** Data (DD/MM), Descrição, Categoria, Valor, Conta, Ações.
  - Descrição: o nome; numa parcela, "(3/10)" apagado logo depois; o selo "Recorrente" cinza, com borda.
  - Categoria: bolinha cinza e o nome; "Sem categoria" apagado; pagamento de fatura com o ícone de cartão.
  - Valor: o selo "Pendente" (amarelo) ou "Atrasado" (vermelho) antes; receita em verde com "+", despesa
    em vermelho com "−"; pagamento de fatura, transferência e aporte em cinza claro, sem sinal.
  - Conta: o ícone e o nome do cartão, ou o nome da conta.
  - Ações, ao passar o mouse ou com o foco: marcar como paga (só pendente que não seja compra no
    cartão), editar e excluir. No aporte, o selo "Investimento" sempre visível, que leva a Investimentos.
  - Clicar na linha abre a edição (no aporte, Investimentos), como hoje.
- **Rodapé:** "Mostrando 1–20 de 86", Anterior e Próxima. 20 por página, como hoje.

## Planejadas

- Uma linha de texto no lugar da caixa azul: "O que você quer comprar ou receber um dia, ainda sem data.
  Não entra na Visão geral, no caixa previsto, na Agenda nem nos avisos. Quando tiver data, use Agendar:
  vira um lançamento pendente."
- Resumo num painel só: Despesas planejadas, Receitas planejadas, Saldo planejado e Próximo alvo; embaixo,
  a barra por prioridade (Alta vermelha, Média amarela, Baixa cinza).
- Tabela num painel, com as pílulas Todas, Despesas, Receitas e o menu de ordenar em cima. Colunas como
  hoje: Descrição, Tipo, Valor, Data alvo, Prioridade (com a bolinha da cor), Ações (Agendar, editar,
  excluir).

## Formulário (Nova transação e Editar transação)

- Tipo em pílulas: Despesa, Receita, Transferência (esta só com duas contas ou mais, como hoje). Na
  edição o tipo não muda.
- Valor grande, com R$. Em compra parcelada é o total, como hoje, e embaixo aparece "10× de R$ 120,00 · a
  primeira em dez/2026, a última em set/2027".
- Descrição; Categoria e Data lado a lado (na transferência, só Data e, embaixo, De e Para).
- Despesa: "Pagar com" Conta ou Cartão e o menu da conta ou do cartão. Receita: Conta.
- Situação: na compra no cartão, a nota "Na fatura. Compra no cartão é paga junto com a fatura do <cartão>";
  nos outros, Pago e A pagar (Recebido e A receber; na transferência, Feita e Pendente). Data futura
  trava em pendente, com a nota de hoje.
- "Quando", só ao criar receita ou despesa: Uma vez, Repete, Parcelado (Parcelado só em despesa).
  - Repete: a frequência (Mensal, Semanal, Anual) e "Cria as próximas sozinho, todo dia 16, até você
    encerrar" (semanal: "toda semana"; anual: "todo ano em 16/12").
  - Parcelado: o número de parcelas (2 a 48) e "De 2 a 48. Cada parcela cai no mesmo dia dos meses
    seguintes."
- Na edição continuam, logo abaixo do tipo: "Parcela i de N" com "Editar todas as parcelas?";
  "Editar todas as ocorrências?" e "Encerrar recorrência"; a nota da transferência.
- Tags, Notas; embaixo, Excluir (na edição) à esquerda, Cancelar e Salvar à direita.

## Chamadas minhas (para o Lucas conferir)

- **Resultado do mês com a regra da Visão geral:** fora o pagamento de fatura (como hoje) e também os
  pagamentos e recebimentos de dívida, que a Visão geral já deixa fora. Hoje esta tela os contava. O
  resultado segue os filtros, como os totais de hoje; sem filtro, bate com o "Previsto no mês" da Visão
  geral.
- **Mês passado:** "previsto" não cabe, então o quarto número vira "Saldo atual" (o de hoje).
- **Cinza claro para transferência, fatura e aporte:** hoje saem em ciano, que no design system é a cor
  de dado.
- **"(3/10)" uma vez só:** a descrição gravada já termina com "(3/10)" e a tabela de hoje acrescentava de
  novo; a tela tira o final da descrição e mostra o número apagado.
- **Parcelas que não dividem exato** (R$ 100,00 em 3): a nota diz "3× de cerca de R$ 33,33"; a divisão
  gravada é a de hoje (R$ 33,34, 33,33, 33,33).
- A divisão das parcelas sai do formulário para `lib/` sem mudar o resultado, para ser testada.

## O que fica para quem constrói

- Componentes da lista em `src/modules/financas/components/transacoes/`; as regras novas em
  `src/modules/financas/lib/`.
- Cores só pelos tokens (o teste de cores barra hex e paletas); pílulas pelo `SegmentedControl`.
