import { useEffect, useRef, useState, type DragEvent } from "react";
import { Camera, FileText, Image as ImageIcon, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { GravacaoDeDocumento } from "../../hooks/useGravacaoDeDocumento";
import { ArquivoRecusado, MAXIMO_DE_ARQUIVOS, NOME_MAXIMO, nomeInicial, prepararArquivo, tamanhoLegivel, type ArquivoPronto } from "../../lib/arquivos";
import type { ArquivoGuardado, Bytes, TipoDeArquivo } from "../../lib/cofre";
import type { TipoDeDocumento } from "../../lib/documentos";
import { ROTULO, SEM_NAVEGADOR } from "../cofre/Campo";

const FOTO: TipoDeArquivo = "image/jpeg";

// Soltar um arquivo fora do quadro faria o navegador abri-lo no lugar do Flow, com o formulário junto.
function useSemSairAoSoltar() {
  useEffect(() => {
    const impedir = (e: Event) => e.preventDefault();
    window.addEventListener("dragover", impedir);
    window.addEventListener("drop", impedir);
    return () => {
      window.removeEventListener("dragover", impedir);
      window.removeEventListener("drop", impedir);
    };
  }, []);
}

/** A foto como vai ser guardada, já regravada: dá para ver se saiu, e qual é a frente. */
const Miniatura = ({ bytes }: { bytes: Bytes }) => {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const nova = URL.createObjectURL(new Blob([bytes], { type: FOTO }));
    setUrl(nova);
    return () => URL.revokeObjectURL(nova);
  }, [bytes]);
  return url ? <img src={url} alt="" className="h-full w-full object-cover" /> : null;
};

