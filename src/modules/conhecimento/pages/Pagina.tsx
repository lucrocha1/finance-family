import { useCallback, useEffect, useMemo, useRef, useState, type ClipboardEvent } from "react";
import { FileQuestion, ImagePlus, MoreHorizontal, TriangleAlert } from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";

import { EmptyState } from "@/components/base/EmptyState";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/sonner";
import { useIsMobile } from "@/hooks/use-mobile";
import { CabecalhoDaFrase } from "../components/CabecalhoDaFrase";
import { CabecalhoDoLivro } from "../components/CabecalhoDoLivro";
import { CamposDaPagina } from "../components/CamposDaPagina";
import { Capa } from "../components/Capa";
import { ConflitoDialog } from "../components/ConflitoDialog";
import { FrasesDaOrigem } from "../components/FrasesDaOrigem";
import { LateralDaPagina } from "../components/LateralDaPagina";
import { TituloDaPagina } from "../components/TituloDaPagina";
import { EditorDeTexto, type ComandosDoEditor } from "../editor/EditorDeTexto";
import { useArquivos } from "../hooks/useArquivos";
import { useAssuntos } from "../hooks/useAssuntos";
import { useCitacoes } from "../hooks/useCitacoes";
import { usePagina, type EstadoDaGravacao } from "../hooks/usePagina";
import { usePaginas } from "../hooks/usePaginas";
import { ehArquivo, TIPOS_DE_IMAGEM } from "../lib/arquivos";
import { novaFrase, type DadosDaFrase } from "../lib/frases";
import { erroNoTitulo, extrairLinks, normalizarTitulo } from "../lib/links";
import { caminhoDaPagina, TELA_DO_TIPO, tipoDoEndereco } from "../lib/nomes";
import { contarCitacoes, ligacoesDe, linksSemDestino, montarRede, vizinhanca } from "../lib/rede";
import { titulosDoTexto } from "../lib/textos";
import type { Pagina, PaginaResumo, TipoDePagina } from "../lib/tipos";

// A página: capa, caminho, título, campos, o texto e, ao lado, as ligações. A mesma tela para a nota, o
// conteúdo, o livro e a frase; no livro, a capa fica em pé ao lado dos campos, e embaixo do texto do livro e
// do conteúdo vêm as frases que saíram deles. A frase não tem capa: o destaque é ela, e o nome é um campo.
// Desenhos: docs/superpowers/specs/2026-12-21-flow-conhecimento-design.md ("A página"; chamadas 17 a 21, 25 e
// 28) e 2026-12-22-flow-livros-frases-design.md ("A página do livro" e "A página da frase").

const BOTAO_NA_CAPA =
  "h-8 rounded-full border border-white/10 bg-background/70 px-3 text-xs font-medium text-foreground backdrop-blur-sm transition-colors hover:bg-background/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";

/** `frases`: as que vieram desta página. `conferido`: a lista e as citações foram lidas, e um zero é zero. */
function avisoDeExclusao(kind: TipoDePagina, citam: number, frases: number, conferido: boolean): string {
  if (kind === "frase" && citam > 0) {
    return citam === 1
      ? "1 página cita esta frase. Nela fica só o nome, sem o texto."
      : `${citam} páginas citam esta frase. Nelas fica só o nome, sem o texto.`;
  }
  const avisos: string[] = [];
  if (citam === 0 && !conferido) avisos.push(`Não deu para conferir quem cita esta ${kind === "frase" ? "frase" : "página"}.`);
  if (citam === 1) avisos.push("1 página cita esta. Os links dela ficam sem destino.");
  if (citam > 1) avisos.push(`${citam} páginas citam esta. Os links delas ficam sem destino.`);
  if (frases === 1) avisos.push("1 frase fica sem a origem e guarda o autor.");
  if (frases > 1) avisos.push(`${frases} frases ficam sem a origem e guardam o autor.`);
  return avisos.join(" ") || "Nenhuma página cita esta.";
}

