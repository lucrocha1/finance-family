# Vida · Logins — desenho

Fase 8 (Vida), primeira tela. Mockup aprovado pelo Lucas ("pode", 24/12/2026): artefato "Flow · Logins"
(https://claude.ai/artifact/M6EeSGk3aedss1sxdMNexe), com a tela no computador (trancada e destravada), no celular, o
login aberto no celular, novo login, criar o cofre e o código de recuperação.

## Por quê

O Lucas quer os logins no Flow já ("que já quero colocar logo no sistema"). Hoje uns dez estão numa tabela do Notion e o
resto "não anotei e começaria a anotar no próprio Flow". Ele usa o cofre de senhas do Vorne OS e gosta de como funciona
("de uma forma muito boa e bem segura"), e pediu para partir dele.

Isso muda a decisão de 16/12/2026 do roteiro ("Senhas fora: ficam num gerenciador; no sistema, só a referência"). As
senhas passam a morar no Flow, num cofre que só abre no aparelho dele, com uma senha que o Flow nunca recebe.

## Objetivos

1. Guardar cada login (serviço, site, conta, senha, como entra, duas etapas, de quem é, notas) e achar em segundos.
2. **Copiar a senha** é a ação principal, no computador e no celular.
3. Quem tiver o banco inteiro na mão (cópia vazada, alguém com acesso ao Supabase, uma integração como o Claude) não lê
   conta, senha nem notas.
4. Esquecer a senha do cofre não é o fim: há um código de recuperação.
5. Mostrar o que precisa de cuidado: senha fraca e senha repetida. E gerar senha boa na hora.

## Fora do escopo

- Gerar os códigos de duas etapas (TOTP): o campo diz só onde o código chega.
- Preencher senha sozinho em sites e apps (isso é extensão de navegador ou app nativo).
- Importar do Notion ou de arquivo (são uns dez: entram à mão), exportar, compartilhar com outra pessoa.
- Achar um login pelo Ctrl+K (ele acha a tela, não os itens), histórico de senhas além da anterior, anexos.
- Abrir os logins sem internet.
- Trocar a chave do cofre sem recriá-lo (ver Limites).
- Os outros cabeçalhos de segurança do site e a limpeza do cache ao sair: são tarefas do entregável Segurança.

## O que não pode acontecer

- A senha do cofre, o código de recuperação, a chave, ou qualquer conta, senha ou nota **sair do aparelho sem cifra**:
  nem para o banco, nem em mensagem de erro, toast, `console`, endereço da página, `localStorage`, `sessionStorage`,
  IndexedDB ou cache do service worker. Rascunho de formulário não é guardado.
- O cofre ser gravado **antes** de o Lucas confirmar que guardou o código, ou o código antigo parar de valer antes de o
  novo ser confirmado.
- Senha ou código errado parecer defeito do sistema: a tela diz que está errado e oferece o outro caminho.
- Trocar uma senha num site e perder a nova ou a antiga no meio do caminho.
- Um login que não abre derrubar a lista: ele aparece marcado e os outros seguem.
- Salvar por cima de uma mudança feita em outro aparelho sem avisar.
- Abrir endereço que não seja `http` ou `https`.
- Senhas e dados reais dele em teste, exemplo, commit ou mockup: só dados inventados.

## Jeitos considerados

1. **Cofre no navegador, como o do Vorne OS (escolhido pelo Lucas).** O aparelho cifra antes de enviar; o banco guarda só
   o que não consegue ler. Custo: a senha do cofre a mais, e perder a senha e o código é perder os logins.
2. **Cifrar no servidor** (extensão do Supabase, chave no servidor). Sem senha a mais, mas quem entra na conta do Flow ou
   no Supabase lê tudo. Não atende o objetivo 3.
3. **Só a referência, senha no Bitwarden** (o plano antigo). O mais seguro pronto, mas são dois lugares, e não é o que
   ele pediu.

Diferença para o Vorne OS: lá há várias pessoas, então cada uma tem um par de chaves e cada item é liberado para cada
pessoa. Aqui é uma pessoa só: uma chave do cofre basta, e em troca entra o código de recuperação (lá, quem esquece pede
aos sócios).

## Decisões do Lucas

- As senhas ficam no Flow, num cofre cifrado no navegador, com as telas do mockup.
- Senha do cofre separada da do Flow, com 16 caracteres no mínimo.
- Código de recuperação mostrado uma vez, guardado fora do Flow. Sem a senha e sem o código, os logins se perdem.
- Com o cofre trancado a tela mostra só **nome e site**; conta, senha e notas ficam cifradas.
- Tranca depois de 15 minutos sem uso, ao recarregar e ao sair do Flow.
- O Flow não guarda nada do cofre no aparelho; o site ganha proteção contra scripts de fora; o Claude não alcança as senhas.

## A criptografia (`lib/cofre.ts`, pura, só WebCrypto, sem dependência nova)

Tudo leva a etiqueta de versão `flow-cofre/v1`. Bytes vão para o banco em base64 padrão.

**Chave do cofre:** 32 bytes aleatórios, criados uma vez. É ela que cifra os logins. Fica no banco só embrulhada, duas
vezes: uma pela senha do cofre, outra pelo código de recuperação. Trocar a senha ou o código embrulha a mesma chave de
novo, sem mexer nos logins.

**Embrulhar** (igual para a senha e para o código):
1. segredo → PBKDF2-SHA256, 600.000 iterações, sal aleatório de 16 bytes → 256 bits;
2. → HKDF-SHA256 (`info` = `flow-cofre/v1|senha` ou `flow-cofre/v1|codigo`, sal de 32 bytes zero) → chave AES-GCM 256;
3. AES-GCM com IV aleatório de 12 bytes e dado vinculado `flow-cofre/v1|chave|<senha ou codigo>|<id do cofre>`.

A senha entra em NFC, sem cortar espaços. O app recusa menos de 600.000 iterações (alguém enfraqueceu o cofre no
servidor) e mais de 5.000.000 (travaria o aparelho), com a mensagem "O cofre voltou do servidor com uma proteção
diferente da do app. Não digite a senha de novo e me avise." Os bytes crus da chave são zerados depois do uso; em memória
fica só a `CryptoKey` não exportável.

**Código de recuperação:** 32 símbolos de um alfabeto de 32 (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, sem I, O, 0 e 1), 160
bits, mostrado em 8 grupos de 4. Ao digitar valem minúsculas, espaços e hifens; o que sobrar tem que ter 32 símbolos do
alfabeto, senão a tela diz quantos faltam ou qual não existe, sem tentar abrir.

**Cada login:** AES-GCM com a chave do cofre, IV novo a cada gravação, dado vinculado
`flow-cofre/v1|login|<id do cofre>|<id do login>|<versão>`. O conteúdo de outro login, ou de outra versão, não abre no
lugar deste. O texto é um JSON completado com espaços até múltiplo de 64 bytes (o tamanho não entrega o da senha), até
8.192 bytes:

```
{ v: 1, nome, site, conta, entra: "senha"|"google"|"apple"|"outro", senha, senhaTrocadaEm,
  senhaAnterior, duasEtapas, deQuem, notas, semAviso }
```

`nome` e `site` vão também aqui dentro, de propósito: com o cofre aberto a tela usa os de dentro. Se os de fora forem
diferentes, alguém mexeu direto no banco (por exemplo, trocou o site por um falso): o login mostra "O nome ou o site
deste login foi mudado fora do Flow. Vale o que está cifrado." e salvar corrige os de fora.

## O banco

Migration `supabase/migrations/20261224120000_vida_logins.sql`, aplicada pelo Lucas no SQL Editor **antes** de publicar.
Com o cabeçalho de diagnóstico das outras. As duas tabelas têm RLS `user_id = auth.uid()` nas quatro operações,
permissão dita na migration (o Supabase está deixando de dar sozinho) e nada para `anon`.

**`vaults`** (uma linha por usuário)

| Coluna | O que é |
|---|---|
| `id uuid` PK | criado no aparelho (entra no dado vinculado) |
| `user_id uuid` único | `default auth.uid()`, FK `auth.users`, cascata |
| `kdf_iterations int` | 600.000 a 5.000.000 |
| `password_salt`, `password_wrapped_key`, `password_iv` | a chave embrulhada pela senha |
| `recovery_salt`, `recovery_wrapped_key`, `recovery_iv` | a chave embrulhada pelo código |
| `version int` | começa em 1, soma 1 a cada mudança |
| `created_at`, `updated_at` | |

`unique (id, user_id)`, para a chave composta de `logins`.

**`logins`**

| Coluna | O que é |
|---|---|
| `id uuid` PK | criado no aparelho |
| `user_id uuid`, `vault_id uuid` | FK composta para `vaults (id, user_id)`, cascata |
| `name text` | 1 a 80, sem espaço nas pontas |
| `site text` nulo | até 300, começa com `http://` ou `https://` |
| `favorite boolean` | `default false` |
| `content text`, `content_iv text` | o texto cifrado |
| `version int` | começa em 1 |
| `last_copied_at timestamptz` nulo | última vez que a senha foi copiada |
| `created_at`, `updated_at` | |

O `vault_id` existe para o caso de o cofre ser recriado com outro aparelho aberto: gravar com a chave velha falha no
banco, em vez de criar um login que ninguém abre.

Checagens de forma: base64 válido e tamanho exato (sal 24 caracteres, IV 16, chave embrulhada 64; `content` de 108 a
10.944). Gatilhos `before update`:
- `logins`: `id`, `user_id`, `vault_id` e `created_at` não mudam; mudou `content`, `name` ou `site` → tem que vir
  `content` e IV novos e `version = anterior + 1`; não mudou → `version` igual. `updated_at` anda só quando o conteúdo
  muda (favoritar e copiar não contam).
- `vaults`: `id`, `user_id` e `created_at` não mudam e `version = anterior + 1`.

Gravar é `update … where id = ? and version = ?`, sem função no banco. Nenhuma linha voltou: mudou em outro aparelho.

**À vista no banco:** nome, site, favorito e as datas (criado, mudado, última cópia). O resto só o aparelho lê.

Excluir a conta do Flow apaga tudo pela cascata; a função `delete-account` não muda.

## Destravar e trancar (`hooks/useCofre.tsx`)

O `CofreProvider` é montado no `App.tsx`, dentro da rota protegida, em volta do `AppLayout` (ao lado do
`CronometroProvider`), para o cofre continuar aberto ao passear pelo Flow. Ele guarda **só** a chave não exportável e o id
do cofre, em memória. Não lê o banco: quem lê é a tela.

Tranca quando:
- o Lucas toca em "Trancar agora";
- passam 15 minutos sem toque, clique, tecla ou rolagem naquela aba, em qualquer tela do Flow (confere a cada 15 s, pelo
  relógio). Cada aba conta o seu tempo e tranca só a si mesma: uma aba esquecida não tranca a que está em uso;
- o app volta do segundo plano e já passaram os 15 minutos (no iPhone o contador para em segundo plano): confere e tranca
  no primeiro instante em que a página volta a rodar;
- ele sai da conta ou troca de usuário, recarrega ou fecha;
- em outra aba ele tocou em "Trancar agora", saiu da conta, ou trocou a senha do cofre (`BroadcastChannel` `flow-cofre`);
- a tela lê do banco um cofre com outro `id` (foi recriado em outro lugar).

Trancar fecha o login aberto e qualquer formulário, sem salvar. Pelos 15 minutos sem uso, aparece "O cofre trancou depois
de 15 minutos sem uso."

Quando o app vai para segundo plano, uma cortina cobre a tela de Logins inteira (o iPhone fotografa a tela para o seletor
de apps, e ali há conta e notas, não só a senha). Ao voltar ela some, e a senha que estava à mostra volta escondida. É o
melhor esforço que uma página pode fazer: o iPhone pode tirar a foto antes, ou mostrar a foto antiga por um instante. O
critério é a tela viva: depois de 15 minutos fora, nada do cofre responde nem está no HTML.

**Com o cofre aberto** a tela decifra todos os logins e os mantém em memória enquanto ela está montada (saiu da tela,
some; voltou, decifra de novo). Não enfraquece nada: quem lê a memória da página já tem a chave. E é o que permite copiar
dentro do toque, que o Safari exige.

## A tela (`/vida/logins`, `pages/Logins.tsx`, sob demanda com `React.lazy`)

De cima para baixo, como no mockup: barra do cofre; busca, filtros e "Novo login"; lista; e o painel do login.

**Barra do cofre**
- Trancado: "Cofre trancado · Você vê só o nome e o site. Conta, senha e notas estão cifradas.", campo da senha,
  **Destravar** (Enter também; "Abrindo…" enquanto deriva) e **Esqueci a senha**. Errou: "Senha do cofre errada.", e o
  campo fica com o texto selecionado. Depois de três erros a mensagem lembra do "Esqueci a senha". Uma chave danificada no
  banco falha igual a uma senha errada (é assim que a cifra funciona) e recebe a mesma mensagem.
- Destravado: "Cofre destravado · Tranca sozinho depois de 15 minutos sem uso, ao recarregar e ao sair do Flow.",
  **Trancar agora** e o menu: Trocar a senha do cofre, Gerar outro código, Apagar o cofre.

**Busca e filtros**
- Trancado: "Buscar por nome ou site"; filtros Todos e Favoritos.
- Destravado: "Buscar por nome, site ou conta"; Todos, Favoritos e "Para revisar · N" (some com N = 0).
- Sem diferenciar maiúscula nem acento. O filtro não é guardado: começa em Todos.

**Lista:** ordem alfabética (pt-BR). A linha tem a inicial, nome, site e conta (pontos quando trancado). À direita, o
selo amarelo "fraca" ou "repetida" (as duas: "fraca") e **Copiar senha**; quem não entra com senha mostra "Com o Google",
"Com a Apple" ou "Outro jeito". Login que não abre: "Não abriu", sem ações além de excluir. Nenhum ícone é buscado na
internet: isso contaria a terceiros onde ele tem conta.

Tocar numa linha com o cofre trancado leva o foco à senha do cofre; destravou, o login abre. O mesmo com "Novo login".

**Painel do login:** no computador (a partir de `lg`) é uma coluna ao lado da lista, sem escurecer a tela; abaixo disso é
o `DetailPanel`, que no celular ocupa a tela inteira. O login aberto mora no endereço (`useItemNaRota("login")`, só o id).
- Nome e site (abre em outra aba, `noopener noreferrer`), estrela de favorito, Editar.
- Conta, com copiar. Senha, com **Ver**/Esconder e copiar.
- Como entra, Duas etapas ("Não tem" quando vazio), De quem é ("Minha" quando vazio), Notas secretas (respeita quebras
  de linha), Senha trocada em, Última cópia em.
- **Senha anterior**, quando há: Ver, copiar e Apagar. Fica até a próxima troca. Serve para o site que pede a senha atual
  junto com a nova: gera e salva a nova no Flow primeiro, e copia as duas daqui. A anterior não conta em "Para revisar".
- Fraca ou repetida: o motivo em uma frase ("Esta senha é igual à do Steam. Troque uma das duas.") e **Não avisar mais**.
- Celular: botão principal **Copiar a senha e abrir o site** (sem site, só "Copiar a senha").
- **Excluir login**, com confirmação pelo nome. É definitivo.

**Novo login e Editar** (`Dialog`; no celular, tela cheia). Campos na ordem do mockup:

| Campo | Regra |
|---|---|
| Nome | obrigatório, até 80 |
| Site | opcional; "netflix.com" vira `https://netflix.com`; só `http`/`https`; sem usuário e senha no endereço |
| Conta | opcional, até 200; "E-mail, usuário ou CPF: o que você digita para entrar." |
| Como entra | Senha, Google, Apple, Outro |
| Senha | só com "Senha", obrigatória, até 500; à mostra ao gerar, escondida ao editar; gerador e copiar ao lado |
| Código de duas etapas | opcional, texto até 200 ("Onde chega: SMS, app…") |
| De quem é a conta | opcional, até 80 |
| Notas secretas | opcional, até 4.000 |
| Favorito | sim ou não |

Embaixo da senha, a situação dela na hora: "Forte, e não é usada em outro login", "Fraca: …" ou "Igual à do Steam". Fraca
ou repetida avisa, não impede. Fechar com mudanças não salvas pergunta antes. Texto maior que o limite de um campo
é recusado com o tamanho dito, nunca cortado (o fim pode ser um código de reserva). Passou dos 8.192 bytes (só com notas
enormes): "As notas estão grandes demais.", sem salvar.

Mudou em outro aparelho: o formulário fica aberto e oferece **Salvar por cima** ou **Descartar e ver o atual**.

`senhaTrocadaEm` só muda quando o texto da senha muda. Mudou: o texto velho vai para `senhaAnterior` (só uma, a última) e
`semAviso` volta a falso. Trocar o jeito de entrar também guarda a senha velha ali.

**Vazios e erros**
- Sem cofre: "Crie o cofre para guardar os seus logins", com **Criar o cofre**.
- Cofre aberto sem logins: "Nenhum login ainda", com **Novo login**. Busca sem resultado: "Limpar busca".
- Sem internet ou erro ao ler: "Não deu para abrir os logins. Eles precisam de internet." e **Tentar de novo**.

## Criar, recuperar e recomeçar

**Criar o cofre**
1. Senha e repetir. Mínimo 16 caracteres, com pelo menos 8 diferentes. Conta os caracteres enquanto digita.
2. O código, com Copiar e Imprimir, e o campo "Para confirmar, digite o último grupo do código".
3. **Já guardei** grava o cofre, que já fica aberto. Fechar antes pergunta e não grava nada. Se já existir um cofre (criado
   em outro aparelho no meio do caminho), o banco recusa e a tela avisa e mostra o que existe.

**Esqueci a senha:** o código → a senha nova, duas vezes → um código **novo** (o antigo foi usado), confirmado do mesmo
jeito → grava as duas coisas de uma vez e abre. Código errado: "Este código não abre o cofre."

**Trocar a senha do cofre:** a atual, a nova duas vezes. O código continua valendo.

**Gerar outro código:** pede a senha do cofre (a chave em memória não é exportável), mostra o novo, confirma e só então o
antigo deixa de valer.

**Apagar o cofre e recomeçar:** no menu e no fim do "Esqueci a senha" ("Perdi o código também"). Diz quantos logins se
perdem, pede para digitar APAGAR e apaga o cofre e os logins. Não tem volta.

Enquanto o app grava, um `version` diferente do lido para tudo: "O cofre mudou em outro aparelho. Tente de novo."

**A conexão caiu no meio** (no iPhone, trocar de app corta o pedido): o banco pode ter gravado sem a tela saber. O app
relê e compara: o mesmo `id` do cofre, os mesmos campos embrulhados ou o mesmo `content_iv` provam que valeu. Se nem reler
dá, a tela diz que não dá para saber e manda guardar os dois códigos; nunca afirma que o antigo vale. O id de um login novo
nasce com o formulário, então salvar de novo não cria outro.

**A senha ou o código não abriu:** antes de dizer que está errado, o app relê o cofre; se ele mudou em outro aparelho, tenta
mais uma vez com o de agora.

**A janela sumiu sozinha** (o cofre trancou, ou ele foi para outra tela) com um código ainda não gravado ou um login com
mudanças: fica um aviso até ele fechar, dizendo que nada foi gravado. Copiar uma senha ainda não salva avisa: "Senha copiada.
Salve o login antes de usar no site."

## Copiar

- Copia dentro do toque, com o texto já decifrado (`navigator.clipboard.writeText` síncrono no evento). No "copiar e
  abrir", o botão é um link comum que copia no clique e deixa o navegador abrir o site.
- Depois de 30 segundos limpa a área de transferência. O navegador só deixa com o app em foco, e o Safari só dentro de um
  toque. Se não der na hora, que é o normal (ele está no site, colando), limpa quando voltar ao Flow ou no próximo toque
  nele, até 5 minutos depois da cópia; passou disso, desiste. Sem ler a área de transferência (o navegador pediria
  permissão), pode apagar outra coisa copiada nesse meio tempo: por isso o limite.
- Copiar outra senha recomeça a contagem. Copiar qualquer outra coisa dentro do Flow cancela, porque a senha já saiu de lá.
- Aviso: "Senha copiada. Sai da área de transferência em 30 segundos, quando o aparelho deixa." Não promete mais do que
  isso: o histórico do Windows (Win+V) guarda o que foi copiado.
- Copiou a senha: grava `last_copied_at`. Falhou ao gravar, a cópia vale e nada aparece.
- O código de recuperação usa a mesma cópia e a mesma limpeza. A conta é copiada sem limpeza.

## Gerador e revisão (`lib/gerador.ts`, `lib/logins.ts`)

- **Palavras:** 4 palavras sorteadas de uma lista de 2.048 (`lib/palavras.ts`), com hífen, uma delas com inicial
  maiúscula e um número de dois dígitos no meio: `varanda-Pinho-83-sereno-lagoa`. Boa para digitar na TV.
- **Letras e números:** 20 caracteres com maiúscula, minúscula, número e símbolo (`-_!@#$%*`), pelo menos um de cada, sem
  os que se confundem (I, l, O, 0, 1).
- Sorteio com `crypto.getRandomValues` e descarte (sem viés de resto de divisão). Começa em Palavras.
- **Fraca:** menos de 12 caracteres, só números, menos de 5 caracteres diferentes, está na lista curta de senhas comuns, ou apoia-se no nome do serviço
  ou na parte da conta antes do @ (com 4 letras ou mais: tirando ele, sobram menos de 12 caracteres).
- **Repetida:** igual à de outro login. A comparação é feita no aparelho.
- **Não avisar mais** grava `semAviso`: banco com senha de 6 números não tem como melhorar.

## O navegador e o aparelho

- **Gerenciador de senhas do aparelho:** o campo da senha do cofre usa `autocomplete="current-password"` (`new-password` ao
  criar e trocar), com um usuário escondido "cofre:<e-mail>", para o iPhone poder guardar e preencher com o Face ID sem
  trocar a senha de entrar no Flow. Isso vale em todo aparelho, como no Vorne OS: quem oferece guardar é o navegador, e o
  Lucas aceita ou não. Ao criar, a tela orienta: no iPhone dele, tudo bem; num computador que outra pessoa usa, recuse.
- **Os campos dos logins não podem parecer senha para o navegador**, ou ele oferece guardar cada uma no endereço do Flow. São
  campos de texto com a máscara feita por CSS (`-webkit-text-security: disc`), nunca `type="password"`, com
  `autocomplete="off"`, corretor e maiúscula automática desligados e os atributos que as extensões respeitam
  (`data-1p-ignore`, `data-lpignore`, `data-gramm="false"`).
- **Service worker:** `/rest/v1/vaults` e `/rest/v1/logins` ficam fora da rota "supabase-api" (vão direto à rede).
- **Scripts de fora:** `vercel.json` ganha para todas as páginas `Content-Security-Policy: script-src 'self'; object-src
  'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'`. Só isso: conexões, imagens e estilos ficam para a
  tarefa "Cabeçalhos de segurança do site". O app não usa script embutido, `eval`, worker próprio nem iframe.
- **Imprimir o código:** `window.print()` com estilo de impressão só para a folha do código, sem abrir janela. O botão
  não aparece no app instalado no iPhone (lá `window.print` pode não fazer nada; detectar com `src/lib/pwa.ts`): ali fica o
  Copiar.

## Limites (ditos ao Lucas)

- Não protege de vírus no aparelho nem de quem publicar uma versão alterada do Flow.
- Quem tem o banco não lê, mas poderia apagar logins ou devolver uma versão antiga de um deles.
- Trocar a senha do cofre não troca a chave: se alguém copiou o cofre **e** sabe a senha antiga, ainda abre. Nesse caso o
  caminho é apagar o cofre e recomeçar, e trocar as senhas nos sites.
- Os logins vivem no mesmo banco do resto do Flow e dependem da mesma cópia de segurança.

## Onde fica

- `src/modules/vida/`: `pages/Logins.tsx`, `components/logins/`, `hooks/useCofre.tsx`, `hooks/useLogins.ts`,
  `lib/cofre.ts`, `lib/logins.ts`, `lib/loginsBanco.ts`, `lib/gerador.ts`, `lib/palavras.ts`, `lib/copiar.ts`.
- `App.tsx` (rota e `CofreProvider`), `navigation.ts` (Logins vira `pronto`), `sw.ts` e `vercel.json`.
- `docs/roteiro.md` (a decisão "Senhas fora" e a linha da fase 8) e `CLAUDE.md` (módulo Vida, tabelas e a regra: nada do
  cofre em log, cache, armazenamento do aparelho ou integração).

## Testes

- **`cofre.ts`** (WebCrypto de verdade): abre com a senha e com o código; não abre com senha errada, código errado,
  conteúdo de outro login, outra versão ou outro cofre; NFC; recusa iterações fora da faixa; o tamanho do texto cifrado não
  muda com senhas de tamanhos próximos; dois salvamentos do mesmo texto dão cifras diferentes. Um valor fixo gravado no
  teste garante que o formato `v1` não muda sem querer.
- **Banco no PGlite:** isolamento entre usuários nas duas tabelas; `vault_id` de outro usuário ou de cofre apagado é
  recusado; versão pulada ou repetida; nome mudado sem conteúdo novo; favoritar e copiar não mudam a versão; checagens de
  forma; as cascatas.
- **Regras:** site (inclusive `javascript:`), fraca, repetida, busca, gerador (classes, lista com 2.048 palavras únicas sem
  acento, sem viés).
- **Trancar:** 15 minutos, volta do segundo plano, saída da conta, outra aba (o toque em "Trancar agora" tranca as duas; o
  tempo de uma não tranca a outra), formulário aberto, a cortina.
- **Copiar:** limpa em 30 s com foco, na volta, no próximo toque, desiste depois de 5 minutos, e outra cópia cancela.
- **Trocar uma senha:** a anterior fica guardada, só a última, e dá para apagar.
- **Telas:** nada é gravado antes de confirmar o código; copiar chama a área de transferência no mesmo toque; trancado não
  tem conta nem senha no HTML; nenhuma chamada ao banco leva a senha em claro.
- **Configuração:** `sw.ts` deixa as duas tabelas fora do cache e `vercel.json` tem as cinco diretivas.
- **À mão, antes do merge:** o site compilado, servido com o cabeçalho novo, passando por todas as telas sem erro de CSP.
- **À mão, no iPhone do Lucas, depois do merge:** a lista da seção seguinte.

## Ordem de publicação

O OK do Lucas neste desenho vem antes de tudo, inclusive das escolhas do fim: depois que houver logins guardados, mudar o
formato exige cifrar tudo de novo.

1. Ele roda a migration (sozinha, não muda nada no app de hoje).
2. Merge no `main`.
3. **Ensaio, no site publicado:** o ramo de teste usa o mesmo banco e há um cofre por usuário, então o ensaio é na conta
   dele, com um cofre de teste e um login inventado. No iPhone, pelo app instalado: criar, copiar, copiar e abrir o site,
   sair e voltar depois de 15 minutos, guardar a senha do cofre com o Face ID, abrir com o código de recuperação. No fim,
   "Apagar o cofre e recomeçar".
4. Deu certo: ele cria o cofre de verdade, guarda o código e começa a anotar. Nenhuma senha real antes disso.

## Escolhas minhas (não ditas ainda ao Lucas)

- Depois de "Esqueci a senha" nasce um código novo.
- Além dos 16 caracteres, a senha do cofre precisa de 8 diferentes.
- O nome e o site vão também cifrados, para perceber se alguém trocar no banco.
- "Não avisar mais" nas senhas que não têm como melhorar.
- A senha anterior fica guardada (só a última), para não se perder no meio de uma troca.
- A área de transferência é limpa na volta ao Flow, até 5 minutos depois da cópia.
- O navegador pode oferecer guardar a senha do cofre (é o que permite o Face ID); ele decide em cada aparelho.
- No banco, além de nome e site, ficam à vista o favorito e as datas (criado, mudado, última cópia). Na tela trancada
  aparecem só nome, site e o filtro de favoritos.
- Sem o ícone de cada site. No celular, "Novo login" fica na tela, não na barra de cima (que é do Flow inteiro e tem o
  sino), e os filtros aparecem embaixo da busca.
- Trancar descarta o que estava sendo digitado.
- O gerador usa 4 palavras (o mockup mostrava 3).

## Livre para quem constrói

Nomes de componentes e classes, a lista de palavras (2.048 palavras comuns de 4 a 8 letras, sem acento e sem palavrão,
escrita no projeto) e a de senhas comuns, a divisão em partes, e os detalhes de acessibilidade dentro do padrão do Flow
(rótulos, foco preso nos diálogos, avisos lidos pelo leitor de tela sem ler a senha).
