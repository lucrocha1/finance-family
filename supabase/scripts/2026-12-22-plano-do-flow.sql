-- O plano do Flow dentro do Flow, segunda parte (22/12/2026). NÃO é migration: só grava dados.
--
-- Como usar: colar INTEIRO no SQL Editor do Supabase e rodar. No fim aparece uma tabela com os entregáveis
-- do projeto Flow e quantas tarefas cada um tem.
--
-- 1. Acrescenta ao projeto "Flow" 4 entregáveis (Segurança, Banco de dados, Otimização, Qualidade) e as
--    tarefas que faltavam nos 13 que já existem, com o MCP detalhado.
-- 2. Marca como feitas 9 tarefas do primeiro plano que já foram publicadas (a lista "prontas", abaixo).
--
-- Não apaga nada, não muda nome, prazo, ordem nem prioridade do que já está lá, e não recria tarefa do primeiro
-- plano que você tenha apagado. Rodar de novo não duplica: compara pelo nome, sem diferenciar maiúscula.
-- É tudo ou nada: sem o projeto Flow, ou com mais de um, dá erro e nada muda.
begin;

do $$
declare
  v_user uuid;
  v_proj uuid;
  v_projetos int;
  v_ent uuid;
  v_task uuid;
  v_ordem int := 0;
  v_pos_item int;
  e jsonb;
  t jsonb;
  c jsonb;
  prontas text[] := array[
    'Dívidas & Empréstimos',
    'Agenda de pagamentos',
    'Orçamento',
    'Relatórios',
    'Ferramentas',
    'Tirar o "(Membro)" da tela de Dívidas',
    'Aviso de erro ao pagar fatura com texto do banco',
    'Notas',
    'Aprendizado'
  ];
  plano jsonb := $plano$