/** A lista com a página aberta como está na tela, por cima do que foi lido. */
function comEsta<T extends PaginaResumo>(paginas: T[], esta: T): T[] {
  return paginas.some((p) => p.id === esta.id) ? paginas.map((p) => (p.id === esta.id ? esta : p)) : [...paginas, esta];
}

/** A imagem colada (arquivo) ou, sem ela, um endereço https colado. */
function imagemColada(e: ClipboardEvent<HTMLElement>): File | string | null {
  const dados = e.clipboardData;
  const arquivos = [
    ...Array.from(dados.files ?? []),
    ...Array.from(dados.items ?? [])
      .filter((i) => i.kind === "file")
      .map((i) => i.getAsFile())
      .filter((f): f is File => f !== null),
  ];
  const imagem = arquivos.find((f) => f.type.startsWith("image/"));
  if (imagem) return imagem;
  const texto = dados.getData("text/plain").trim();
  return /^https:\/\/\S+$/.test(texto) ? texto : null;
}

function Gravacao({ estado, onTentar }: { estado: EstadoDaGravacao; onTentar(): void }) {
  if (estado === "erro") {
    return (
      <span className="inline-flex items-center gap-1 text-xs">
        <span className="text-destructive">Não salvo</span>
        <button
          type="button"
          onClick={onTentar}
          className="rounded-full px-2 py-1 font-medium text-foreground transition-colors hover:bg-white/6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Tentar de novo
        </button>
      </span>
    );
  }
  return <span className="px-1 text-xs text-muted-foreground">{estado === "salvo" ? "Salvo" : "Salvando…"}</span>;
}

