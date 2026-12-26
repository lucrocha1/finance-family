import { useEffect, useMemo, useRef, useState } from "react";
import { CloudOff, FileText, Plus, SearchX } from "lucide-react";

import { EmptyState } from "@/components/base/EmptyState";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { useItemNaRota } from "@/hooks/useItemNaRota";
import { useToday } from "@/hooks/useToday";
import { cn } from "@/lib/utils";
import { BarraDoCofre } from "../components/cofre/BarraDoCofre";
import { Cortina } from "../components/cofre/Cortina";
import type { Foco } from "../components/cofre/FormularioDaSenha";
import { Pergunta } from "../components/cofre/Janela";
import { JanelasDoCofre, type JanelaDoCofre } from "../components/cofre/JanelasDoCofre";
import { JanelaDocumento } from "../components/documentos/JanelaDocumento";
import { JanelaRenovar } from "../components/documentos/JanelaRenovar";
import { ListaDeDocumentos } from "../components/documentos/ListaDeDocumentos";
import { PainelDoDocumento } from "../components/documentos/PainelDoDocumento";
import { useCofre } from "../hooks/useCofre";
import { useContar } from "../hooks/useContar";
import { useDocumentos } from "../hooks/useDocumentos";
import { useLargo } from "../hooks/useLargo";
import { estaVencendo, filtrar, type DocumentoNaTela } from "../lib/documentos";

// Documentos: vencimento, lugar e os arquivos, no mesmo cofre dos Logins.
// Desenho: docs/superpowers/specs/2026-12-25-flow-vida-documentos-design.md. O nome, o tipo, o vencimento, os avisos
// e o lugar ficam à vista (a rotina dos avisos precisa deles); o resto só existe em claro na memória, com o cofre
// aberto: nunca em log, cache, armazenamento do aparelho ou endereço.

/** O que se faz com um documento, e só com o cofre aberto. */
type Acao = { tipo: "novo" } | { tipo: "editar" | "renovar" | "excluir"; id: string };
type JanelaAberta =
  | { tipo: JanelaDoCofre }
  /** O id nasce com o formulário: tentar de novo não cria outro. */
  | { tipo: "novo"; id: string }
  /** O documento como estava ao abrir a janela. */
  | { tipo: "editar" | "renovar" | "excluir"; documento: DocumentoNaTela };

const TEXTOS = {
  trancado: "Nome, vencimento e lugar ficam à vista. Número, arquivos e notas estão cifrados.",
  trancadoCurto: "Só para número e arquivos.",
  destravado: "É o mesmo cofre dos Logins. Tranca depois de 15 minutos sem uso.",
};
const quantosVao = (n: number) => (n === 0 ? "Não tem volta." : `${n === 1 ? "O arquivo vai" : `Os ${n} arquivos vão`} junto. Não tem volta.`);

