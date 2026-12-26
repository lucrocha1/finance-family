import { useEffect, useRef, useState } from "react";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { soAsChaves } from "@/hooks/useLista";
import { supabase } from "@/integrations/supabase/client";
import { requireUser } from "@/lib/authGuard";
import { caminhoDoArquivo, ehArquivo } from "../lib/arquivos";
import { limparFrase } from "../lib/frases";
import { apagarRascunho, guardarRascunho, lerRascunho } from "../lib/rascunho";
import type { CamposDaPagina, PaginaCompleta, TipoDePagina } from "../lib/tipos";
import { capaDoYoutube } from "../lib/youtube";
import { PAGINA_COLUNAS } from "./usePaginas";

const ERRO = "Não deu para salvar. Tente de novo.";
const NAO_EXISTE = "Esta página não existe mais.";
const COLUNAS = `${PAGINA_COLUNAS}, content`;
/** O que volta depois de gravar um campo: a base do texto e as datas que os gatilhos do banco preenchem. */
const COLUNAS_DA_GRAVADA = "updated_at, content, completed_at, started_on, finished_on";
/** Grava este tempo depois da última mudança (chamada 17). */
const ESPERA_PARA_GRAVAR = 1000;
/** O rascunho no aparelho vai no máximo a cada este tempo (chamada 28). */
const INTERVALO_DO_RASCUNHO = 300;
/** Quantas vezes a gravação tenta de novo quando, em outro lugar, mudaram só o título ou os campos. */
const TENTATIVAS = 2;

export type EstadoDaGravacao = "salvo" | "pendente" | "salvando" | "erro";
export type Conflito = { nova: PaginaCompleta; minha: string };

type Datas = Pick<PaginaCompleta, "completed_at" | "started_on" | "finished_on">;
type Gravada = { updated_at: string; content: string } & Partial<Datas>;

const datasDe = (linha: Gravada): Datas => ({
  completed_at: linha.completed_at ?? null,
  started_on: linha.started_on ?? null,
  finished_on: linha.finished_on ?? null,
});

// Uma página aberta. O que é assíncrono guarda a sessão em que começou: trocar de página ou sair da tela
// não mistura uma página com a outra, e uma gravação que termina depois disso ainda cuida da sua página.
type Sessao = {
  id: string;
  carregada: boolean;
  /** Os campos como estão na tela (o texto é `texto`, não o `content` daqui). */
  pagina: PaginaCompleta | null;
  /** Os campos de `pagina` como vieram do banco por último: um erro ao gravar volta para eles. */
  banco: PaginaCompleta | null;
  /** Campos mudados na tela que ainda estão na fila: uma releitura do banco não os desfaz. */
  pendentes: Partial<PaginaCompleta>;
  /** O texto que a pessoa vê. */
  texto: string;
  /** O texto que o banco tem na `base`. Diferente de `texto` = há o que gravar. */
  salvo: string;
  /** O `updated_at` do banco em que `texto` se baseia: a gravação só vale se o banco ainda estiver nele. */
  base: string;
  /** A frase como está no campo; nula = o campo mostra a de `pagina`, que é a última gravada. */
  frase: string | null;
  /** A pessoa mexeu na frase depois da última gravação dela. */
  fraseMudou: boolean;
  fraseFalhou: boolean;
  timerDaFrase: ReturnType<typeof setTimeout> | null;
  /** A versão do banco num conflito aberto; enquanto houver, o texto não é gravado. */
  nova: PaginaCompleta | null;
  /** A página saiu (excluída aqui ou em outro lugar): nada mais é gravado. */
  parada: boolean;
  gravando: boolean;
  falhou: boolean;
  falhasSeguidas: number;
  /** A próxima falha avisa mesmo no meio de uma série (a pessoa pediu para gravar). */
  avisar: boolean;
  /** Uma gravação de cada vez: abrir, texto, frase, título, campos e excluir entram nesta fila. */
  fila: Promise<unknown>;
  /** A gravação de texto que está na fila e ainda não leu o texto: quem pedir outra espera esta. */
  textoNaFila: Promise<void> | null;
  timer: ReturnType<typeof setTimeout> | null;
  timerDoRascunho: ReturnType<typeof setTimeout> | null;
  ultimoRascunho: number;
};