const PaginaPage = () => {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const mobile = useIsMobile();
  const {
    pagina, naoExiste, erroAoCarregar, estado, versaoDoTexto, conflito,
    mudarTexto, mudarFrase, sairDaFrase, salvarAgora, renomear, atualizar, mudarTipo, excluir, resolverConflito, recarregar,
  } = usePagina(id);
  const {
    paginas, links, loading: carregandoPaginas, erro: erroNasPaginas, criar, previa, recarregar: recarregarPaginas,
  } = usePaginas();
  const { assuntos, criar: criarAssunto } = useAssuntos();
  const { urlDe, enviar, apagar } = useArquivos();
  const citacoes = useCitacoes(pagina ? { id: pagina.id, title: pagina.title } : null);
  const comandos = useRef<ComandosDoEditor>(null);
  const seletorDeCapa = useRef<HTMLInputElement>(null);
  const [capaOcupada, setCapaOcupada] = useState(false);
  const capaEmVoo = useRef(false);
  const [confirmando, setConfirmando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const excluindoEmVoo = useRef(false);
  const criandoDoLink = useRef(false);

  const pid = pagina?.id ?? null;
  const titulo = pagina?.title ?? "";
  const kind = pagina?.kind ?? null;
  const origemDaFrase = pagina?.source_note_id ?? null;
  const texto = pagina?.content ?? "";
  const paginaNaTela = useRef(pid);
  paginaNaTela.current = pid;

  // Os campos da página como estão na tela. A chave só muda quando um deles muda: digitar e gravar o texto não
  // refaz a lista nem mexe no editor. Por isso o texto e o `updated_at`, que ninguém lê aqui, ficam de fora.
  const chaveDosCampos = pagina ? JSON.stringify({ ...pagina, content: undefined, updated_at: "" }) : "";
  const todas = useMemo<Pagina[]>(
    () => (chaveDosCampos === "" ? paginas : comEsta(paginas, JSON.parse(chaveDosCampos) as Pagina)),
    [paginas, chaveDosCampos],
  );

  const porTitulo = useMemo(() => {
    const m = new Map<string, Pagina>();
    for (const p of todas) {
      const t = normalizarTitulo(p.title);
      if (!m.has(t)) m.set(t, p);
    }
    return m;
  }, [todas]);

  // Os links do texto de agora (o banco só conhece os gravados). A chave só muda quando eles mudam:
  // digitar sem mexer nos links não refaz a rede nem mexe no grafo.
  const citados = useMemo(() => extrairLinks(texto).join("\n"), [texto]);
  const linksDaTela = useMemo(() => {
    if (pid === null) return links;
    const daqui = citados.split("\n").filter((t) => t !== "" && t !== normalizarTitulo(titulo));
    return [...links.filter((l) => l.from_note_id !== pid), ...daqui.map((t) => ({ from_note_id: pid, to_title: t }))];
  }, [links, pid, titulo, citados]);
  // Só com o que liga as páginas: mudar outro campo (o autor, a nota) também não mexe no grafo.
  const rede = useMemo(() => {
    if (pid === null || kind === null) return montarRede([], []);
    return montarRede(comEsta<PaginaResumo>(paginas, { id: pid, title: titulo, kind, source_note_id: origemDaFrase }), linksDaTela);
  }, [paginas, linksDaTela, pid, titulo, kind, origemDaFrase]);
  const citacoesPorTitulo = useMemo(() => contarCitacoes(linksDaTela), [linksDaTela]);
  const grafoLocal = useMemo(() => (pid === null ? rede : vizinhanca(rede, pid, 1)), [rede, pid]);
  const ligaPara = useMemo(() => {
    if (pid === null) return [];
    const porId = new Map(todas.map((p) => [p.id, p]));
    return ligacoesDe(rede, pid).ligaPara.flatMap((x) => porId.get(x) ?? []);
  }, [rede, todas, pid]);
  const semDestino = useMemo(() => linksSemDestino(texto, todas), [texto, todas]);
  const titulos = useMemo(() => titulosDoTexto(texto), [texto]);

  // Endereço pelo tipo (chamada 21): a nota aberta em /aprendizado vai para /notas, e mudar o tipo troca
  // o endereço. Só depois que a página do endereço abriu (trocando de página, a anterior ainda está aqui).
  const caminhoCerto = pagina && pagina.id === id ? caminhoDaPagina(pagina) : null;
  useEffect(() => {
    if (caminhoCerto && location.pathname !== caminhoCerto) navigate(caminhoCerto, { replace: true, state: location.state });
  }, [caminhoCerto, location.pathname, location.state, navigate]);

  // Chegou de "Nova nota" ou "Novo conteúdo": o título abre em foco (TituloDaPagina). O pedido vale uma
  // vez: depois de usado sai do histórico, e voltar a esta página não rouba o foco de novo. Sai só no
  // endereço certo (a troca de endereço acima leva o pedido junto) e sem remontar nada: a página e o editor
  // ficam como estão.
  const focoNoTitulo = (location.state as { focoNoTitulo?: unknown } | null)?.focoNoTitulo === true;
  useEffect(() => {
    if (!focoNoTitulo || caminhoCerto === null || location.pathname !== caminhoCerto) return;
    navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, { replace: true, state: null });
  }, [focoNoTitulo, caminhoCerto, location.pathname, location.search, location.hash, navigate]);

  // Trocou de página (a tela continua montada): a lista é relida, porque a anterior pode ter ganhado ou
  // perdido ligações. Ao abrir a tela, o usePaginas já lê.
  const idDaLista = useRef(id);
  useEffect(() => {
    if (idDaLista.current === id) return;
    idDaLista.current = id;
    void recarregarPaginas();
  }, [id, recarregarPaginas]);

  const abrirPagina = useCallback((p: { id: string; kind: TipoDePagina }) => navigate(caminhoDaPagina(p)), [navigate]);

  // Um link do texto: abre a página com esse título; sem ela, cria a nota e abre (chamada 6). Só com a
  // lista lida: antes dela, toda página pareceria não existir (e criar daria nome repetido).
  const abrirLink = useCallback(
    async (alvo: string) => {
      if (carregandoPaginas) return;
      const existente = porTitulo.get(normalizarTitulo(alvo));
      if (existente) {
        navigate(caminhoDaPagina(existente));
        return;
      }
      const novoTitulo = alvo.trim();
      const erro = erroNoTitulo(novoTitulo);
      if (erro) {
        toast.error(erro);
        return;
      }
      if (criandoDoLink.current) return;
      criandoDoLink.current = true;
      try {
        const nova = await criar({ kind: "nota", title: novoTitulo });
        if (nova) navigate(caminhoDaPagina(nova));
      } finally {
        criandoDoLink.current = false;
      }
    },
    [carregandoPaginas, porTitulo, navigate, criar],
  );

  const previaDoLink = useCallback(
    (alvo: string) => {
      const p = porTitulo.get(normalizarTitulo(alvo));
      return p ? previa(p.id) : Promise.resolve(null);
    },
    [porTitulo, previa],
  );

  // Renomeado: as outras páginas citam o nome novo (o banco reescreveu os links); a lista é relida para
  // o grafo local continuar ligando quem cita esta.
  const renomearPagina = async (novo: string) => {
    const erro = await renomear(novo);
    if (erro === null) void recarregarPaginas();
    return erro;
  };

  const mexerNaCapa = async (tarefa: () => Promise<void>) => {
    if (capaEmVoo.current) return;
    capaEmVoo.current = true;
    setCapaOcupada(true);
    try {
      await tarefa();
    } catch {
      toast.error("Não deu para mudar a capa. Tente de novo.");
    } finally {
      capaEmVoo.current = false;
      setCapaOcupada(false);
    }
  };

  // Capa nova (arquivo enviado ou endereço colado). A antiga, se era do armazenamento, sai de lá.
  const trocarCapa = (nova: File | string) =>
    mexerNaCapa(async () => {
      const dona = pid;
      const antiga = pagina?.cover ?? null;
      const src = typeof nova === "string" ? nova : await enviar(nova);
      if (!src) return;
      // Trocou de página durante o envio: a imagem não é desta.
      const ok = paginaNaTela.current === dona && (await atualizar({ cover: src }));
      if (!ok) {
        if (ehArquivo(src)) await apagar(src);
        return;
      }
      if (antiga && antiga !== src && ehArquivo(antiga)) await apagar(antiga);
    });

  const removerCapa = () =>
    mexerNaCapa(async () => {
      const antiga = pagina?.cover;
      if (!antiga) return;
      if ((await atualizar({ cover: null })) && ehArquivo(antiga)) await apagar(antiga);
    });

  const colarNaCapa = (e: ClipboardEvent<HTMLElement>) => {
    const nova = imagemColada(e);
    if (!nova) return;
    e.preventDefault();
    void trocarCapa(nova);
  };

  const ligarMencao = async (outra: string) => {
    const ok = await citacoes.ligar(outra);
    // A ligação nova entra no grafo local.
    if (ok) void recarregarPaginas();
    return ok;
  };

  const guardarFrase = async (d: DadosDaFrase) =>
    (await criar(novaFrase(d, todas.find((p) => p.id === d.source_note_id) ?? null))) !== null;

  const confirmarExclusao = async () => {
    if (excluindoEmVoo.current || !pagina) return;
    excluindoEmVoo.current = true;
    setExcluindo(true);
    const destino = TELA_DO_TIPO[pagina.kind].path;
    try {
      if (await excluir()) navigate(destino, { replace: true });
      else setConfirmando(false);
    } finally {
      excluindoEmVoo.current = false;
      setExcluindo(false);
    }
  };

  if (naoExiste) {
    const tipo: TipoDePagina = pagina?.kind ?? tipoDoEndereco(location.pathname);
    const tela = TELA_DO_TIPO[tipo];
    return (
      <EmptyState
        icon={FileQuestion}
        title="Esta página não existe mais"
        description="Ela foi excluída, ou o endereço está errado."
        action={
          <Button asChild className="rounded-full">
            <Link to={tela.path}>Ir para {tela.label}</Link>
          </Button>
        }
      />
    );
  }

  if (!pagina) {
    if (erroAoCarregar) {
      return (
        <EmptyState
          icon={TriangleAlert}
          title="Não deu para abrir a página"
          description="Confira a internet e tente de novo."
          action={
            <Button className="rounded-full" onClick={() => void recarregar()}>
              Tentar de novo
            </Button>
          }
        />
      );
    }
    return <PageSkeleton />;
  }

  const tela = TELA_DO_TIPO[pagina.kind];
  const livro = pagina.kind === "livro";
  const frase = pagina.kind === "frase";
  // A capa do livro fica no cabeçalho dele, e a frase não tem capa (o banco recusa).
  const capaNoTopo = !livro && !frase;
  // Sem as citações, conta pelos links já lidos (as frases que vieram daqui não são citações).
  const leuCitacoes = !citacoes.loading && !citacoes.erro;
  const citam = leuCitacoes ? citacoes.citadoEm.length : (citacoesPorTitulo.get(normalizarTitulo(titulo)) ?? 0);
  const conferido = leuCitacoes && !carregandoPaginas && !erroNasPaginas;
  const frasesDaqui = todas.filter((p) => p.source_note_id === pagina.id).length;
  const escolherCapa = () => seletorDeCapa.current?.click();
  const tituloDaPagina = (
    <TituloDaPagina
      key={`titulo:${pagina.id}`}
      titulo={pagina.title}
      tamanho={frase ? "campo" : "grande"}
      foco={focoNoTitulo}
      onRenomear={renomearPagina}
    />
  );
  const camposDaPagina = (
    <CamposDaPagina
      key={`campos:${pagina.id}`}
      pagina={pagina}
      paginas={todas}
      nome={frase ? tituloDaPagina : undefined}
      assuntos={assuntos}
      onCriarAssunto={criarAssunto}
      onAtualizar={atualizar}
    />
  );

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
      <article className="glass min-w-0 flex-1 overflow-hidden rounded-xl">
        {pagina.cover && capaNoTopo && (
          <div className="relative">
            <Capa pagina={pagina} urlDe={urlDe} tamanho="pagina" />
            <div className="absolute bottom-3 right-3 flex gap-2">
              <button
                type="button"
                aria-label="Trocar capa"
                disabled={capaOcupada}
                onClick={escolherCapa}
                onPaste={colarNaCapa}
                className={BOTAO_NA_CAPA}
              >
                {capaOcupada ? "Enviando…" : "Trocar"}
              </button>
              <button
                type="button"
                aria-label="Remover capa"
                disabled={capaOcupada}
                onClick={() => void removerCapa()}
                className={BOTAO_NA_CAPA}
              >
                Remover
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-5 px-5 pb-10 pt-5 md:px-8">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <nav aria-label="Caminho" className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px] text-muted-foreground">
              <Link
                to={tela.path}
                className="shrink-0 rounded-sm transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {tela.label}
              </Link>
              <span aria-hidden="true">›</span>
              <span aria-current="page" className="truncate">
                {pagina.title}
              </span>
            </nav>
            <div className="ml-auto flex items-center gap-1.5">
              {!pagina.cover && capaNoTopo && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 px-3 text-xs text-muted-foreground"
                  disabled={capaOcupada}
                  onClick={escolherCapa}
                  onPaste={colarNaCapa}
                >
                  <ImagePlus aria-hidden="true" />
                  {capaOcupada ? "Enviando…" : "Adicionar capa"}
                </Button>
              )}
              <Gravacao estado={estado} onTentar={() => void salvarAgora()} />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-pill" aria-label="Mais opções">
                    <MoreHorizontal aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {/* Livro e frase não mudam de tipo. */}
                  {(pagina.kind === "nota" || pagina.kind === "conteudo") && (
                    <>
                      <DropdownMenuItem onSelect={() => void mudarTipo(pagina.kind === "nota" ? "conteudo" : "nota")}>
                        {pagina.kind === "nota" ? "Mudar para conteúdo" : "Mudar para nota"}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                    </>
                  )}
                  <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => setConfirmando(true)}>
                    Excluir
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            {!frase && (
              <input
                ref={seletorDeCapa}
                type="file"
                accept={TIPOS_DE_IMAGEM.join(",")}
                hidden
                onChange={(e) => {
                  const arquivo = e.target.files?.[0];
                  e.target.value = "";
                  if (arquivo) void trocarCapa(arquivo);
                }}
              />
            )}
          </div>

          {livro ? (
            <CabecalhoDoLivro
              key={pagina.id}
              pagina={pagina}
              urlDe={urlDe}
              capaOcupada={capaOcupada}
              onEscolherCapa={escolherCapa}
              onColarCapa={colarNaCapa}
              onRemoverCapa={() => void removerCapa()}
              onGravarAutor={(author) => atualizar({ author })}
              titulo={tituloDaPagina}
              campos={camposDaPagina}
            />
          ) : frase ? (
            <CabecalhoDaFrase key={pagina.id} frase={pagina.quote ?? ""} onMudar={mudarFrase} onSair={sairDaFrase} campos={camposDaPagina} />
          ) : (
            <>
              {tituloDaPagina}
              {camposDaPagina}
            </>
          )}

          <div aria-hidden="true" className="h-px bg-white/7" />

          {(livro || frase) && <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Suas anotações</h3>}

          {/* Abre outro texto só numa versão nova (conflito resolvido, rascunho do aparelho): o editor não
              troca de texto montado, e o texto que volta da gravação não pode remontá-lo. */}
          <EditorDeTexto
            key={`${pagina.id}:${versaoDoTexto}`}
            paginaId={pagina.id}
            markdown={pagina.content}
            onMudar={mudarTexto}
            paginas={todas}
            onAbrirLink={(alvo) => void abrirLink(alvo)}
            previa={previaDoLink}
            enviarImagem={enviar}
            urlDe={urlDe}
            comandos={comandos}
          />

          {!carregandoPaginas && !frase && (
            <FrasesDaOrigem
              key={`frases:${pagina.id}`}
              origem={pagina}
              paginas={todas}
              erro={erroNasPaginas}
              citacoes={citacoesPorTitulo}
              onGuardar={guardarFrase}
              onAbrir={abrirPagina}
            />
          )}
        </div>
      </article>

      <LateralDaPagina
        recolhivel={mobile}
        titulos={titulos}
        onIrParaTitulo={(indice) => comandos.current?.irParaTitulo(indice)}
        grafo={grafoLocal}
        centro={pagina.id}
        onAbrirPagina={abrirPagina}
        citadoEm={citacoes.citadoEm}
        mencoes={citacoes.mencoes}
        carregandoCitacoes={citacoes.loading}
        erroNasCitacoes={citacoes.erro}
        onLigar={ligarMencao}
        ligaPara={ligaPara}
        semDestino={semDestino}
        onAbrirLink={(alvo) => void abrirLink(alvo)}
      />

      <ConflitoDialog conflito={conflito} onEscolher={(escolha) => void resolverConflito(escolha)} />

      <AlertDialog open={confirmando} onOpenChange={(o) => !excluindoEmVoo.current && setConfirmando(o)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir «{pagina.title}»?</AlertDialogTitle>
            <AlertDialogDescription>{avisoDeExclusao(pagina.kind, citam, frasesDaqui, conferido)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={excluindo}>Voltar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive-strong text-white hover:bg-destructive-strong/90"
              disabled={excluindo}
              onClick={(e) => {
                e.preventDefault();
                void confirmarExclusao();
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default PaginaPage;