const DocumentosPage = () => {
  const api = useDocumentos();
  const { sessao } = useCofre();
  const painel = useItemNaRota("documento");
  const largo = useLargo();
  const hoje = useToday();
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<"todos" | "vencendo">("todos");
  const [janela, setJanela] = useState<JanelaAberta | null>(null);
  const [depois, setDepois] = useState<Acao | null>(null);
  const senhaNaBarra = useRef<Foco>(null);
  const senhaNoPainel = useRef<Foco>(null);
  const logins = useContar("logins", janela?.tipo === "apagar");

  const { aberto, documentos, cofre, carregando, erro } = api;
  const vencendo = useMemo(() => documentos.filter((d) => estaVencendo(d, hoje)).length, [documentos, hoje]);
  // "Vencendo" some quando não há nenhum.
  const filtroQueVale = vencendo === 0 ? "todos" : filtro;
  const visiveis = useMemo(() => filtrar(documentos, busca, filtroQueVale === "vencendo", hoje), [documentos, busca, filtroQueVale, hoje]);
  const selecionado = painel.aberta ? documentos.find((d) => d.id === painel.aberta) : undefined;
  const { tirar } = painel;

  // Trancou: as janelas fecham e o que ia ser feito é esquecido. O painel fica, na forma trancada.
  useEffect(() => {
    if (sessao) return;
    setJanela(null);
    setDepois(null);
  }, [sessao]);

  // Fechou o painel ou foi ver outro documento: desistiu do que ia fazer quando destravasse.
  useEffect(() => setDepois(null), [painel.aberta]);

  // O documento do endereço não existe (mais).
  const sumiu = !carregando && !erro && !!painel.aberta && !selecionado;
  useEffect(() => {
    if (sumiu) tirar();
  }, [sumiu, tirar]);

  const pedirSenha = () => (senhaNoPainel.current ?? senhaNaBarra.current)?.focus();
  const comOCofreAberto = (acao: Acao) => {
    setDepois(acao);
    if (!sessao) pedirSenha();
  };
  // Aberto, segue o que ia fazer; trancado, espera destravar.
  useEffect(() => {
    if (!aberto || !depois) return;
    if (depois.tipo === "novo") {
      setJanela({ tipo: "novo", id: crypto.randomUUID() });
      return setDepois(null);
    }
    const documento = documentos.find((d) => d.id === depois.id);
    // A versão nova dele ainda está abrindo.
    if (documento && !documento.conteudo && !documento.falhou) return;
    // Um que não abre só pode ser excluído: editar gravaria por cima do que ninguém leu.
    if (documento && (documento.conteudo || depois.tipo === "excluir")) setJanela({ tipo: depois.tipo, documento });
    setDepois(null);
  }, [aberto, depois, documentos]);

  const limpar = () => {
    setBusca("");
    setFiltro("todos");
  };
  const excluir = (d: DocumentoNaTela) => {
    setJanela(null);
    void api.excluir(d.id).then((foi) => foi && toast.success("Documento excluído."));
  };

  if (carregando) return <PageSkeleton withHeader={false} />;
  if (erro) {
    return (
      <EmptyState
        icon={CloudOff}
        title="Não deu para abrir os documentos. Eles precisam de internet."
        action={
          <Button type="button" variant="outline" onClick={() => void api.recarregar()}>
            Tentar de novo
          </Button>
        }
      />
    );
  }

  const fechar = () => setJanela(null);
  // Com a busca ligada, o documento novo poderia não aparecer.
  const salvouNovo = () => {
    limpar();
    fechar();
  };
  const atualDe = (d: DocumentoNaTela) => documentos.find((x) => x.id === d.id);
  const doFormulario = { hoje, api, onFechar: fechar };
  const janelas = (
    <>
      <Cortina />
      <JanelasDoCofre
        janela={janela?.tipo}
        onJanela={(tipo) => setJanela(tipo && { tipo })}
        api={api}
        quantos={{ logins, documentos: documentos.length }}
      />
      {aberto && janela?.tipo === "novo" && (
        <JanelaDocumento key={janela.id} id={janela.id} atual={documentos.find((d) => d.id === janela.id)} {...doFormulario} onSalvo={salvouNovo} />
      )}
      {aberto && janela?.tipo === "editar" && (
        <JanelaDocumento id={janela.documento.id} documento={janela.documento} atual={atualDe(janela.documento)} {...doFormulario} onSalvo={fechar} />
      )}
      {aberto && janela?.tipo === "renovar" && (
        <JanelaRenovar documento={janela.documento} atual={atualDe(janela.documento)} {...doFormulario} onSalvo={fechar} />
      )}
      {aberto && janela?.tipo === "excluir" && (
        <Pergunta
          titulo={`Excluir ${janela.documento.nome}?`}
          texto={quantosVao(janela.documento.quantosArquivos)}
          acao="Excluir"
          grave
          onVoltar={fechar}
          onConfirmar={() => excluir(janela.documento)}
        />
      )}
    </>
  );

  if (!cofre) {
    return (
      <>
        <EmptyState
          icon={FileText}
          title="Crie o cofre para guardar os seus documentos"
          description="Número, arquivos e notas são cifrados no aparelho antes de salvar. Só a senha do cofre abre."
          action={
            <Button type="button" onClick={() => setJanela({ tipo: "criar" })}>
              Criar o cofre
            </Button>
          }
        />
        {janelas}
      </>
    );
  }

  const esqueci = () => setJanela({ tipo: "recuperar" });
  const novo = () => comOCofreAberto({ tipo: "novo" });
  return (
    <div className="space-y-4">
      <BarraDoCofre
        usarCofre={api.usarCofre}
        campo={senhaNaBarra}
        textos={TEXTOS}
        compacta={!largo}
        onEsqueci={esqueci}
        onAcao={(tipo) => setJanela({ tipo })}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          aria-label="Buscar documentos"
          placeholder="Buscar por nome ou lugar"
          autoComplete="off"
          // No celular ocupa a linha com o "+", e o filtro fica embaixo.
          className="min-w-0 flex-1 rounded-full px-4 max-sm:basis-2/3 sm:max-w-[340px]"
        />
        {vencendo > 0 && (
          <SegmentedControl
            className="max-sm:order-last"
            aria-label="Quais documentos"
            value={filtroQueVale}
            onChange={setFiltro}
            options={[
              { value: "todos", label: "Todos" },
              { value: "vencendo", label: `Vencendo · ${vencendo}` },
            ]}
          />
        )}
        <Button type="button" className="max-sm:w-10 max-sm:px-0 sm:ml-auto" onClick={novo}>
          <Plus /> <span className="max-sm:sr-only">Novo documento</span>
        </Button>
      </div>
      <div className={cn(selecionado && largo && "grid grid-cols-[minmax(0,1fr)_360px] items-start gap-4")}>
        {documentos.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="Nenhum documento ainda"
            description="Comece pelos que vencem: CNH, passaporte, seguro."
            action={
              <Button type="button" variant="outline" onClick={novo}>
                Guardar o primeiro
              </Button>
            }
          />
        ) : visiveis.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="Nenhum documento encontrado"
            action={
              <Button type="button" variant="outline" onClick={limpar}>
                Limpar busca
              </Button>
            }
          />
        ) : (
          <ListaDeDocumentos documentos={visiveis} hoje={hoje} selecionado={selecionado?.id ?? null} onAbrir={painel.abrir} />
        )}
        {selecionado && (
          <PainelDoDocumento
            documento={selecionado}
            hoje={hoje}
            largo={largo}
            trancado={!sessao}
            usarCofre={api.usarCofre}
            baixarArquivo={api.baixarArquivo}
            campo={senhaNoPainel}
            onDestravar={pedirSenha}
            onEsqueci={esqueci}
            onEditar={() => comOCofreAberto({ tipo: "editar", id: selecionado.id })}
            onRenovar={() => comOCofreAberto({ tipo: "renovar", id: selecionado.id })}
            onExcluir={() => comOCofreAberto({ tipo: "excluir", id: selecionado.id })}
            onFechar={painel.fechar}
          />
        )}
      </div>
      {janelas}
    </div>
  );
};

export default DocumentosPage;
