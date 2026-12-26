import { useCallback, useEffect, useMemo, useRef } from "react";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { requireUser } from "@/lib/authGuard";
import { MAXIMO_DE_ARQUIVOS, type ArquivoPronto } from "../lib/arquivos";
import { cifrarArquivo, cifrarDocumento, decifrarArquivo, decifrarDocumento, type ArquivoGuardado, type Bytes, type ConteudoDoDocumento } from "../lib/cofre";
import { ehFalha } from "../lib/cofreBanco";
import type { Antecedencia, DadosDoDocumento, DocumentoNaTela, TipoDeDocumento } from "../lib/documentos";
import * as banco from "../lib/documentosBanco";
import type { DocumentoAVista, LinhaDoDocumento } from "../lib/documentosBanco";
import { chaveDaLinha, useLinhasDoCofre, type Montar, type TabelaDoCofre } from "./useLinhasDoCofre";

const TABELA: TabelaDoCofre<LinhaDoDocumento, ConteudoDoDocumento, DocumentoAVista> = {
  ler: banco.lerDocumentos,
  inserir: banco.inserirDocumento,
  atualizar: banco.atualizarDocumento,
  // Só vale o arquivo que está nos dois lados: na lista cifrada e na coluna que o banco vigia.
  decifrar: async (l, s) => {
    const c = await decifrarDocumento(l, s);
    return { ...c, arquivos: c.arquivos.filter((a) => l.files.includes(a.id)) };
  },
  cifrar: cifrarDocumento,
};

export type Gravacao = {
  /** Nasce com o formulário: tentar de novo não cria outro. */
  id: string;
  /** O documento por cima do qual grava, como está agora na tela; sem ele, cria. */
  sobre: DocumentoNaTela | null;
  dados: DadosDoDocumento;
  /** Nome novo de um arquivo que fica. */
  nomes: Record<string, string>;
  /** Os que saem, e também os que ele pôs e tirou neste formulário. */
  tirados: string[];
  postos: ArquivoPronto[];
};
export type Resultado =
  | { estado: "ok" | "conflito" | "incerto" | "trancou" }
  /** O texto é do formulário, não de um toast: pode ter nome de arquivo. */
  | { estado: "erro"; texto: string }
  | { estado: "demais"; tirar: number }
  /** Estes já saíram de um documento em outro aparelho, e podem não existir mais. */
  | { estado: "apagados"; ids: string[] };

const NAO_SALVOU = "Não deu para salvar. Tente de novo.";
const iguais = (a: Bytes, b: Bytes) => a.length === b.length && a.every((x, i) => x === b[i]);