/** Os arquivos do formulário: os que já estavam e os novos, cada um com o nome para mudar e um X. */
export const CampoDeArquivos = ({
  rotulo = "Arquivos (opcional)",
  g,
  guardados,
  tipo,
}: {
  rotulo?: string;
  g: GravacaoDeDocumento;
  /** Os que já estavam, para mudar o nome ou tirar. */
  guardados: ArquivoGuardado[];
  tipo: TipoDeDocumento;
}) => {
  const { arquivos: mudanca, setArquivos: onMudar, preparando, setPreparando, recusas, setRecusas } = g;
  const ocupado = !!g.enviando;
  const [porCima, setPorCima] = useState(false);
  const escolher = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  useSemSairAoSoltar();
  const temToque = window.matchMedia("(pointer: coarse)").matches;

  const ficam = guardados.filter((a) => !mudanca.tirados.includes(a.id));
  const lista = [
    ...ficam.map(({ id, nome, tipo: t, tamanho }) => ({ id, nome: mudanca.nomes[id] ?? nome, tipo: t, tamanho, bytes: null })),
    ...mudanca.postos.map(({ id, nome, tipo: t, bytes }) => ({ id, nome, tipo: t, tamanho: bytes.length, bytes })),
  ];

  // Um de cada vez: no iPhone, duas fotos grandes abertas juntas acabam com a memória.
  const por = async (files: File[], daCamera = false) => {
    if (preparando || ocupado || files.length === 0) return;
    setPreparando(true);
    const naoEntraram: string[] = [];
    const nomes = lista.map((a) => a.nome);
    let fotos = lista.filter((a) => a.tipo === FOTO).length;
    let deFora = 0;
    for (const f of files) {
      if (g.acabou()) return;
      if (nomes.length >= MAXIMO_DE_ARQUIVOS) {
        deFora++;
        continue;
      }
      try {
        const pronto = await prepararArquivo(f);
        const foto = pronto.tipo === FOTO;
        const nome = nomeInicial(f.name, { foto, tipo, fotosAntes: fotos, daCamera, usados: nomes });
        nomes.push(nome);
        if (foto) fotos++;
        const novo: ArquivoPronto = { id: crypto.randomUUID(), nome, ...pronto };
        onMudar((m) => ({ ...m, postos: [...m.postos, novo] }));
      } catch (e) {
        naoEntraram.push(`“${f.name}”: ${e instanceof ArquivoRecusado ? e.message : "Não deu para abrir este arquivo."}`);
      }
    }
    if (deFora > 0) naoEntraram.push(`Cabem ${MAXIMO_DE_ARQUIVOS} arquivos por documento: ${deFora === 1 ? "1 ficou" : `${deFora} ficaram`} de fora.`);
    setRecusas(naoEntraram);
    setPreparando(false);
  };
  const doCampo = (campo: HTMLInputElement, daCamera: boolean) => {
    const files = [...(campo.files ?? [])];
    // Vazio de novo, para escolher o mesmo arquivo outra vez também contar.
    campo.value = "";
    void por(files, daCamera);
  };
  const soltar = (e: DragEvent) => {
    e.preventDefault();
    setPorCima(false);
    void por([...e.dataTransfer.files]);
  };
  const renomear = (id: string, nome: string) =>
    onMudar((m) =>
      m.postos.some((p) => p.id === id)
        ? { ...m, postos: m.postos.map((p) => (p.id === id ? { ...p, nome } : p)) }
        : { ...m, nomes: { ...m.nomes, [id]: nome } },
    );
  const tirar = (id: string) => onMudar((m) => ({ ...m, postos: m.postos.filter((p) => p.id !== id), tirados: [...m.tirados, id] }));

  return (
    <div className="space-y-2">
      <p className={ROTULO}>{rotulo}</p>
      {lista.length > 0 && (
        <ul className="space-y-2">
          {lista.map((a) => {
            const emBranco = g.cobrarNomes && !a.nome.trim();
            return (
              <li key={a.id} className="flex items-center gap-2">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-white/6 text-muted-foreground">
                  {a.tipo !== FOTO ? (
                    <FileText aria-hidden="true" className="h-4 w-4" />
                  ) : a.bytes ? (
                    <Miniatura bytes={a.bytes} />
                  ) : (
                    <ImageIcon aria-hidden="true" className="h-4 w-4" />
                  )}
                </span>
                <Input
                  aria-label="Nome do arquivo"
                  aria-invalid={emBranco}
                  value={a.nome}
                  maxLength={NOME_MAXIMO}
                  onChange={(e) => renomear(a.id, e.target.value)}
                  className="min-w-0 flex-1"
                  {...SEM_NAVEGADOR}
                />
                <span className="w-16 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{tamanhoLegivel(a.tamanho)}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Tirar ${a.nome || "arquivo sem nome"}`}
                  disabled={ocupado}
                  onClick={() => tirar(a.id)}
                  className="shrink-0 text-muted-foreground"
                >
                  <X />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {g.cobrarNomes && lista.some((a) => !a.nome.trim()) && (
        <p role="alert" className="text-xs text-destructive">
          Dê um nome a cada arquivo.
        </p>
      )}
      <div
        data-testid="soltar-arquivos"
        onDragOver={(e) => {
          e.preventDefault();
          setPorCima(true);
        }}
        onDragLeave={() => setPorCima(false)}
        onDrop={soltar}
        className={cn("flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-white/15 p-3.5", porCima && "border-white/40 bg-white/6")}
      >
        <div className="min-w-0 flex-1 basis-52 text-sm max-sm:basis-full">
          {preparando ? "Preparando…" : temToque ? "Uma foto ou um PDF." : "Arraste para cá, ou escolha uma foto ou um PDF."}
          <p className="text-xs text-muted-foreground">Até 10 MB cada PDF.</p>
        </div>
        <input
          ref={escolher}
          type="file"
          multiple
          accept="image/*,application/pdf"
          tabIndex={-1}
          aria-label="Escolher arquivos"
          className="sr-only"
          onChange={(e) => doCampo(e.currentTarget, false)}
        />
        <Button type="button" variant="outline" disabled={preparando || ocupado} onClick={() => escolher.current?.click()}>
          Escolher
        </Button>
        {temToque && (
          <>
            <input
              ref={camera}
              type="file"
              accept="image/*"
              capture="environment"
              tabIndex={-1}
              aria-label="Foto da câmera"
              className="sr-only"
              onChange={(e) => doCampo(e.currentTarget, true)}
            />
            <Button type="button" variant="outline" disabled={preparando || ocupado} onClick={() => camera.current?.click()}>
              <Camera /> Tirar foto
            </Button>
          </>
        )}
      </div>
      {recusas.length > 0 && (
        <ul role="alert" className="space-y-1 text-xs text-destructive">
          {recusas.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
      )}
    </div>
  );
};