[
  {"nome": "Segurança", "tarefas": [
    {"titulo": "Fechar as funções de avisos e de recorrências", "prioridade": "alta", "descricao": "generate-notifications e generate-recurrences rodam com acesso total ao banco e não conferem quem chamou: basta a chave pública do app.", "checklist": ["Aceitar só o agendamento (com um segredo) ou o app logado", "Guardar o segredo no Supabase e atualizar os dois agendamentos", "Republicar as duas funções", "Conferir: sem o segredo e sem login, a resposta é 401"]},
    {"titulo": "Limpar os dados guardados no aparelho ao sair", "prioridade": "alta", "descricao": "O app instalado guarda até 24 horas de respostas do banco (cache supabase-api, em src/sw.ts), e o Sair não apaga.", "checklist": ["Apagar o cache no Sair e no Sair de todos os aparelhos", "Decidir o que fazer com os rascunhos de notas guardados no aparelho", "Conferir no computador e no iPhone"]},
    {"titulo": "Atualizar as bibliotecas com falha de segurança conhecida", "prioridade": "alta", "descricao": "Em 22/12/2026 o npm audit apontou 6 falhas altas, em react-router, lodash, ws e zod.", "checklist": ["Aplicar as correções que não quebram nada (npm audit fix)", "Avaliar o zod 4, que muda o jeito de usar", "Rodar os testes e conferir o app"]},
    {"titulo": "Revisar as permissões das funções do banco", "prioridade": "media", "descricao": "Mais de 30 funções rodam com poder de dono do banco (security definer). As novas já são fechadas para quem não está logado; as antigas, não.", "checklist": ["Tirar o acesso de quem não está logado das funções antigas", "Conferir que cada uma só mexe nos dados de quem chamou", "Fixar o search_path em set_updated_at_timestamp e next_recurrence_date", "Resolver o que o painel do Supabase apontar em Advisors > Security"]},
    {"titulo": "Teste que prova o isolamento de todas as tabelas", "prioridade": "media", "descricao": "Num Postgres de teste, com dois usuários: um nunca lê nem muda nada do outro.", "checklist": ["Todas as tabelas", "Os arquivos do Conhecimento", "Falhar quando nascer uma tabela sem RLS"]},
    {"titulo": "Verificação em duas etapas no login", "prioridade": "media", "descricao": "Um código do aplicativo autenticador, além da senha.", "checklist": ["Ativar em Configurações, com o QR code", "Pedir o código ao entrar", "Um jeito de voltar a entrar se perder o celular"]},
    {"titulo": "Cabeçalhos de segurança do site", "prioridade": "media", "descricao": "O vercel.json hoje só redireciona as rotas.", "checklist": ["Impedir que o app abra dentro de outro site", "Limitar de onde vêm scripts, imagens e conexões (CSP)", "Conferir login, avisos, imagens e o app instalado"]},
    {"titulo": "Revisar chaves e acessos das contas", "prioridade": "media", "descricao": "Supabase, Vercel e GitHub do Flow.", "checklist": ["Duas etapas ligadas nas três contas", "Apagar os tokens que não são mais usados", "Guardar as chaves no gerenciador de senhas"]}
  ]},
  {"nome": "Banco de dados", "tarefas": [
    {"titulo": "Deixar as migrations iguais ao banco de verdade", "prioridade": "alta", "descricao": "O banco real é diferente do que o repositório descreve, e isso já causou erro ao criar meta e ao gravar na Agenda.", "checklist": ["Tirar uma foto do banco real: tabelas, colunas, funções, políticas e índices", "Listar as diferenças", "Gravar uma migration de base que recria tudo do zero", "Testar a base num Postgres vazio"]},
    {"titulo": "Cópia de segurança automática", "prioridade": "alta", "descricao": "Uma cópia fora do Supabase, para não depender de um lugar só.", "checklist": ["Cópia semanal do banco num lugar privado", "Os arquivos do Conhecimento também", "Restaurar uma vez, para provar que funciona"]},
    {"titulo": "Índices para as consultas mais usadas", "prioridade": "media", "descricao": "Nas migrations não há índice de transações por usuário e data, que quase toda tela de Finanças usa.", "checklist": ["Conferir os índices que existem no banco real", "Medir as consultas de Transações, Visão geral e Relatórios", "Criar só os que fizerem diferença"]},
    {"titulo": "Regras de acesso (RLS) mais rápidas", "prioridade": "media", "descricao": "Trocar auth.uid() por (select auth.uid()) nas políticas: a conta é feita uma vez por consulta, e não uma vez por linha.", "checklist": ["Uma migration para todas as tabelas", "O teste de isolamento continua passando"]},
    {"titulo": "Gerar os tipos do banco para o código", "prioridade": "media", "descricao": "O cliente do Supabase não conhece as tabelas, então um nome de coluna errado só aparece com o app rodando.", "checklist": ["Gerar o arquivo de tipos", "Usar no cliente do Supabase", "Corrigir os erros que aparecerem"]},
    {"titulo": "Tirar tabelas e funções sem uso", "prioridade": "baixa", "descricao": "Além da etapa 2 da família (entregável Base do app).", "checklist": ["csv_imports", "As 4 funções de transação ligada a outro membro, com as colunas linked_user_id e linked_pair_id"]},
    {"titulo": "Apagar a cópia das finanças antigas", "prioridade": "baixa", "descricao": "O esquema backup_financas_20261222 guarda tudo o que foi zerado em 22/12/2026. Só quando tiver certeza de que não vai precisar: não tem volta.", "checklist": []},
    {"titulo": "Limpar arquivos soltos do Conhecimento", "prioridade": "baixa", "descricao": "Conferir se imagens que saíram do texto continuam ocupando espaço.", "checklist": ["Achar os arquivos que nenhuma nota usa", "Apagar os que passaram de 30 dias"]}
  ]},
  {"nome": "Otimização", "tarefas": [
    {"titulo": "Abrir o app mais rápido", "prioridade": "alta", "descricao": "O primeiro carregamento traz 1,8 MB de código, com quase todas as telas juntas. Só as do Conhecimento carregam sob demanda. Alvo: menos da metade.", "checklist": ["Medir o tempo de abertura hoje, no iPhone e no computador", "Carregar cada tela só quando abrir", "Separar as bibliotecas pesadas, como a de gráficos", "Medir de novo"]},
    {"titulo": "Avisar quando há versão nova do app", "prioridade": "media", "descricao": "Logo depois de publicar, o app instalado ainda abre a versão antiga, e uma tela nova pode dar 404 até recarregar.", "checklist": ["Aviso de versão nova com o botão Atualizar", "Testar no iPhone com o app instalado"]},
    {"titulo": "Não reler tudo a cada troca de tela", "prioridade": "media", "descricao": "Cada tela busca os dados do zero. Guardar o que já foi lido e atualizar por trás.", "checklist": ["Escolher como fazer (React Query ou algo próprio)", "Começar por Visão geral, Transações e Tarefas", "Conferir que uma gravação aparece na hora nas outras telas"]},
    {"titulo": "Medir as telas mais lentas com dados de verdade", "prioridade": "media", "descricao": "Medir antes de mexer: Visão geral, Transações, Relatórios e Grafo.", "checklist": ["Tempo de cada tela com um ano de lançamentos", "Corrigir as que passarem de 1 segundo"]}
  ]},
  {"nome": "Qualidade", "tarefas": [
    {"titulo": "Conferência automática a cada envio", "prioridade": "alta", "descricao": "Hoje os testes só rodam quando alguém lembra, e o build não confere os tipos.", "checklist": ["Testes, tipos, lint e build no GitHub a cada envio", "Só publicar se passar"]},
    {"titulo": "Saber quando o app quebra", "prioridade": "media", "descricao": "Registrar os erros de quem está usando, sem valores nem textos pessoais.", "checklist": ["Escolher a ferramenta", "Erros do app e das funções do servidor", "Aviso quando aparecer um erro novo"]},
    {"titulo": "Testes dos caminhos principais no navegador", "prioridade": "media", "descricao": "O que os testes de hoje não pegam: clicar de verdade nas telas.", "checklist": ["Entrar no app", "Lançar um gasto e pagar uma fatura", "Criar e concluir uma tarefa", "Escrever uma nota"]},
    {"titulo": "Dividir as telas gigantes", "prioridade": "media", "descricao": "Transações tem 1.407 linhas, Configurações 955 e Metas 673.", "checklist": ["Transações", "Configurações", "Metas"]},
    {"titulo": "Testes mais rápidos e estáveis", "prioridade": "baixa", "descricao": "Com o computador ocupado, a bateria inteira passa do limite de 5 segundos por teste.", "checklist": []},
    {"titulo": "Ligar o modo estrito do TypeScript", "prioridade": "baixa", "descricao": "Está desligado (tsconfig.app.json). Fazer um módulo por vez, depois dos tipos do banco.", "checklist": ["Compartilhado", "Tarefas e Hábitos", "Conhecimento", "Finanças e Metas"]},
    {"titulo": "Subir as versões principais das bibliotecas", "prioridade": "baixa", "descricao": "React, React Router, Vite e Recharts, uma de cada vez.", "checklist": ["React Router", "Vite", "React", "Recharts"]},
    {"titulo": "Passada de celular e acessibilidade nas telas", "prioridade": "baixa", "descricao": null, "checklist": ["Todas as telas no iPhone", "Teclado e leitor de tela", "Contraste dos textos apagados"]},
    {"titulo": "Trocar o AGENTS.md antigo", "prioridade": "baixa", "descricao": "Ainda descreve o Finance Family, com família e as cores antigas. Outras ferramentas de IA leem esse arquivo.", "checklist": []}
  ]},
  {"nome": "MCP", "tarefas": [
    {"titulo": "Servidor MCP do Flow: login e permissões", "prioridade": "alta", "descricao": "Vem antes das outras tarefas do MCP. É a base que liga o Claude ao Flow, no computador e no celular.", "checklist": ["Decidir onde roda: função do Supabase ou Vercel", "Login só com a sua conta, sem a chave de acesso total", "Toda leitura e gravação passa pelas mesmas regras de acesso do app", "Marcar o que é só leitura e o que grava", "Conectar no Claude e testar no iPhone"]},
    {"titulo": "O que o Claude não alcança", "prioridade": "alta", "descricao": "Decidir antes de publicar o servidor, e segurar com teste.", "checklist": ["Documentos e logins ficam fora", "Finanças só para consulta, no começo", "Apagar sempre pede confirmação", "Registro do que foi gravado pelo Claude"]},
    {"titulo": "Projetos e entregáveis pelo Claude", "prioridade": "media", "descricao": "Ler e atualizar este plano direto pela conversa, sem SQL.", "checklist": ["Ler projeto, entregáveis e tarefas", "Criar e mudar entregável, tarefa e checklist"]},
    {"titulo": "Conhecimento pelo Claude", "prioridade": "media", "descricao": "Usa a busca e a função de renomear que já existem no banco.", "checklist": ["Buscar e ler notas", "Criar nota e acrescentar texto", "Guardar uma frase ou um livro"]},
    {"titulo": "Esportes e métricas pelo Claude", "prioridade": "media", "descricao": "\"Hoje treinei jiu-jitsu e fiquei na dieta.\" Depende das telas de Esportes e de Métricas.", "checklist": []},
    {"titulo": "Agenda, metas e coleções pelo Claude", "prioridade": "baixa", "descricao": "Entram junto com cada módulo.", "checklist": ["Agenda", "Metas", "Coleções"]},
    {"titulo": "Widget do iPhone: tarefas e hábitos do dia", "prioridade": "baixa", "descricao": "Feito pelo Claude, usando o MCP do Flow. Finanças fica fora: os widgets do Claude não aceitam conector de dinheiro.", "checklist": ["Tarefas de hoje, com o botão Concluir", "Hábitos do dia"]}
  ]},
  {"nome": "Finanças", "tarefas": [
    {"titulo": "Acertos menores de Dívidas", "prioridade": "baixa", "descricao": "Ficaram da revisão da tela.", "checklist": ["Número da parcela quando o valor muda", "Desfazer pagamentos fora de ordem", "Centavos que viram juros ao renegociar", "Data de início no futuro na dívida nova", "\"Tabela Price\" na dívida renegociada"]},
    {"titulo": "Acertos menores de Ferramentas", "prioridade": "baixa", "descricao": "Ficaram da revisão da tela.", "checklist": ["A linha da meta some quando passa do gráfico", "Meta exata com taxa 0 sai um mês depois", "O aviso \"sua carteira hoje\" continua depois de editar", "Aparece \"−0,0%\""]}
  ]},
  {"nome": "Inbox", "tarefas": [
    {"titulo": "Captura rápida no computador e no iPhone", "prioridade": "media", "descricao": null, "checklist": ["Atalho de teclado que abre de qualquer tela", "Um toque no iPhone, pelo app Atalhos", "Texto, link e foto"]},
    {"titulo": "Organizar o Inbox", "prioridade": "media", "descricao": null, "checklist": ["Virar tarefa, nota ou item de coleção em um toque", "Guardar para depois ou apagar", "Quantos faltam organizar"]}
  ]},
  {"nome": "Esportes", "tarefas": [
    {"titulo": "Banco de dados de Esportes", "prioridade": "media", "descricao": "Vem antes das telas: as quatro usam os mesmos dados.", "checklist": ["Treinos, exercícios e cargas", "Treinos e graduação do jiu-jitsu", "Peso, % de gordura e medidas"]},
    {"titulo": "Registrar o treino durante o treino", "prioridade": "media", "descricao": "Pelo celular, com uma mão e poucos toques.", "checklist": ["Repetir o treino anterior, com a última carga", "Funcionar com internet ruim"]}
  ]},
  {"nome": "Métricas", "tarefas": [
    {"titulo": "Decidir quais métricas do dia entram", "prioridade": "media", "descricao": "Além de trabalho, estudo, meditação e dieta. Menos é melhor: só o que você vai mesmo registrar.", "checklist": []}
  ]},
  {"nome": "Conhecimento", "tarefas": [
    {"titulo": "Conferir Notas, Grafo e Aprendizado no uso real", "prioridade": "media", "descricao": "O que os testes não pegam.", "checklist": ["Arrastar blocos no editor", "Grafo com muitas páginas", "Safari e iPhone"]},
    {"titulo": "Trazer o Estudos do Notion", "prioridade": "baixa", "descricao": "Por último, como combinado: depois de Livros, Frases, Diário e FEA USP.", "checklist": ["Conteúdos com capa, área e fonte", "As anotações de cada um", "As imagens"]}
  ]},
  {"nome": "Agenda", "tarefas": [
    {"titulo": "Decidir como o Google Agenda conversa com o Flow", "prioridade": "media", "descricao": "Só mostrar o que está no Google, ou também gravar lá. É a decisão que muda o tamanho da integração.", "checklist": []},
    {"titulo": "Compromissos próprios do Flow", "prioridade": "media", "descricao": null, "checklist": ["Criar, repetir e mover compromisso", "Aviso antes da hora"]}
  ]},
  {"nome": "Coleções", "tarefas": [
    {"titulo": "O motor das coleções", "prioridade": "media", "descricao": "Um só para as cinco telas, em vez de cinco sistemas. Vem antes delas.", "checklist": ["Itens com capa, situação, nota e campos próprios", "Ver em galeria, lista e quadro", "Ligar um item a uma nota, tarefa ou meta"]}
  ]},
  {"nome": "Vida", "tarefas": [
    {"titulo": "Lugar privado para os documentos escaneados", "prioridade": "media", "descricao": "Vem antes da tela Documentos. O Claude não alcança esses arquivos.", "checklist": ["Armazenamento privado, com link que expira", "Teste de que só você abre"]},
    {"titulo": "Avisos de vencimento e aniversário", "prioridade": "baixa", "descricao": "Documentos, vacinas, manutenção da casa e aniversários.", "checklist": []}
  ]},
  {"nome": "Tarefas & Projetos", "tarefas": [
    {"titulo": "Avisos de tarefas e hábitos", "prioridade": "media", "descricao": "Hoje os avisos do app são só de Finanças e metas.", "checklist": ["Tarefas de hoje e atrasadas", "Hábito que ainda falta no fim do dia", "Ligar e desligar em Configurações"]},
    {"titulo": "Testar o sino da Meditar com o iPhone no silencioso", "prioridade": "baixa", "descricao": "Só dá para conferir no aparelho.", "checklist": []}
  ]},
  {"nome": "Base do app", "tarefas": [
    {"titulo": "Ctrl+K acha tarefas, projetos e notas", "prioridade": "media", "descricao": "Além das telas, a busca hoje só procura em Finanças e nas metas.", "checklist": ["Tarefas e projetos", "Notas e conteúdos do Aprendizado", "Hábitos"]},
    {"titulo": "Ligar itens de módulos diferentes", "prioridade": "baixa", "descricao": "Uma nota cita um livro, um projeto gera um gasto, um item da wishlist vira meta.", "checklist": ["Desenho de como a ligação fica no banco", "Mostrar as ligações na tela de cada item"]}
  ]}
]
$plano$::jsonb;
begin
  -- O projeto Flow do primeiro plano. O dono dele é o dono do plano.
  select count(*) into v_projetos from public.projects where lower(btrim(name)) = 'flow';
  if v_projetos <> 1 then
    raise exception 'Esperava um projeto chamado Flow e achei %. Nada mudou.', v_projetos;
  end if;
  select id, user_id into v_proj, v_user from public.projects where lower(btrim(name)) = 'flow';

  -- 1. Entregáveis e tarefas que faltam.
  for e in select * from jsonb_array_elements(plano) loop
    v_ent := null;
    select id into v_ent from public.deliverables
     where project_id = v_proj and lower(btrim(name)) = lower(e->>'nome')
     order by created_at limit 1;
    if v_ent is null then
      insert into public.deliverables (user_id, project_id, name, position)
      values (v_user, v_proj, e->>'nome',
              (select coalesce(max(position) + 1, 0) from public.deliverables where project_id = v_proj))
      returning id into v_ent;
    end if;

    for t in select * from jsonb_array_elements(e->'tarefas') loop
      v_ordem := v_ordem + 1;
      if exists (select 1 from public.tasks
                  where project_id = v_proj and lower(btrim(title)) = lower(t->>'titulo')) then
        continue;
      end if;
      -- created_at em ordem, para as tarefas aparecerem na sequência do plano.
      insert into public.tasks (user_id, title, description, priority, project_id, deliverable_id, created_at)
      values (v_user, t->>'titulo', t->>'descricao', t->>'prioridade', v_proj, v_ent,
              now() + make_interval(secs => v_ordem * 0.001))
      returning id into v_task;

      v_pos_item := 0;
      for c in select * from jsonb_array_elements(t->'checklist') loop
        insert into public.task_checklist_items (user_id, task_id, content, position)
        values (v_user, v_task, c #>> '{}', v_pos_item);
        v_pos_item := v_pos_item + 1;
      end loop;
    end loop;
  end loop;

  -- 2. O que já foi publicado. Só mexe em tarefa ainda aberta e que não se repete.
  for v_task in
    update public.tasks set status = 'feito'
     where project_id = v_proj and title = any (prontas)
       and status in ('a_fazer', 'fazendo') and repeat_every is null
    returning id
  loop
    update public.task_checklist_items set done = true where task_id = v_task and not done;
  end loop;
end $$;

commit;

select d.name as entregavel,
       count(t.id) filter (where t.status in ('a_fazer', 'fazendo')) as abertas,
       count(t.id) filter (where t.status in ('a_fazer', 'fazendo') and t.priority = 'alta') as prioridade_alta,
       count(t.id) filter (where t.status = 'feito') as feitas
  from public.projects p
  join public.deliverables d on d.project_id = p.id
  left join public.tasks t on t.deliverable_id = d.id
 where lower(btrim(p.name)) = 'flow'
 group by d.id, d.name, d.position
 order by d.position;
