# Vida · Documentos — desenho

Fase 8 (Vida), segunda tela. Mockup aprovado pelo Lucas em 25/12/2026 ("pode seguir, com tudo no mesmo cofre dos
logins"): artefato "Flow · Documentos" (https://claude.ai/artifact/GyS898YcgVTgo3zjqxvUui), com a tela no computador
(cofre aberto e trancado), a lista e o documento aberto no celular, Novo documento e Já renovei.

Parte do desenho dos Logins (`2026-12-24-flow-vida-logins-design.md`), citado aqui como **[L]**. O que não está dito aqui
sobre cofre, trancar, copiar e conexão que cai segue o de lá.

## Por quê

O Lucas escolheu Documentos como a próxima tela de Vida logo depois de os Logins irem ao ar. O roteiro pede "documentos com
vencimento"; o plano dele no Flow pede "avisos de vencimento". São duas perguntas: **o que vai vencer?** e **onde está, o
original e a cópia?** Foto de CNH e de passaporte serve para golpe tanto quanto uma senha, por isso ele quis tudo no cofre
que já existe, em vez do armazenamento privado sem cifra do plano antigo.

## Objetivos

1. Ver de relance o que venceu e o que vence logo, **com o cofre trancado**.
2. Ser avisado antes, com a antecedência certa para cada documento.
3. Guardar as cópias (foto ou PDF) e mandar uma em poucos toques quando alguém pede.
4. Quem tiver o banco e o armazenamento inteiros na mão não lê número, arquivos nem notas.
5. Registrar a renovação sem cadastrar de novo.

## Fora do escopo

- Ler a foto e preencher os campos (OCR), assinar, juntar ou editar PDF, girar ou recortar foto.
- Histórico das versões antigas de um documento. Abrir sem internet.
- Documentos de outras pessoas como cadastro à parte: "Passaporte da mãe" é só um nome.
- Criar tarefa ou compromisso a partir do vencimento. Achar um documento pelo Ctrl+K (ele acha a tela).
- Avisos de vacina, manutenção e aniversário: cada um vem com a sua tela.

## O que não pode acontecer

- **Os Logins pararem de abrir.** Já pode haver senhas de verdade lá: nada muda em `vaults`, em `logins` nem no formato
  `flow-cofre/v1` deles, e os testes dos Logins continuam passando com as mesmas verificações.
- **Um arquivo se perder numa troca:** o antigo só é apagado depois de o banco confirmar o documento com o novo, e o novo só entra
  no lugar dele depois de provar que abre.
- **Uma limpeza apagar o que não devia:** só se apaga o que o banco registrou como retirado, com duas exceções ditas em "Gravar,
  trocar e apagar". Na dúvida, fica um arquivo sobrando, nunca faltando.
- Número, nota, nome de arquivo ou conteúdo de arquivo sair do aparelho sem cifra: nem para o banco, o armazenamento, um
  toast, o `console`, o endereço, o cache ou o armazenamento do aparelho. A exceção é o arquivo que ele mesmo manda baixar
  ou compartilhar.
- Uma foto sair com o lugar onde foi tirada.
- "Apagar o cofre" levar documentos sem dizer que leva.
- Um documento ou arquivo que não abre derrubar a tela.
- Documento real dele em teste, exemplo, commit ou mockup.

## Jeitos considerados

1. **No mesmo cofre dos Logins, com cada arquivo cifrado inteiro no aparelho (escolhido pelo Lucas).** Uma senha só. Custo:
   pede a senha do cofre para abrir um arquivo, e sem a senha e sem o código os arquivos se perdem.
2. **Armazenamento privado, sem cifra** (o plano antigo). Abre direto, mas quem entra na conta do Flow ou no Supabase vê tudo.
3. **Um segundo cofre só de documentos.** Separa os riscos, mas são duas senhas e dois códigos para o mesmo nível de cuidado.

## Decisões do Lucas

- As telas do mockup. Número, arquivos e notas no mesmo cofre dos Logins.
- À vista, com o cofre trancado: nome, tipo, vencimento e onde está o original.
- "Vence em breve" são 90 dias. Avisos no sino e no celular, com a antecedência escolhida em cada documento; o passaporte já
  vem com 8 meses.
- "Apagar o cofre" passa a apagar os documentos também, avisando.

## O que cada documento guarda

| Campo | Onde fica | Regra |
|---|---|---|
| Tipo | à vista | Identidade, CNH, Passaporte, Seguro, Contrato, Certidão, Outro |
| Nome | à vista | obrigatório, até 80. Nasce com o nome do tipo (menos em Outro) e acompanha a troca do tipo até ele digitar |
| Vencimento | à vista | uma data, ou "Este documento não vence" |
| Avisar antes | à vista | nenhum, um ou mais de: 30 dias, 60 dias, 90 dias, 8 meses (de calendário). No dia, sempre |
| Onde está o original | à vista | opcional, até 120 |
| Número | cifrado | opcional, até 80 |
| Emissão | cifrado | opcional, data que não é futura |
| Notas | cifrado | opcional, até 2.000 |
| Arquivos | cifrado | até 10 por documento |

Sugestões ao escolher o tipo (só enquanto ele não mexeu nesses campos): Passaporte, 8 meses e 60 dias; CNH e Identidade, 60 e
30; Contrato, 90 e 30; Seguro e Outro, 30; Certidão já vem com "não vence".

## A cifra (`lib/cofre.ts`)

A chave é a do cofre, a mesma dos Logins. Dois usos novos, cada um com o seu dado vinculado, então nada de um lugar abre em outro:

- **O documento:** como o login em [L]: JSON com espaços até múltiplo de 64 bytes, até 8.192 bytes, IV novo a cada gravação,
  dado vinculado `flow-cofre/v1|documento|<cofre>|<documento>|<versão>`:

  ```
  { v: 1, numero, emissao, notas, arquivos: [{ id, nome, tipo, tamanho }] }
  ```

  `tipo` é `image/jpeg` ou `application/pdf`; `tamanho` são os bytes antes de cifrar.
- **Cada arquivo:** AES-GCM do arquivo inteiro, dado vinculado `flow-cofre/v1|arquivo|<cofre>|<documento>|<arquivo>`. O que
  sobe é um byte `0x01`, o IV de 12 bytes e o texto cifrado. Um arquivo nunca muda: trocar é outro `id`.

Os campos à vista não vão repetidos dentro da cifra. Nos Logins isso protege de um site falso; aqui o pior seria alguém com
acesso ao banco mudar uma data (ver Limites).

## O banco

Migration `supabase/migrations/20261226120000_vida_documentos.sql`, aplicada pelo Lucas no SQL Editor antes de publicar.

**`documents`**

| Coluna | O que é |
|---|---|
| `id uuid` PK | criado no aparelho |
| `user_id uuid`, `vault_id uuid` | FK composta para `vaults (id, user_id)`, cascata |
| `kind text` | `identidade`, `cnh`, `passaporte`, `seguro`, `contrato`, `certidao`, `outro` |
| `name text` | 1 a 80, sem espaço nas pontas |
| `expires_on date` nulo | nulo = não vence |
| `remind_before text[]` | só `30d`, `60d`, `90d` e `8m`, sem repetir; vazio quando não vence |
| `place text` nulo | 1 a 120, sem espaço nas pontas |
| `files uuid[]` | os ids dos arquivos, até 10, sem repetir |
| `content text`, `content_iv text` | o texto cifrado, com as mesmas checagens de forma dos logins |
| `version int` | começa em 1 |
| `created_at`, `updated_at` | |

`files` fica à vista para o banco saber que arquivos existem e quais saíram. É por ele que a lista mostra "2 arquivos" com o
cofre trancado. O app só confia nos arquivos de dentro da cifra; o que estiver só num dos dois lados não aparece como arquivo.

Gatilho antes de mudar: `id`, `user_id`, `vault_id` e `created_at` não mudam; **toda** mudança traz `content` e IV novos e
`version = anterior + 1`. Gravar é `update … where id = ? and version = ?`, como nos logins.

**`document_trash`**: todo arquivo que saiu de um documento, para sempre. `file_id uuid` PK, `user_id`, `vault_id`, `removed_at` e
`erased_at` (nulo até o arquivo ser apagado do armazenamento). `user_id` e `vault_id` **sem chave** para outras tabelas: com chave,
excluir a conta falharia, porque a cascata apaga o documento e o gatilho escreve aqui um usuário que já saiu. Só o gatilho insere
(`security definer`; o app não tem essa permissão):
- ao mudar `files`, entra o que saiu;
- ao apagar um documento (também pela cascata de "Apagar o cofre"), entram todos os dele;
- um documento não aceita um arquivo que está nela ("Este arquivo já foi apagado."). Por isso a linha fica como marca: um aparelho
  atrasado não consegue pôr de volta o `id` de um arquivo que não existe mais.

**Armazenamento:** bucket privado `documentos`, só `application/octet-stream`, até 11 MB por objeto. Caminho
`<usuário>/<cofre>/<arquivo>`. Cada usuário lê, cria e apaga só na própria pasta; ninguém substitui um objeto.

**Permissões:** RLS `user_id = auth.uid()`; em `document_trash` o app só lê e preenche `erased_at`. Tudo dito na migration: `authenticated` com
o que usa, nada para `anon`, e `service_role` lendo `documents` (é a rotina dos avisos, e o Supabase está deixando de dar
sozinho).

**Avisos:** `notification_preferences` ganha `cat_documentos boolean not null default true`.

## Gravar, trocar e apagar

Ordem ao salvar (novo, editar ou renovar):
1. prepara, confere, cifra e envia os arquivos novos, mostrando "Enviando 1 de 2…";
2. grava o documento, com a lista nova;
3. **confirmado**, apaga do armazenamento o que está em `document_trash` sem `erased_at`, e preenche a data.

**Conferir antes de enviar:** o arquivo cifrado é decifrado em memória e comparado com o que entrou. A miniatura do formulário é a
da foto final, já regravada, não a da original. Uma foto que saiu vazia ou de uma cor só (o iPhone faz isso quando falta memória) é
recusada: "A foto saiu em branco. Tente de novo."

**Gravou, não gravou ou não dá para saber:** a base comum passa a distinguir os três, como o cofre já faz. Hoje os logins devolvem
"erro" nos dois últimos.
- A resposta do passo 2 se perdeu: relê e compara o `content_iv`, como nos logins.
- Nem reler deu: "Não deu para saber se salvou. Confira quando a conexão voltar.", com o formulário aberto. Nada é apagado.
- Tentar de novo não envia outra vez o que já subiu. O `id` do arquivo nasce quando ele é escolhido, o do documento com o formulário.
- Falhou no passo 1: nada foi gravado, o formulário fica aberto e diz qual arquivo não subiu.
- O passo 3 falhou: a linha continua sem `erased_at`, e o app tenta de novo a cada vez que Documentos abre, mesmo com o cofre
  trancado. Nada aparece para ele.

**A lista de arquivos, em toda regravação** (a de "Salvar por cima" e a que os logins fazem sozinhos ao reconhecer uma tentativa
daqui): vale a lista **de agora** no banco, menos os que ele tirou neste formulário, mais os que pôs. Nunca a que o formulário leu ao
abrir. Se um arquivo que o formulário mantinha já saiu, a tela diz qual. Se um que ele pôs foi recusado por já ter sido apagado, sai
do formulário com o pedido de escolher de novo. Se a soma passa de 10, nada é gravado e a tela diz quantos tirar.

**Excluído em outro aparelho enquanto ele editava:** "Este documento foi excluído em outro aparelho, com os arquivos que tinha."
Oferece **Salvar de novo** (o mesmo `id`, versão 1, só com os arquivos postos neste formulário) ou **Descartar**.

**As duas exceções da regra de apagar** (o que o banco não registrou como retirado):
- *Desistiu do formulário depois de enviar:* apaga o que subiu só se o passo 2 nunca foi mandado, ou se uma releitura mostrou que o
  arquivo não está em documento nenhum. Nunca com uma gravação em andamento, nem porque a janela sumiu (o cofre trancou, mudou de
  tela). Na dúvida, sobra um arquivo cifrado que ninguém vê, até "Apagar o cofre".
- *Apagar o cofre:* ver abaixo.

**Excluir documento:** confirma pelo nome e diz quantos arquivos vão junto. É definitivo.

**Apagar o cofre** (nas duas telas): "Isto apaga o cofre, 12 logins e 8 documentos com os arquivos deles." Sem conseguir contar o
lado da outra tela, diz sem o número: "…os logins…" ou "…os documentos…", nunca omite.
- Apaga primeiro o cofre no banco: daí em diante nada mais abre. Resposta perdida: relê (hoje não relê) para saber se foi.
- Só com o cofre comprovadamente apagado, apaga tudo o que houver na pasta **daquele** cofre, página por página.
- Falhou: o que estava em documentos sai depois, pela `document_trash`. O resto fica, cifrado e sem chave que abra.
- Não existe varredura que apague "toda pasta que não é a do cofre atual": uma leitura velha apagaria um cofre bom.

Os textos de criar o cofre, do código e de "Esqueci a senha" que hoje falam só de logins passam a falar dos dois.

## Os arquivos no aparelho

- **Aceita** JPG, PNG, WebP e PDF, e HEIC onde o navegador souber abrir (no iPhone sabe). Outro tipo: "Só foto ou PDF." HEIC no
  computador: "Este navegador não abre foto HEIC. Mande pelo iPhone ou converta para JPG."
- **Foto** é sempre regravada em JPEG (qualidade 0,9), na posição certa e com até 2.400 px no lado maior, com fundo branco se
  tiver transparência. Regravar tira o lugar e os outros dados escondidos da foto. Não deu para regravar, não sobe.
- **PDF** vai como está, se começar com a marca de PDF e tiver até 10 MB. Dados escondidos do PDF ficam.
- **Nome:** os dois primeiros de CNH e Identidade nascem "Frente" e "Verso"; foto da câmera, "Foto 1", "Foto 2"; os outros, o
  nome do arquivo sem a extensão. Dá para renomear no formulário (1 a 60).
- **Ver:** com o cofre aberto, o painel busca e decifra as fotos daquele documento. O PDF só é buscado no toque, para não gastar
  a conexão do celular.
- **PDF abre dentro do Flow**, no computador e no celular, com um leitor próprio (`pdfjs-dist`, dependência nova). A folha de
  compartilhar do iPhone salva, imprime e manda, mas não é lugar de ler, e outra aba continuaria aberta depois de o cofre trancar. O
  leitor é carregado só quando um PDF abre, do próprio site (a proteção contra scripts de fora continua igual), e fica fora do pacote
  que o app instalado baixa. Mostra as páginas em rolagem e desenha só as que estão perto da vista. Usar a compilação `legacy`, para
  iPhones mais antigos. PDF com senha: "Este PDF tem senha. Baixe para abrir." PDF que o leitor não abre: "Não deu para mostrar este
  PDF.", com o botão de baixar.
- **Memória:** o que foi decifrado existe só enquanto o documento está aberto. Fechou, trocou, trancou ou saiu da tela: some, com
  os endereços `blob:` liberados e o leitor fechado.
- **Baixar e compartilhar:** no celular, a folha de compartilhar do sistema (`navigator.share` com arquivos); no computador, ou
  onde ela não existe, baixa. O nome sai "CNH - Frente.jpg", sem caracteres que o sistema recusa. O sistema só abre a folha dentro
  do toque: se ainda falta buscar algo, o botão mostra "Preparando…" e depois "Compartilhar agora", para um segundo toque.
  Cancelar a folha não é erro.
- **Fora do cache:** `documents`, `document_trash` e tudo do bucket `documentos` ficam fora do cache do app instalado, e o
  download pede para o navegador não guardar.

## A tela (`/vida/documentos`, `pages/Documentos.tsx`, sob demanda)

De cima para baixo: barra do cofre; busca, filtro e "Novo documento"; lista; painel.

**Barra do cofre:** a mesma dos Logins, com o menu e tudo. Texto trancado: "Nome, vencimento e lugar ficam à vista. Número,
arquivos e notas estão cifrados." No celular, trancada, é uma linha só com **Destravar**, que abre o campo da senha já com o foco:
a lista serve sem ele. Destravar numa tela vale na outra, como já é.

**Busca e filtro:** "Buscar por nome ou lugar", sem diferenciar maiúscula nem acento; vale também o nome do tipo. Filtros Todos e
"Vencendo · N" (vencidos mais os que vencem em breve; some com N = 0).

**Lista**, em seções com contagem; seção vazia some:
- **Vencido:** a data passou. Hoje ainda não é vencido. Texto vermelho, o mais recente primeiro.
- **Vence em breve:** faltam 90 dias ou menos, ou já chegou o primeiro aviso do documento (o passaporte entra com 8 meses). Texto
  amarelo, o mais próximo primeiro.
- **Em dia:** o mais próximo primeiro.
- **Não vence:** ordem alfabética.

Linha: ícone do tipo, nome, onde está (sem lugar, o tipo), "2 arquivos" (só no computador) e o vencimento em palavras com a data
embaixo: "há 7 dias", "ontem", "hoje", "amanhã", "em 23 dias" até 90 dias; depois "em 9 meses" até 24 meses; depois "em 4 anos",
sempre arredondando para baixo, e o mesmo para trás com "há". Hoje é o dia do aparelho (`useToday`), e vira à meia-noite.

**Painel do documento:** diferente dos Logins, **abre com o cofre trancado**. O documento aberto mora no endereço
(`?documento=<id>`): é para onde o aviso leva. No computador é a coluna ao lado; no celular, a tela inteira.
- Nome e tipo, **Editar**.
- Vencimento em palavras, com a data e **Já renovei** (não aparece em "não vence").
- Aberto: Número (escondido, com Ver e copiar, na mesma cópia que limpa em 30 segundos), os arquivos (a foto, ou um quadro com o
  nome e o tamanho do PDF), **Baixar ou compartilhar** (todos), Emissão e Notas. Campo vazio não aparece.
- Trancado: "Destrave o cofre para ver o número, os arquivos e as notas.", com o campo da senha ali mesmo no celular; no
  computador, um botão que leva à barra.
- Onde está e Avisar ("60 dias, 30 dias antes e no dia"; sem antecedência, "Só no dia").
- **Excluir documento.**

**Trancar com um documento aberto:** o painel fica, na forma trancada, e o endereço também. A foto ou o PDF em tela cheia, os
formulários e tudo o que é secreto fecham na hora.

Tocar numa foto ou num PDF abre na tela toda, com **Baixar ou compartilhar** e Fechar: cabe na largura, e um toque alterna para o
tamanho maior, com rolagem. Um arquivo que não veio ou não abre mostra "Não abriu" e **Tentar de novo**; os outros seguem.

**Novo documento, Editar, Já renovei e Excluir pedem o cofre aberto.** Trancado, o foco vai para a senha, e ao destravar o app
segue para o que ele ia fazer.

**Novo e Editar:** os campos na ordem do mockup. Arquivos: arrastar (computador), **Escolher** (vários de uma vez) e **Tirar foto**
(só em aparelho com toque). Cada um aparece com o nome editável e um X. Vencimento no passado é aceito, com o aviso "Este
documento já venceu." Fechar com mudanças pergunta antes, e trancar no meio avisa que nada foi gravado, como nos Logins.

**Já renovei:** novo vencimento (obrigatório e depois do atual), emissão, número (vem preenchido) e arquivos. Pôs arquivos novos:
"Apagar os antigos" vem marcado e pode ser desmarcado (um passaporte vencido pode ter visto válido). Os avisos recomeçam sozinhos,
porque valem para a data.

**Vazios e erros:** sem cofre, "Crie o cofre para guardar os seus documentos", com **Criar o cofre** (o mesmo fluxo dos Logins);
sem documentos, "Nenhum documento ainda" e **Guardar o primeiro**; busca sem resultado, **Limpar busca**; sem internet, "Não deu
para abrir os documentos. Eles precisam de internet." e **Tentar de novo**.

## Os avisos

A rotina diária que já existe (`generate-notifications`, 7h, e também quando ele abre o app) passa a olhar os documentos. Cada
antecedência tem uma data: o vencimento menos ela (o próprio vencimento é a última). Para cada documento que vence, no dia de São Paulo:
- vale a data **mais recente que já chegou**. Cada uma avisa uma vez por vencimento (`dedup_key` =
  `documento:<id>:<vencimento>:<antecedência>`). Assim um dia sem a rotina não perde o aviso, e cadastrar uma CNH a 23 dias de vencer
  gera um aviso, não dois;
- venceu há mais de 7 dias: nenhum. Quem cadastra um vencido já sabe;
- **no horário de silêncio** o aviso de documento não é gravado, e sai na próxima rodada: como só sai uma vez, gravar em silêncio
  seria nunca tocar no celular. Se o silêncio dele cobre as 7h, grava só no sino, como os outros.

| Quando | Título | Severidade |
|---|---|---|
| antes | "CNH vence em 23 dias", "CNH vence amanhã", "Passaporte vence em 8 meses": as mesmas palavras da tela | acima de 30 dias `info`; até 30, `warning` |
| no dia | "CNH vence hoje" | `danger` |
| depois | "CNH venceu há 2 dias" (1 dia: "venceu ontem") | `danger` |

Texto: "Vencimento: 17/01/2027." mais "Original: na carteira." quando há lugar. Nada do cofre entra: a rotina nem consegue ler. O
toque leva a `/vida/documentos?documento=<id>`. Em Configurações entra **Documentos** ("Vencendo e vencidos"). Horário de silêncio e
o resto valem como nos outros avisos.

A regra (dias, texto, chave) é uma função pura num arquivo próprio, `supabase/functions/_shared/avisosDeDocumento.ts`, que a rotina
importa e os testes do projeto rodam direto. As palavras do vencimento existem também na tela; um teste compara as duas, dia a dia.

## Onde fica

- **Extrair, sem copiar, o que hoje é só dos Logins:** as peças do cofre (barra, janelas, cortina, campo secreto) saem de
  `components/logins/` para `components/cofre/`, e o que o `useLogins` faz com o cofre e com linhas cifradas (ler, decifrar por
  versão, gravar, conferir depois de queda, conflito, criar, mudar e apagar o cofre) vira a base usada pelas duas telas. É a primeira
  etapa da construção, num commit à parte, com os testes dos Logins passando antes de qualquer coisa de Documentos.
- `src/modules/vida/`: `pages/Documentos.tsx`, `components/documentos/`, `hooks/useDocumentos.ts`, `hooks/useArquivosDoDocumento.ts`,
  `lib/documentos.ts` (regras), `lib/documentosBanco.ts`, `lib/arquivos.ts` (preparar, conferir, nomear, baixar, compartilhar).
- `App.tsx`, `navigation.ts` (Documentos vira `pronto`), `src/lib/semCache.ts`, `vite.config.ts` (o leitor fora do pacote), `useNotificationPreferences.ts`, `Settings.tsx`.
- `CLAUDE.md` (módulo, tabelas, bucket, regra de apagar arquivo) e `docs/roteiro.md`.

## Limites (ditos ao Lucas)

- Os mesmos dos Logins: vírus no aparelho, versão alterada do Flow, perder a senha e o código.
- Quem tem o banco vê nome, tipo, vencimento, lugar e quantos arquivos há, com o tamanho de cada um. E poderia mudar uma data ou
  apagar um arquivo, mas não ler.
- O Flow guarda uma cópia. O original continua necessário, e o que ele baixa ou compartilha sai da proteção.
- Precisa de internet. Para uma viagem, baixar antes.
- Excluir a conta do Flow apaga documentos e cofre; os arquivos cifrados ficam no armazenamento sem chave, ilegíveis.

## Testes

- **Cifra:** ida e volta de documento e arquivo; não abre com outro cofre, documento, arquivo ou versão, nem um login no lugar de um
  documento; um documento e um arquivo gravados no teste fixam o formato; o teste do formato fixo dos Logins fica como está.
- **Banco no PGlite:** isolamento entre usuários nas duas tabelas; versão; checagens; `document_trash` ao trocar, ao excluir e pela
  cascata; excluir o usuário com documentos; arquivo já retirado é recusado, também depois de apagado; o app não insere ali nem muda
  outra coluna; `service_role` lê `documents`; as políticas do bucket.
- **Gravar:** cada passo falhando, a resposta perdida, a releitura que também falha seguida de "Descartar" (os novos ficam), a janela
  que some no meio, a segunda tentativa com a lista mudada no outro aparelho, o documento excluído lá. Em nenhum caminho um arquivo é
  apagado antes da confirmação.
- **Arquivos:** foto em branco e arquivo que não confere são recusados antes de enviar; "Apagar o cofre" só limpa a pasta daquele cofre.
- **Regras:** seções e textos nas viradas (ontem, hoje, amanhã, 90 e 91 dias, 24 meses, ano bissexto), sugestões por tipo, nomes.
- **Avisos:** cada antecedência, dia pulado, cadastro em cima da hora, vencido há 7 e há 8 dias, renovado, silêncio, virada do dia em
  São Paulo.
- **Telas:** trancado não tem número, nota nem nome de arquivo no HTML; nenhuma chamada leva isso em claro; o painel abre trancado
  pelo endereço; trancar com foto aberta tira tudo; "Apagar o cofre" conta os dois lados nas duas telas.
- **À mão, antes do merge:** site compilado com o cabeçalho de proteção: foto, leitor de PDF e download, sem erro no console. Logins
  de novo, por causa da extração.

## Ordem de publicação

1. O Lucas roda a migration (sozinha, não muda nada no app de hoje).
2. Ele publica a função `generate-notifications` pelo terminal dele, como em 17/12 (o acesso ao Supabase deste projeto é só dele).
3. Merge no `main`.
4. **Ensaio no iPhone**, com um documento inventado, sem mexer no cofre: tirar foto, escolher um PDF e ler, compartilhar, renovar com
   foto nova, trancar com a foto aberta, excluir. Conferir também que um login abre. O aviso: um documento inventado que vence em dois
   dias avisa na rotina das 7h (ou antes, porque abrir o app também chama a rotina). Nenhum documento real antes disso.

## Escolhas minhas (não ditas ainda ao Lucas)

- A foto é regravada (perde os dados escondidos, como o lugar) e reduzida a 2.400 px, que sobra para ler um documento.
- Até 10 arquivos por documento e 10 MB por PDF.
- O PDF abre dentro do Flow, com um leitor próprio, em vez de outra aba.
- "Vence em breve" também começa quando chega o primeiro aviso do documento, não só nos 90 dias.
- "Já renovei" apaga os arquivos antigos, a menos que ele desmarque. Não há histórico.
- Editar, renovar e excluir pedem o cofre aberto; ver a lista e as datas, não.
- Vencido avisa só até 7 dias depois. No horário de silêncio, o aviso de documento espera a próxima rodada.
- Emissão fica cifrada; o lugar do original fica à vista.

## Livre para quem constrói

Nomes de componentes, os ícones de cada tipo, como dividir a base comum entre as duas telas, o visual do progresso de envio e a
acessibilidade dentro do padrão do Flow.