// Os dados da tela Documentos, sobre a base comum do cofre. A ordem de uma gravação é o que protege os arquivos:
// envia os novos, grava o documento e, só com ele confirmado, apaga os que saíram.
export function useDocumentos() {
  const { user } = useAuth();
  const { linhas, conteudos, refSessao, gravar, tirarLinha, ...base } = useLinhasDoCofre(TABELA);
  /** Os que o armazenamento já tem, para a segunda tentativa não enviar de novo. */
  const enviados = useRef(new Set<string>());
  /** Os que já foram num pedido de gravação: podem estar num documento mesmo sem a tela saber. */
  const mandados = useRef(new Set<string>());
  const gravando = useRef(0);

  // O que ficou para trás numa vez anterior. Não precisa do cofre aberto.
  useEffect(() => {
    void banco.limparLixo();
  }, []);

  const documentos = useMemo(
    () =>
      linhas.map((l): DocumentoNaTela => {
        const c = conteudos?.get(chaveDaLinha(l)) ?? null;
        return {
          id: l.id,
          version: l.version,
          tipo: l.kind as TipoDeDocumento,
          nome: l.name,
          vencimento: l.expires_on,
          avisos: l.remind_before as Antecedencia[],
          onde: l.place,
          quantosArquivos: c ? c.arquivos.length : l.files.length,
          conteudo: c,
          falhou: conteudos?.get(chaveDaLinha(l)) === null,
        };
      }),
    [linhas, conteudos],
  );

  /**
   * Largou o formulário: apaga o que ele já tinha enviado. Só o que nunca foi num pedido de gravação, ou o que uma
   * releitura prova não estar em documento nenhum. Na dúvida, sobra um arquivo cifrado que ninguém vê.
   */
  const desistir = async (postos: string[]): Promise<void> => {
    const s = refSessao.current;
    const alvo = postos.filter((id) => enviados.current.has(id));
    if (!s || !user || gravando.current > 0 || alvo.length === 0) return;
    if (alvo.some((id) => mandados.current.has(id))) {
      const agora = await banco.lerDocumentos();
      if (ehFalha(agora) || gravando.current > 0 || agora.some((d) => d.files.some((f) => alvo.includes(f)))) return;
    }
    if (await banco.apagarArquivos(alvo.map((id) => banco.caminho(user.id, s.cofreId, id)))) for (const id of alvo) enviados.current.delete(id);
  };

  const enviarEGravar = async (g: Gravacao, aoEnviar: (n: number, total: number) => void): Promise<Resultado> => {
    const s = refSessao.current;
    if (!s || !user) return { estado: "trancou" };
    if (g.sobre && !g.sobre.conteudo) return { estado: "erro", texto: "O que está guardado neste documento não abriu. Recarregue a tela." };

    let demais = 0;
    // Roda sobre a lista de agora no banco, nunca a que o formulário leu ao abrir.
    const montar: Montar<ConteudoDoDocumento, DocumentoAVista> = (atual) => {
      if (g.sobre && !atual) return { parar: "não abriu" };
      const ficam = (atual?.arquivos ?? [])
        .filter((a) => !g.tirados.includes(a.id) && !g.postos.some((p) => p.id === a.id))
        .map((a) => ({ ...a, nome: g.nomes[a.id] ?? a.nome }));
      const arquivos: ArquivoGuardado[] = [...ficam, ...g.postos.map(({ id, nome, tipo, bytes }) => ({ id, nome, tipo, tamanho: bytes.length }))];
      demais = arquivos.length - MAXIMO_DE_ARQUIVOS;
      if (demais > 0) return { parar: "demais" };
      const { numero, emissao, notas, ...d } = g.dados;
      return {
        conteudo: { numero, emissao, notas, arquivos },
        campos: { kind: d.tipo, name: d.nome, expires_on: d.vencimento, remind_before: d.avisos, place: d.onde, files: arquivos.map((a) => a.id) },
      };
    };
    montar(g.sobre?.conteudo ?? null);
    if (demais > 0) return { estado: "demais", tirar: demais };

    const faltam = g.postos.filter((p) => !enviados.current.has(p.id));
    for (const [i, p] of faltam.entries()) {
      aoEnviar(i + 1, faltam.length);
      const naoFoi: Resultado = { estado: "erro", texto: `Não deu para enviar “${p.nome}”. Nada foi salvo. Tente de novo.` };
      // Um PDF grande pode não caber na memória do celular na hora de cifrar.
      const cifrado = await cifrarArquivo(p.bytes, g.id, p.id, s).catch(() => null);
      if (!cifrado) return naoFoi;
      const volta = await decifrarArquivo(cifrado, g.id, p.id, s).catch(() => null);
      if (!volta || !iguais(volta, p.bytes)) return { estado: "erro", texto: `“${p.nome}” não passou na conferência. Nada foi salvo. Tente de novo.` };
      if (refSessao.current !== s) return { estado: "trancou" };
      const foi = await banco.enviarArquivo(banco.caminho(user.id, s.cofreId, p.id), cifrado);
      if (foi) enviados.current.add(p.id);
      if (refSessao.current !== s) return { estado: "trancou" };
      if (!foi) return naoFoi;
    }

    for (const p of g.postos) mandados.current.add(p.id);
    const r = await gravar(g.id, g.sobre && { versao: g.sobre.version, conteudo: g.sobre.conteudo }, montar);
    if (r.estado === "parou") return demais > 0 ? { estado: "demais", tirar: demais } : { estado: "conflito" };
    if (r.estado !== "erro") return { estado: r.estado };
    if (r.codigo === banco.JA_APAGADO) {
      const ids = await banco.quaisSairam(g.postos.map((p) => p.id));
      if (ids?.length) return { estado: "apagados", ids };
    }
    // Sem texto, a base já disse o que houve: o cofre trancou.
    return r.texto === null ? { estado: "trancou" } : { estado: "erro", texto: r.texto ?? NAO_SALVOU };
  };

  /** `aoEnviar` recebe "1 de 2" antes de cada arquivo que ainda não subiu. */
  const salvar = async (g: Gravacao, aoEnviar: (n: number, total: number) => void): Promise<Resultado> => {
    gravando.current++;
    let r: Resultado;
    try {
      r = await enviarEGravar(g, aoEnviar);
    } finally {
      gravando.current--;
    }
    if (r.estado === "ok") {
      void banco.limparLixo();
      void desistir(g.tirados);
    }
    return r;
  };

  const excluir = async (id: string): Promise<boolean> => {
    if (!requireUser(user?.id)) return false;
    if (!(await banco.apagarDocumento(id))) {
      toast.error("Não deu para excluir. Tente de novo.");
      return false;
    }
    tirarLinha(id);
    void banco.limparLixo();
    return true;
  };

  /** Lança se não veio, se não abriu ou se o cofre trancou no caminho. */
  const baixarArquivo = useCallback(
    async (documentoId: string, a: ArquivoGuardado): Promise<Bytes> => {
      const s = refSessao.current;
      if (!s || !user) throw new Error("O cofre está trancado.");
      const aberto = await decifrarArquivo(await banco.baixarArquivo(banco.caminho(user.id, s.cofreId, a.id)), documentoId, a.id, s);
      if (refSessao.current !== s) throw new Error("O cofre trancou.");
      return aberto;
    },
    [user, refSessao],
  );

  return { ...base, documentos, salvar, desistir, excluir, baixarArquivo };
}
export type UseDocumentos = ReturnType<typeof useDocumentos>;