// A sessão mais nova de cada página é a dona do rascunho dela: uma gravação antiga que termina depois
// (sair e voltar à página logo em seguida) não apaga nem troca o rascunho da sessão nova.
const donos = new Map<string, Sessao>();

type Tela = {
  setPagina(p: PaginaCompleta | null): void;
  setLoading(v: boolean): void;
  setNaoExiste(v: boolean): void;
  setErroAoCarregar(v: boolean): void;
  setEstado(e: EstadoDaGravacao): void;
  setConflito(c: Conflito | null): void;
  subirVersao(): void;
  usuario(): string | undefined;
};

function criarMotor(tela: Tela) {
  let atual: Sessao | null = null;
  const naTela = (s: Sessao) => atual === s;
  const sujo = (s: Sessao) => s.texto !== s.salvo;
  // A frase vazia não conta: ela não é gravada, e ao sair do campo volta a última.
  const fraseSuja = (s: Sessao) => {
    const limpa = limparFrase(s.frase ?? "");
    return s.fraseMudou && limpa !== "" && limpa !== s.pagina?.quote;
  };

  const mostrar = (s: Sessao) => {
    if (naTela(s) && s.pagina) tela.setPagina({ ...s.pagina, content: s.texto, quote: s.frase ?? s.pagina.quote });
  };
  const mostrarEstado = (s: Sessao) => {
    if (!naTela(s)) return;
    const texto = sujo(s);
    const frase = fraseSuja(s);
    const falhou = (texto && s.falhou) || (frase && s.fraseFalhou);
    tela.setEstado(s.gravando ? "salvando" : falhou ? "erro" : texto || frase ? "pendente" : "salvo");
  };
  const doBanco = (s: Sessao, lida: PaginaCompleta): PaginaCompleta => {
    s.banco = lida;
    return { ...lida, ...s.pendentes };
  };
  const pararTimer = (s: Sessao) => {
    if (s.timer) clearTimeout(s.timer);
    s.timer = null;
  };
  const pararTimerDaFrase = (s: Sessao) => {
    if (s.timerDaFrase) clearTimeout(s.timerDaFrase);
    s.timerDaFrase = null;
  };
  const parar = (s: Sessao) => {
    s.parada = true;
    pararTimer(s);
    pararTimerDaFrase(s);
  };

  // Rascunho: o texto ainda não gravado, com a base dele. Sem nada a gravar, o rascunho some.
  const escreverRascunho = (s: Sessao) => {
    if (s.parada || donos.get(s.id) !== s) return;
    if (sujo(s)) guardarRascunho(s.id, { content: s.texto, base: s.base });
    else apagarRascunho(s.id);
  };
  const gravarRascunho = (s: Sessao) => {
    if (s.timerDoRascunho) clearTimeout(s.timerDoRascunho);
    s.timerDoRascunho = null;
    s.ultimoRascunho = Date.now();
    escreverRascunho(s);
  };
  const agendarRascunho = (s: Sessao) => {
    if (s.timerDoRascunho) return;
    const espera = s.ultimoRascunho + INTERVALO_DO_RASCUNHO - Date.now();
    if (espera <= 0) gravarRascunho(s);
    else s.timerDoRascunho = setTimeout(() => gravarRascunho(s), espera);
  };

  function enfileirar<T>(s: Sessao, tarefa: () => Promise<T>): Promise<T> {
    const p = s.fila.then(tarefa);
    s.fila = p.catch(() => undefined);
    return p;
  }

  const avisarFalha = (s: Sessao, mensagem: string) => {
    if (s.falhasSeguidas === 0 || s.avisar) toast.error(mensagem);
    s.falhasSeguidas++;
    s.avisar = false;
  };
  const falhar = (s: Sessao) => {
    s.falhou = true;
    avisarFalha(s, ERRO);
    gravarRascunho(s);
  };

  // Título ou campos gravados: se o banco ainda tem o texto em que nos baseamos, o `updated_at` novo é a
  // base. Se não tem (o texto mudou em outro lugar), a base fica a antiga e a próxima gravação do texto avisa.
  const adotar = (s: Sessao, linha: Gravada, campos: Partial<PaginaCompleta>) => {
    if (s.banco) s.banco = { ...s.banco, ...campos, ...datasDe(linha) };
    if (s.nova) {
      // Conflito aberto: a base do texto daqui não anda, senão o rascunho passaria a valer por cima da
      // versão de fora sem aviso. A versão do banco no aviso ganha o que acabou de ser gravado, e só anda
      // se o banco ainda tem o texto dela, para a escolha partir do banco como ele está.
      const updated_at = linha.content === s.nova.content ? linha.updated_at : s.nova.updated_at;
      s.nova = { ...s.nova, ...campos, ...datasDe(linha), updated_at };
      return;
    }
    if (linha.content !== s.salvo) return;
    s.base = linha.updated_at;
    if (s.pagina) s.pagina = { ...s.pagina, updated_at: linha.updated_at };
    // Fechar o app antes de o texto pendente gravar: com a base antiga, reabrir avisaria de um conflito falso.
    // Sem texto pendente, o rascunho que estiver no aparelho é de outra aba, e não se mexe nele.
    if (sujo(s)) escreverRascunho(s);
  };

  // Manda os campos (já na fila) e fica com o que o banco devolveu. Devolve o erro, ou nulo se gravou.
  const mandarCampos = async (s: Sessao, envio: Partial<PaginaCompleta>): Promise<string | null> => {
    const { data, error } = await supabase.from("notes").update(envio).eq("id", s.id).select(COLUNAS_DA_GRAVADA);
    const linha = (data as Gravada[] | null)?.[0];
    if (error || !linha) return error ? ERRO : NAO_EXISTE;
    // Um campo ainda na fila é mais novo do que a resposta.
    if (s.pagina) s.pagina = { ...s.pagina, ...envio, ...datasDe(linha), ...s.pendentes };
    adotar(s, linha, envio);
    return null;
  };

  const gravarTexto = async (s: Sessao, tentativa = 0): Promise<void> => {
    if (!s.carregada || s.parada || s.nova || !sujo(s)) {
      mostrarEstado(s);
      return;
    }
    if (!requireUser(tela.usuario())) {
      s.falhou = true;
      gravarRascunho(s);
      mostrarEstado(s);
      return;
    }
    const texto = s.texto;
    s.gravando = true;
    mostrarEstado(s);
    try {
      const { data, error } = await supabase
        .from("notes")
        .update({ content: texto })
        .eq("id", s.id)
        .eq("updated_at", s.base)
        .select("updated_at");
      if (error) {
        falhar(s);
        return;
      }
      const linha = (data as { updated_at: string }[] | null)?.[0];
      if (!linha) {
        await conferir(s, texto, tentativa);
        return;
      }
      s.base = linha.updated_at;
      s.salvo = texto;
      s.falhou = false;
      s.falhasSeguidas = 0;
      s.avisar = false;
      if (s.pagina) s.pagina = { ...s.pagina, updated_at: linha.updated_at };
      // O que a pessoa digitou durante a gravação continua no rascunho, já com a base nova.
      gravarRascunho(s);
      mostrar(s);
    } catch {
      falhar(s);
    } finally {
      s.gravando = false;
      mostrarEstado(s);
    }
  };

  // A gravação não achou a página na base: alguém gravou antes. Relê e decide.
  const conferir = async (s: Sessao, texto: string, tentativa: number) => {
    const { data, error } = await supabase.from("notes").select(COLUNAS).eq("id", s.id).maybeSingle();
    if (error) {
      falhar(s);
      return;
    }
    if (!data) {
      // Excluída em outro lugar: o rascunho fica no aparelho como estava; aqui, nada mais é gravado.
      gravarRascunho(s);
      parar(s);
      if (naTela(s)) tela.setNaoExiste(true);
      return;
    }
    const nova = data as PaginaCompleta;
    if (nova.content === texto || nova.content === s.salvo) {
      // O banco já tem o que mandamos (a resposta anterior se perdeu), ou em outro lugar mudaram só o
      // título ou os campos: não há o que escolher. A versão do banco vira a base e a gravação segue.
      s.pagina = doBanco(s, nova);
      s.base = nova.updated_at;
      s.salvo = nova.content;
      mostrar(s);
      if (!sujo(s)) {
        s.falhou = false;
        s.falhasSeguidas = 0;
        gravarRascunho(s);
        return;
      }
      if (tentativa < TENTATIVAS) {
        await gravarTexto(s, tentativa + 1);
        return;
      }
    }
    // O texto mudou em outro lugar: avisa em vez de sobrescrever. O rascunho continua preso à base em que
    // o texto se baseou, então fechar o app agora e abrir de novo avisa outra vez.
    s.nova = nova;
    gravarRascunho(s);
    if (naTela(s)) tela.setConflito({ nova, minha: s.texto });
  };

  const salvar = (s: Sessao, explicito = false): Promise<void> => {
    pararTimer(s);
    if (explicito) s.avisar = true;
    if (s.textoNaFila) return s.textoNaFila;
    const p = enfileirar(s, async () => {
      s.textoNaFila = null;
      await gravarTexto(s);
    });
    s.textoNaFila = p;
    return p;
  };

  // A frase é um campo: sem rascunho no aparelho e sem conferir a base, vale a última gravação. Mas, como no
  // texto, o que foi digitado só é lido na vez dela na fila, e um erro não desfaz o que está na tela.
  const gravarFrase = (s: Sessao): Promise<void> => {
    pararTimerDaFrase(s);
    return enfileirar(s, async () => {
      if (s.parada || !s.pagina || !fraseSuja(s)) {
        mostrarEstado(s);
        return;
      }
      if (!requireUser(tela.usuario())) {
        s.fraseFalhou = true;
        mostrarEstado(s);
        return;
      }
      const quote = limparFrase(s.frase ?? "");
      const anterior = s.pagina.quote;
      s.pagina = { ...s.pagina, quote };
      s.pendentes.quote = quote;
      s.fraseMudou = false;
      if (s.frase === quote) s.frase = null;
      s.gravando = true;
      mostrarEstado(s);
      const erro = await mandarCampos(s, { quote }).catch(() => ERRO);
      delete s.pendentes.quote;
      s.gravando = false;
      s.fraseFalhou = erro !== null;
      if (erro) {
        s.pagina = { ...s.pagina, quote: anterior };
        s.frase ??= quote;
        s.fraseMudou = true;
        avisarFalha(s, erro);
      } else {
        s.falhasSeguidas = 0;
        s.avisar = false;
      }
      mostrar(s);
      mostrarEstado(s);
    });
  };

  // Esconder o app, fechar a aba ou sair da tela: o rascunho vai na hora, e a gravação também. A frase vai
  // antes do texto: se o app fechar no meio, o texto está no rascunho e ela não.
  const descarregar = (s: Sessao) => {
    if (!s.carregada || s.parada) return;
    if (fraseSuja(s)) void gravarFrase(s);
    else pararTimerDaFrase(s);
    if (s.timerDoRascunho || sujo(s)) gravarRascunho(s);
    if (sujo(s)) void salvar(s);
    else pararTimer(s);
  };

  // Abrir (e recarregar): lê a página e decide o que fazer com o texto ainda não gravado.
  const carregar = async (s: Sessao) => {
    const { data, error } = await supabase.from("notes").select(COLUNAS).eq("id", s.id).maybeSingle();
    if (!naTela(s)) return;
    if (error) {
      // Erro de rede ou do banco não é "não existe": a tela oferece tentar de novo (recarregar).
      toast.error("Não deu para abrir a página.");
      tela.setErroAoCarregar(true);
      tela.setLoading(false);
      return;
    }
    tela.setErroAoCarregar(false);
    if (!data) {
      if (s.carregada) {
        gravarRascunho(s);
        parar(s);
      }
      tela.setNaoExiste(true);
      tela.setLoading(false);
      return;
    }
    const banco = data as PaginaCompleta;
    // O texto ainda não gravado: o da tela, se a página já estava aberta; senão, o rascunho do aparelho.
    const pendente = s.carregada ? (sujo(s) ? { content: s.texto, base: s.base } : null) : lerRascunho(s.id);
    const naTelaAntes = s.carregada ? s.texto : banco.content;
    s.pagina = doBanco(s, banco);
    s.base = banco.updated_at;
    s.salvo = banco.content;
    s.texto = banco.content;
    s.nova = null;
    s.falhou = false;
    s.falhasSeguidas = 0;
    s.carregada = true;
    tela.setConflito(null);
    tela.setNaoExiste(false);
    if (pendente && pendente.content !== banco.content) {
      // Ficou texto sem gravar (o app fechou no meio, ou a página está aberta): ele fica na tela.
      s.texto = pendente.content;
      if (pendente.base === banco.updated_at) void salvar(s);
      else {
        // O banco mudou depois daquele texto: a pessoa escolhe.
        s.base = pendente.base;
        s.nova = banco;
        tela.setConflito({ nova: banco, minha: pendente.content });
      }
    }
    // Guarda o que falta gravar com a base certa, ou apaga o rascunho que ficou igual ao banco (sem contar
    // no intervalo do rascunho: o primeiro toque depois de abrir vai para o aparelho na hora).
    escreverRascunho(s);
    if (fraseSuja(s)) void gravarFrase(s);
    if (s.texto !== naTelaAntes) tela.subirVersao();
    mostrar(s);
    mostrarEstado(s);
    tela.setLoading(false);
  };

  // Tentar de novo depois de um erro ao abrir (ou reler a página aberta, sem perder o que falta gravar).
  const recarregar = async (): Promise<void> => {
    const s = atual;
    if (!s) return;
    if (!s.carregada) {
      tela.setErroAoCarregar(false);
      tela.setLoading(true);
    }
    await enfileirar(s, () => carregar(s));
  };

  const abrir = (id: string): Sessao => {
    const s: Sessao = {
      id, carregada: false, pagina: null, banco: null, pendentes: {}, texto: "", salvo: "", base: "", frase: null,
      fraseMudou: false, fraseFalhou: false, timerDaFrase: null, nova: null, parada: false, gravando: false, falhou: false,
      falhasSeguidas: 0, avisar: false, fila: Promise.resolve(), textoNaFila: null, timer: null, timerDoRascunho: null,
      ultimoRascunho: 0,
    };
    atual = s;
    donos.set(id, s);
    tela.setPagina(null);
    tela.setLoading(true);
    tela.setNaoExiste(false);
    tela.setErroAoCarregar(false);
    tela.setConflito(null);
    tela.setEstado("salvo");
    void enfileirar(s, () => carregar(s));
    return s;
  };

  const fechar = (s: Sessao) => {
    descarregar(s);
    if (atual === s) atual = null;
    // Depois da última gravação desta sessão, ela deixa de ser a dona do rascunho.
    void s.fila.then(() => {
      if (donos.get(s.id) === s) donos.delete(s.id);
    });
  };

  const semPagina = () => {
    atual = null;
    tela.setPagina(null);
    tela.setConflito(null);
    tela.setEstado("salvo");
    tela.setNaoExiste(true);
    tela.setErroAoCarregar(false);
    tela.setLoading(false);
  };

  const mudarTexto = (md: string) => {
    const s = atual;
    if (!s || !s.carregada || s.parada || md === s.texto) return;
    s.texto = md;
    s.falhou = false;
    mostrar(s);
    agendarRascunho(s);
    pararTimer(s);
    s.timer = setTimeout(() => {
      s.timer = null;
      void salvar(s);
    }, ESPERA_PARA_GRAVAR);
    mostrarEstado(s);
  };

  const mudarFrase = (texto: string) => {
    const s = atual;
    if (!s?.pagina || s.parada || texto === (s.frase ?? s.pagina.quote)) return;
    s.frase = texto;
    s.fraseMudou = true;
    s.fraseFalhou = false;
    mostrar(s);
    pararTimerDaFrase(s);
    s.timerDaFrase = setTimeout(() => void gravarFrase(s), ESPERA_PARA_GRAVAR);
    mostrarEstado(s);
  };

  // Ao sair do campo, a tela mostra a frase como ela é guardada; vazia, volta a última gravada.
  const sairDaFrase = () => {
    const s = atual;
    if (!s || s.parada || s.frase === null) return;
    s.frase = fraseSuja(s) ? limparFrase(s.frase) : null;
    mostrar(s);
    void gravarFrase(s);
  };

  const salvarAgora = async (): Promise<void> => {
    const s = atual;
    if (!s || !s.carregada) return;
    if (s.timerDoRascunho || sujo(s)) gravarRascunho(s);
    await Promise.all([gravarFrase(s), salvar(s, true)]);
  };

  const resolverConflito = async (escolha: "nova" | "minha"): Promise<void> => {
    const s = atual;
    if (!s || !s.nova) return;
    const nova = s.nova;
    s.nova = null;
    s.pagina = doBanco(s, nova);
    s.base = nova.updated_at;
    s.salvo = nova.content;
    tela.setConflito(null);
    if (escolha === "nova") {
      s.texto = nova.content;
      s.falhou = false;
      pararTimer(s);
      gravarRascunho(s);
      tela.subirVersao();
      mostrar(s);
      mostrarEstado(s);
      return;
    }
    // Manter a minha: o texto daqui vai por cima da versão nova (com a base dela).
    gravarRascunho(s);
    mostrar(s);
    await salvar(s, true);
  };

  // Campos e tipo: mudam na tela na hora e, com erro, voltam ao que o banco tem.
  const gravarCampos = async (s: Sessao | null, envio: Partial<PaginaCompleta>): Promise<boolean> => {
    if (!s || !s.carregada || !s.pagina) return false;
    if (!requireUser(tela.usuario())) return false;
    const chaves = Object.keys(envio) as (keyof PaginaCompleta)[];
    s.pagina = { ...s.pagina, ...envio };
    Object.assign(s.pendentes, envio);
    mostrar(s);
    return enfileirar(s, async () => {
      try {
        if (s.parada) return false;
        const erro = await mandarCampos(s, envio);
        if (erro) {
          // Menos o campo que já mudou de novo na tela: esse espera a gravação dele.
          const minhas = chaves.filter((k) => s.pendentes[k] === envio[k]);
          if (s.pagina && s.banco) s.pagina = { ...s.pagina, ...soAsChaves(s.banco, minhas) };
          toast.error(erro);
        }
        mostrar(s);
        return erro === null;
      } finally {
        // Sai da lista o que ainda é desta gravação (uma mudança mais nova da mesma chave continua).
        for (const k of chaves) if (s.pendentes[k] === envio[k]) delete s.pendentes[k];
      }
    });
  };

  const atualizar = (campos: Partial<CamposDaPagina>): Promise<boolean> => {
    const envio: Partial<CamposDaPagina> = { ...campos };
    const p = atual?.pagina;
    if (p && campos.url && !p.cover && campos.cover === undefined) {
      const capa = capaDoYoutube(campos.url);
      if (capa) envio.cover = capa;
    }
    return gravarCampos(atual, envio);
  };

  // Só entre nota e conteúdo: livro e frase não mudam de tipo.
  const mudarTipo = async (kind: TipoDePagina): Promise<boolean> => {
    const antes = atual?.pagina?.kind;
    if (antes === "livro" || antes === "frase" || kind === "livro" || kind === "frase") return false;
    if (antes === kind) return true;
    if (kind !== "conteudo") return gravarCampos(atual, { kind, status: null, source: null });
    // "Aula de" é só da nota: no conteúdo o dia ficaria guardado sem aparecer em lugar nenhum.
    return gravarCampos(atual, { kind, status: "quero", ...(atual?.pagina?.class_day ? { class_day: null } : {}) });
  };

  const renomear = async (title: string): Promise<string | null> => {
    const s = atual;
    if (!s || !s.carregada) return ERRO;
    if (!requireUser(tela.usuario())) return ERRO;
    return enfileirar(s, async () => {
      if (s.parada) return NAO_EXISTE;
      const { data, error } = await supabase.rpc("rename_note", { p_note_id: s.id, p_title: title });
      if (error) {
        const code = (error as { code?: string }).code;
        if (code === "23505") return "Já existe uma página com esse nome.";
        if (code === "P0002") return NAO_EXISTE;
        return ERRO;
      }
      const linha = data as (Gravada & { title: string }) | null;
      if (!linha) return ERRO;
      if (s.pagina) s.pagina = { ...s.pagina, title: linha.title };
      adotar(s, linha, { title: linha.title });
      mostrar(s);
      return null;
    });
  };

  // As frases que vieram daqui vão ficar sem a origem: "quem disse" guarda o autor desta página, ou o título.
  // Devolve false se não deu para guardar.
  const guardarAutorNasFrases = async (p: PaginaCompleta): Promise<boolean> => {
    if (p.kind === "frase") return true;
    if (p.kind === "nota") {
      // Uma nota só tem frases se já foi conteúdo: quase nunca há o que gravar.
      const { data, error } = await supabase.from("notes").select("id").eq("source_note_id", p.id).is("author", null).limit(1);
      if (error) return false;
      if (!data?.length) return true;
    }
    const { error } = await supabase.from("notes").update({ author: p.author ?? p.title }).eq("source_note_id", p.id).is("author", null);
    return !error;
  };

  // Excluir apaga a página e depois a capa guardada no armazenamento (chamada 19). Uma falha ao apagar o
  // arquivo não desfaz a exclusão: o arquivo só fica sem uso.
  const excluir = async (): Promise<boolean> => {
    const s = atual;
    if (!s || !s.carregada) return false;
    if (!requireUser(tela.usuario())) return false;
    return enfileirar(s, async () => {
      if (s.pagina && !(await guardarAutorNasFrases(s.pagina))) {
        toast.error(ERRO);
        return false;
      }
      const { error } = await supabase.from("notes").delete().eq("id", s.id);
      if (error) {
        toast.error(ERRO);
        return false;
      }
      parar(s);
      if (s.timerDoRascunho) clearTimeout(s.timerDoRascunho);
      s.timerDoRascunho = null;
      apagarRascunho(s.id);
      const capa = s.pagina?.cover;
      if (capa && ehArquivo(capa)) {
        try {
          await supabase.storage.from("conhecimento").remove([caminhoDoArquivo(capa)]);
        } catch {
          // a página já saiu; o arquivo fica sem uso
        }
      }
      return true;
    });
  };

  return {
    abrir, fechar, descarregar, semPagina, recarregar,
    mudarTexto, mudarFrase, sairDaFrase, salvarAgora, resolverConflito, atualizar, mudarTipo, renomear, excluir,
  };
}

