import { useRef, useState } from "react";

import { toast } from "@/components/ui/sonner";
import { MAXIMO_DE_ARQUIVOS, type ArquivoPronto } from "../lib/arquivos";
import type { DadosDoDocumento, DocumentoNaTela } from "../lib/documentos";
import { avisarEFicar, useAvisoSeSumir } from "./useAvisoSeSumir";
import type { UseDocumentos } from "./useDocumentos";

/** O que o formulário mudou nos arquivos. Em `tirados` entram também os que ele pôs e tirou. */
export type MudancaNosArquivos = { nomes: Record<string, string>; tirados: string[]; postos: ArquivoPronto[] };
type Situacao = { tipo: "parado" | "conflito" | "incerto" } | { tipo: "problema"; texto: string };

const PERDIDO = "O documento que você estava preenchendo não foi salvo.";
const DUVIDA = "Não deu para saber se salvou. Confira quando a conexão voltar.";
const guardadosDe = (d: DocumentoNaTela | undefined) => d?.conteudo?.arquivos ?? [];

// O envio de um formulário de documento, do primeiro toque em Salvar até valer ou ele desistir: o progresso, o que
// mudou em outro aparelho, a conexão que caiu e os arquivos que subiram para nada. Igual em Novo, Editar e Já renovei.
export function useGravacaoDeDocumento({
  id,
  base,
  atual,
  mexeu,
  salvou,
  api,
  onSalvo,
  onFechar,
}: {
  /** Nasce com o formulário: tentar de novo não cria outro. */
  id: string;
  /** O documento como estava ao abrir; sem ele, é um novo. */
  base: DocumentoNaTela | undefined;
  /** O mesmo documento como está agora na tela; sem ele, não existe (mais). */
  atual: DocumentoNaTela | undefined;
  /** Algum campo mudou. Os arquivos contam à parte. */
  mexeu: boolean;
  /** "Documento salvo." */
  salvou: string;
  api: Pick<UseDocumentos, "salvar" | "desistir">;
  onSalvo: () => void;
  onFechar: () => void;
}) {
  const [arquivos, setArquivos] = useState<MudancaNosArquivos>({ nomes: {}, tirados: [], postos: [] });
  const [situacao, setSituacao] = useState<Situacao>({ tipo: "parado" });
  /** Já sabe que mudou em outro aparelho: daí em diante, grava por cima do que está lá. */
  const [sabe, setSabe] = useState(false);
  const [enviando, setEnviando] = useState<string | null>(null);
  // Aqui, e não no campo: a pergunta ao fechar tira o campo da tela, e ele pode voltar com o preparo no meio.
  const [preparando, setPreparando] = useState(false);
  /** Os arquivos que não entraram, com o motivo. */
  const [recusas, setRecusas] = useState<string[]>([]);
  /** Tentou salvar com um arquivo sem nome. */
  const [cobrarNomes, setCobrarNomes] = useState(false);
  const [perguntando, setPerguntando] = useState(false);
  // O ref, e não o estado: o segundo toque chega antes do próximo desenho.
  const ocupado = useRef(false);

  const fonte = sabe ? atual : base;
  const guardados = guardadosDe(fonte);
  const mudou = mexeu || preparando || arquivos.postos.length > 0 || arquivos.tirados.length > 0 || Object.keys(arquivos.nomes).length > 0;
  const incerto = situacao.tipo === "incerto";
  const saida = useAvisoSeSumir(enviando ? null : incerto ? DUVIDA : mudou ? PERDIDO : null);

  /** Todo arquivo tem nome? Se não, os campos em branco passam a dizer. */
  const conferirNomes = () => {
    const ficam = guardados.filter((a) => !arquivos.tirados.includes(a.id)).map((a) => arquivos.nomes[a.id] ?? a.nome);
    const falta = [...ficam, ...arquivos.postos.map((p) => p.nome)].some((nome) => !nome.trim());
    setCobrarNomes(falta);
    return !falta;
  };
  const gravar = async (dados: DadosDoDocumento, tirarTambem: string[] = []) => {
    if (ocupado.current) return;
    ocupado.current = true;
    setEnviando("Salvando…");
    setSituacao({ tipo: "parado" });
    const { tirados, postos } = arquivos;
    const nomes = Object.fromEntries(Object.entries(arquivos.nomes).map(([a, nome]) => [a, nome.trim()]));
    const r = await api.salvar(
      { id, sobre: fonte ?? null, dados, nomes, tirados: [...tirados, ...tirarTambem], postos: postos.map((p) => ({ ...p, nome: p.nome.trim() })) },
      (n, total) => setEnviando(total === 1 ? "Enviando…" : `Enviando ${n} de ${total}…`),
    );
    ocupado.current = false;
    if (r.estado === "ok") toast.success(salvou);
    if (saida.sumiu()) {
      if (r.estado !== "ok") avisarEFicar(r.estado === "incerto" ? DUVIDA : PERDIDO);
      return;
    }
    setEnviando(null);
    const problema = (texto: string) => setSituacao({ tipo: "problema", texto });
    if (r.estado === "ok") {
      saida.decidir();
      onSalvo();
    } else if (r.estado === "conflito") {
      setSabe(true);
      setSituacao({ tipo: "conflito" });
    } else if (r.estado === "incerto") {
      setSituacao({ tipo: "incerto" });
    } else if (r.estado === "erro") {
      problema(r.texto);
    } else if (r.estado === "demais") {
      problema(`Cabem ${MAXIMO_DE_ARQUIVOS} arquivos por documento. Tire ${r.tirar} para salvar.`);
    } else if (r.estado === "apagados") {
      const quais = postos.filter((p) => r.ids.includes(p.id)).map((p) => `“${p.nome}”`);
      setArquivos((a) => ({ ...a, postos: a.postos.filter((p) => !r.ids.includes(p.id)), tirados: [...a.tirados, ...r.ids] }));
      problema(`${quais.join(", ")} já ${quais.length === 1 ? "tinha sido apagado" : "tinham sido apagados"} em outro aparelho. Escolha de novo.`);
    }
    // "trancou": a tela já tirou a janela, e o aviso saiu com ela.
  };

  const descartar = () => {
    saida.decidir();
    // O que já estava no documento fica: só o que este formulário pôs.
    const dele = new Set(guardadosDe(base).map((a) => a.id));
    void api.desistir([...arquivos.postos.map((p) => p.id), ...arquivos.tirados.filter((t) => !dele.has(t))]);
    onFechar();
  };

  return {
    arquivos,
    setArquivos,
    situacao,
    enviando,
    preparando,
    setPreparando,
    recusas,
    setRecusas,
    /** O formulário já não existe: trancou, ou ele descartou. */
    acabou: saida.sumiu,
    cobrarNomes,
    conferirNomes,
    /** O documento por cima do qual grava; indefinido se cria. */
    fonte,
    /** Os arquivos que já estão nele, com os que este formulário vai tirar. */
    guardados,
    /** Os que ele ia manter, e que já não estão lá. */
    sairam: sabe && fonte?.conteudo ? guardadosDe(base).filter((a) => !arquivos.tirados.includes(a.id) && !guardados.some((g) => g.id === a.id)) : [],
    /** Existe em outra versão, que ainda está abrindo. */
    abrindo: sabe && !!fonte && !fonte.conteudo && !fonte.falhou,
    excluido: sabe && !fonte,
    gravar,
    perguntando,
    voltar: () => setPerguntando(false),
    fechar: () => {
      if (ocupado.current) return;
      if (mudou || incerto) setPerguntando(true);
      else onFechar();
    },
    descartar,
    duvida: incerto ? DUVIDA : null,
  };
}
export type GravacaoDeDocumento = ReturnType<typeof useGravacaoDeDocumento>;