// A página aberta: lê inteira, grava o texto sozinha (1 s depois de parar de digitar, ao esconder o app e
// ao sair), guarda o rascunho no aparelho e avisa quando o banco mudou em outro lugar (chamadas 17, 18 e 28).
export function usePagina(id: string | undefined) {
  const { user } = useAuth();
  const [pagina, setPagina] = useState<PaginaCompleta | null>(null);
  const [loading, setLoading] = useState(true);
  const [naoExiste, setNaoExiste] = useState(false);
  const [erroAoCarregar, setErroAoCarregar] = useState(false);
  const [estado, setEstado] = useState<EstadoDaGravacao>("salvo");
  const [versaoDoTexto, setVersaoDoTexto] = useState(0);
  const [conflito, setConflito] = useState<Conflito | null>(null);
  const usuario = useRef(user?.id);
  useEffect(() => {
    usuario.current = user?.id;
  }, [user?.id]);
  const [motor] = useState(() =>
    criarMotor({
      setPagina, setLoading, setNaoExiste, setErroAoCarregar, setEstado, setConflito,
      subirVersao: () => setVersaoDoTexto((v) => v + 1),
      usuario: () => usuario.current,
    }),
  );

  useEffect(() => {
    if (!id) {
      motor.semPagina();
      return;
    }
    const s = motor.abrir(id);
    const aoEsconder = () => {
      if (document.visibilityState === "hidden") motor.descarregar(s);
    };
    const aoSair = () => motor.descarregar(s);
    document.addEventListener("visibilitychange", aoEsconder);
    window.addEventListener("pagehide", aoSair);
    return () => {
      document.removeEventListener("visibilitychange", aoEsconder);
      window.removeEventListener("pagehide", aoSair);
      motor.fechar(s);
    };
  }, [id, motor]);

  return {
    pagina,
    loading,
    naoExiste,
    erroAoCarregar,
    estado,
    versaoDoTexto,
    conflito,
    mudarTexto: motor.mudarTexto,
    mudarFrase: motor.mudarFrase,
    sairDaFrase: motor.sairDaFrase,
    salvarAgora: motor.salvarAgora,
    renomear: motor.renomear,
    atualizar: motor.atualizar,
    mudarTipo: motor.mudarTipo,
    excluir: motor.excluir,
    resolverConflito: motor.resolverConflito,
    recarregar: motor.recarregar,
  };
}
