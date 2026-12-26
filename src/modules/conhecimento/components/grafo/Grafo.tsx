import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { cn } from "@/lib/utils";
import { NO_LABEL, type TipoDeNo } from "../../lib/nomes";
import type { No, Rede } from "../../lib/rede";
import { LUGARES, escolherNomes, type Nome, type PontoComNome } from "./nomes";
import { criarSimulacao, raioDoPonto, type Simulacao } from "./simulacao";

export type ControlesDoGrafo = {
  /** Aproxima (+1) ou afasta (-1), em torno do meio da vista. */
  zoom(direcao: 1 | -1): void;
  /** Enquadra a rede inteira de novo, e volta a acompanhá-la enquanto ela se arranja. */
  centralizar(): void;
};

export type PropsDoGrafo = {
  rede: Rede;
  selecionada: string | null;
  /** Fica fixo no meio (o modo "ao redor da selecionada"). */
  centro?: string | null;
  /** Páginas acesas pela busca. `undefined` = sem busca; um conjunto vazio apaga todas. */
  destaque?: ReadonlySet<string>;
  onSelecionar(id: string | null): void;
  onPairar?(id: string | null): void;
  onAbrir?(id: string): void;
  /** O grafo local ao lado da página: só os títulos acesos e a vista não se move. */
  compacto?: boolean;
  "aria-label": string;
};

type Vista = { tx: number; ty: number; k: number };
type Ponto2 = { x: number; y: number };
type EstadoDoPonto = "normal" | "aceso" | "apagado";

const ZOOM_MIN = 0.1;
const ZOOM_MAX = 4;
const PASSO_DO_ZOOM = 1.25;
/** Uma rede pequena ocupa a tela em vez de ficar no meio dela, mas sem pontos enormes. */
const ZOOM_DO_ENQUADRAMENTO = 1.9;
const ZOOM_TITULO_INTEIRO = 2.5;
const TITULO_CURTO = 24;
// Com a rede se mexendo, os nomes são escolhidos de novo algumas vezes por segundo, e não a cada quadro.
const INTERVALO_DOS_NOMES = 120;
const PASSOS_SEM_ANIMACAO = 300;
// A física anda pelo relógio, 60 passos por segundo, para a rede se arranjar no mesmo tempo em qualquer tela: num
// aparelho lento cada quadro vale mais passos, e numa tela de 120 Hz só um quadro em cada dois anda.
const DURACAO_DO_PASSO = 1000 / 60;
const PASSOS_POR_QUADRO = 4;
// Com muitas páginas, os pontos trocam tanto de lugar ao começar que os nomes só piscariam: os que ainda não
// estão na tela esperam.
const REDE_GRANDE = 40;
/** O máximo dessa espera: num aparelho muito lento a rede ainda demora a se arranjar. */
const ESPERA_DOS_NOMES = 2500;
const ARRASTO_MINIMO = 3;
// Ir de um ponto ao vizinho não passa por "nada aceso" (a rede não pisca).
const ATRASO_AO_SAIR = 60;
// O jsdom não mede: sem layout, a vista usa este tamanho.
const TAMANHO_PADRAO = { w: 800, h: 600 };

/** O anel da selecionada, para fora da borda do ponto. O nome começa depois dele. */
const ANEL = 4;

const limitar = (k: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, k));
const tituloCurto = (t: string) => (t.length > TITULO_CURTO ? `${t.slice(0, TITULO_CURTO).trimEnd()}…` : t);
const rotuloAcessivel = (no: No) =>
  `${no.title}, ${NO_LABEL[no.kind]}, ${no.ligacoes} ${no.ligacoes === 1 ? "ligação" : "ligações"}`;
const movimentoReduzido = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const bordaDoPonto = (no: No, selecionado: boolean) => raioDoPonto(no) + (selecionado ? ANEL : 0);
const posicao = (p: Ponto2) => `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`;

type Nomes = ReadonlyMap<string, Nome>;
const SEM_NOMES: Nomes = new Map();
/** Os nomes novos, com o mesmo objeto de antes em quem não mudou: só esses pontos são desenhados de novo. */
function reaproveitar(antes: Nomes, novos: Map<string, Nome>): Nomes {
  let mudou = antes.size !== novos.size;
  for (const [id, nome] of novos) {
    const antigo = antes.get(id);
    if (antigo?.texto === nome.texto && antigo.lugar === nome.lugar) novos.set(id, antigo);
    else mudou = true;
  }
  return mudou ? novos : antes;
}

/** Mede o nome como ele sai na tela. Sem canvas (nos testes), uma média por letra. */
function criarRegua(): (texto: string, fonte: string) => number {
  const medidas = new Map<string, number>();
  const ctx = typeof OffscreenCanvas === "undefined" ? null : new OffscreenCanvas(1, 1).getContext("2d");
  return (texto, fonte) => {
    if (!ctx) return texto.length * 6.2;
    let largura = medidas.get(texto);
    if (largura === undefined) {
      ctx.font = `11px ${fonte}`;
      largura = ctx.measureText(texto).width;
      medidas.set(texto, largura);
    }
    return largura;
  };
}

type Avisos = { aceso(id: string | null): void; nomes(nomes: Nomes): void };

type AcoesDoPonto = {
  registrar(id: string, el: SVGGElement | null): void;
  entrar(id: string): void;
  sair(id: string): void;
  focar(id: string): void;
  desfocar(id: string): void;
  apertar(e: PointerEvent<SVGGElement>, id: string): void;
  clicar(id: string): void;
  abrir(id: string): void;
  tecla(e: KeyboardEvent<SVGGElement>, id: string): void;
};

/**
 * O que muda a cada quadro (posições, arestas, vista) vai direto ao DOM, sem passar pelo React:
 * com 1.000 páginas, o React só desenha de novo quando muda o aceso, a seleção, a busca ou os nomes
 * que cabem.
 */
class MotorDoGrafo implements AcoesDoPonto {
  props: PropsDoGrafo;
  /** Os pontos acesos agora (o que está sob o mouse e os vizinhos, ou a busca). */
  acesos: ReadonlySet<string> | null = null;
  private readonly reduzido: boolean;
  private readonly avisar: Avisos;

  private svg: SVGSVGElement | null = null;
  private camada: SVGGElement | null = null;
  private linhas: SVGPathElement | null = null;
  private linhasAcesas: SVGPathElement | null = null;
  private readonly pontos = new Map<string, SVGGElement>();

  private sim: Simulacao | null = null;
  private rede: Rede = { nos: [], arestas: [] };
  private quadro: number | null = null;
  private ultimoQuadro: number | null = null;
  private tempoQueSobrou = 0;
  private vista: Vista = { tx: 0, ty: 0, k: 1 };
  private tamanho = { ...TAMANHO_PADRAO };
  private nomes = SEM_NOMES;
  private zoomDosNomes = 0;
  private regua = criarRegua();
  private fonte = "sans-serif";
  private ultimaEscolha = -Infinity;
  /** Até quando esperar uma rede grande nova (ao abrir, ao trocar de modo ou de filtro) se arranjar. */
  private esperaAte = 0;
  private relogioDosNomes: ReturnType<typeof setTimeout> | null = null;
  /** A vista acompanha a rede até a pessoa mexer nela (o compacto sempre acompanha). */
  private seguir = true;

  private pairado: string | null = null;
  private saida: ReturnType<typeof setTimeout> | null = null;
  private arrasto: { id: string; pointerId: number; sx: number; sy: number; moveu: boolean } | null = null;
  private ignorarClique: string | null = null;
  private readonly ponteiros = new Map<number, Ponto2>();
  private toqueNoFundo: (Ponto2 & { moveu: boolean }) | null = null;

  constructor(props: PropsDoGrafo, reduzido: boolean, avisar: Avisos) {
    this.props = props;
    this.reduzido = reduzido;
    this.avisar = avisar;
  }

  // Refs estáveis dos elementos.
  refSvg = (el: SVGSVGElement | null) => {
    this.svg = el;
  };
  refCamada = (el: SVGGElement | null) => {
    this.camada = el;
  };
  refLinhas = (el: SVGPathElement | null) => {
    this.linhas = el;
  };
  refLinhasAcesas = (el: SVGPathElement | null) => {
    this.linhasAcesas = el;
  };

  private get semAnimacao() {
    return this.reduzido || typeof requestAnimationFrame !== "function";
  }

  // ---- A rede e a física ----

  montarRede(rede: Rede, centro: string | null) {
    const anterior = this.sim;
    this.sim = criarSimulacao(rede, { centro, inicio: anterior?.posicoes });
    anterior?.parar();
    // Antes de mexer na vista, que já escolhe os nomes da rede nova.
    this.esperaAte = rede.nos.length > REDE_GRANDE && !this.semAnimacao ? performance.now() + ESPERA_DOS_NOMES : 0;
    if (anterior) this.compensarDeslocamento(anterior.posicoes, this.sim.posicoes);
    this.rede = rede;
    this.seguir = true;
    const ids = new Set(rede.nos.map((n) => n.id));
    if (this.arrasto && !ids.has(this.arrasto.id)) this.arrasto = null;
    if (this.pairado && !ids.has(this.pairado)) this.acender(null);
    if (this.semAnimacao) {
      this.sim.passo(PASSOS_SEM_ANIMACAO);
      this.enquadrar();
    } else {
      if (!anterior) this.enquadrar();
      this.animar();
    }
    this.desenhar();
  }

  /**
   * Com um centro novo, a simulação desloca todos os pontos herdados igualmente (o centro cai em
   * 0,0). A vista anda o mesmo tanto: nada pula, e a câmera vai ao novo enquadramento devagar.
   */
  private compensarDeslocamento(antes: Simulacao["posicoes"], depois: Simulacao["posicoes"]) {
    for (const [id, p] of depois) {
      const q = antes.get(id);
      if (!q) continue;
      const { tx, ty, k } = this.vista;
      this.vista = { k, tx: tx + (q.x - p.x) * k, ty: ty + (q.y - p.y) * k };
      this.aplicarVista();
      return;
    }
  }

  desmontar() {
    if (this.quadro !== null) cancelAnimationFrame(this.quadro);
    this.quadro = null;
    this.ultimoQuadro = null;
    this.limparSaida();
    if (this.relogioDosNomes !== null) clearTimeout(this.relogioDosNomes);
    this.relogioDosNomes = null;
    this.sim?.parar();
    // Montar de novo (o StrictMode faz isso no desenvolvimento) começa do zero, como em produção.
    this.sim = null;
  }

  private animar() {
    if (this.semAnimacao) return;
    if (this.quadro === null) this.quadro = requestAnimationFrame(this.quadroSeguinte);
  }

  private quadroSeguinte = (agora: number) => {
    this.quadro = null;
    const sim = this.sim;
    if (!sim) return;
    const passos = this.passosAte(agora);
    if (passos === 0) {
      this.animar();
      return;
    }
    sim.passo(passos);
    if (this.seguir && !this.arrasto) {
      const quanto = 1 - 0.88 ** passos;
      const alvo = this.enquadramento();
      const v = this.vista;
      v.k += (alvo.k - v.k) * quanto;
      v.tx += (alvo.tx - v.tx) * quanto;
      v.ty += (alvo.ty - v.ty) * quanto;
      this.aplicarVista();
    }
    this.desenhar();
    if (sim.assentada()) this.ultimoQuadro = null;
    else this.animar();
  };

  /** Quantos passos a física deve desde o último quadro. Ao começar (ou recomeçar), um. */
  private passosAte(agora: number): number {
    const recomeco = this.ultimoQuadro === null;
    const passou = recomeco ? DURACAO_DO_PASSO : agora - this.ultimoQuadro! + this.tempoQueSobrou;
    const tempo = Math.min(passou, PASSOS_POR_QUADRO * DURACAO_DO_PASSO);
    const passos = Math.max(0, Math.round(tempo / DURACAO_DO_PASSO));
    this.ultimoQuadro = agora;
    this.tempoQueSobrou = tempo - passos * DURACAO_DO_PASSO;
    return passos;
  }

  private assentar() {
    this.sim?.passo(PASSOS_SEM_ANIMACAO);
    if (this.seguir) this.enquadrar();
    this.desenhar();
  }

  // ---- Desenho direto no DOM ----

  registrar(id: string, el: SVGGElement | null) {
    if (!el) {
      this.pontos.delete(id);
      return;
    }
    this.pontos.set(id, el);
    const p = this.sim?.posicoes.get(id);
    if (p) el.setAttribute("transform", posicao(p));
  }

  private desenhar() {
    const pos = this.sim?.posicoes;
    if (!pos) return;
    for (const [id, el] of this.pontos) {
      const p = pos.get(id);
      if (p) el.setAttribute("transform", posicao(p));
    }
    this.desenharLinhas();
    this.pedirNomes();
  }

  private pedirNomes() {
    if (this.relogioDosNomes !== null) return;
    const espera = this.ultimaEscolha + INTERVALO_DOS_NOMES - performance.now();
    if (espera <= 0) this.escolherNomes();
    else this.relogioDosNomes = setTimeout(() => this.escolherNomes(), espera);
  }

  /** Os nomes que cabem agora. Vêm antes o ponto sob o mouse, a selecionada, os acesos e os mais ligados. */
  escolherNomes() {
    if (this.relogioDosNomes !== null) clearTimeout(this.relogioDosNomes);
    this.relogioDosNomes = null;
    const pos = this.sim?.posicoes;
    if (!pos) return;
    if (this.sim?.calma()) this.esperaAte = 0;
    this.ultimaEscolha = performance.now();
    const arrumando = this.ultimaEscolha < this.esperaAte;
    const { rede, selecionada, compacto } = this.props;
    const { tx, ty, k } = this.vista;
    const { w, h } = this.tamanho;
    const vez = ({ id }: No) => (id === this.pairado ? 0 : id === selecionada ? 1 : this.acesos?.has(id) ? 2 : 3);
    const pontos: PontoComNome[] = [];
    for (const no of [...rede.nos].sort((a, b) => vez(a) - vez(b) || b.ligacoes - a.ligacoes)) {
      const p = pos.get(no.id);
      if (!p) continue;
      const sempre = vez(no) < 2;
      const inteiro = vez(no) < 3 || k >= ZOOM_TITULO_INTEIRO;
      const curto = tituloCurto(no.title);
      // No compacto só os acesos têm nome; os outros só ocupam o lugar do ponto.
      const semNome = (compacto && !this.acesos?.has(no.id)) || (arrumando && vez(no) === 3 && !this.nomes.has(no.id));
      const textos = semNome ? [] : inteiro ? [no.title, curto] : [curto];
      const apagado = !!this.acesos && vez(no) === 3;
      pontos.push({ id: no.id, x: p.x * k, y: p.y * k, raio: bordaDoPonto(no, no.id === selecionada) * k, textos, sempre, apagado });
    }
    const area = { x0: -w / 2 - tx, x1: w / 2 - tx, y0: -h / 2 - ty, y1: h / 2 - ty };
    const largura = (texto: string) => this.regua(texto, this.fonte);
    const nomes = reaproveitar(this.nomes, escolherNomes(pontos, largura, this.nomes, area));
    if (nomes === this.nomes) return;
    this.nomes = nomes;
    this.avisar.nomes(nomes);
  }

  private desenharLinhas() {
    const pos = this.sim?.posicoes;
    if (!pos) return;
    const foco = this.pairado;
    let neutras = "";
    let acesas = "";
    for (const a of this.rede.arestas) {
      const p = pos.get(a.de);
      const q = pos.get(a.para);
      if (!p || !q) continue;
      const trecho = `M${p.x.toFixed(1)} ${p.y.toFixed(1)}L${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
      if (foco !== null && (a.de === foco || a.para === foco)) acesas += trecho;
      else neutras += trecho;
    }
    this.linhas?.setAttribute("d", neutras);
    this.linhasAcesas?.setAttribute("d", acesas);
  }

  // ---- A vista (arrastar o fundo, roda, pinça, botões) ----

  /** Mede o SVG agora e a cada mudança de tamanho; devolve o desligar. */
  observarTamanho(): (() => void) | undefined {
    const svg = this.svg;
    if (!svg) return;
    this.fonte = getComputedStyle(svg).fontFamily || this.fonte;
    // A letra do app pode chegar depois da tela: os nomes foram medidos com outra.
    const remedir = () => {
      this.regua = criarRegua();
      this.pedirNomes();
    };
    document.fonts?.addEventListener("loadingdone", remedir);
    void document.fonts?.ready.then(remedir); // o Safari não avisa pelo evento
    const desligar = () => document.fonts?.removeEventListener("loadingdone", remedir);
    const medir = () => {
      const r = svg.getBoundingClientRect();
      if (!(r.width > 0 && r.height > 0)) return;
      this.tamanho = { w: r.width, h: r.height };
      if (this.seguir) this.enquadrar();
      else this.aplicarVista();
    };
    medir();
    if (typeof ResizeObserver === "undefined") return desligar;
    const observador = new ResizeObserver(medir);
    observador.observe(svg);
    return () => {
      desligar();
      observador.disconnect();
    };
  }

  ouvirRoda(): (() => void) | undefined {
    const svg = this.svg;
    if (!svg) return;
    svg.addEventListener("wheel", this.roda, { passive: false });
    return () => svg.removeEventListener("wheel", this.roda);
  }

  private aplicarVista() {
    const { tx, ty, k } = this.vista;
    const { w, h } = this.tamanho;
    this.camada?.setAttribute("transform", `translate(${(w / 2 + tx).toFixed(1)} ${(h / 2 + ty).toFixed(1)}) scale(${k.toFixed(4)})`);
    if (k !== this.zoomDosNomes) this.camada?.style.setProperty("--tamanho-do-nome", (1 / k).toFixed(4));
    this.zoomDosNomes = k;
    this.pedirNomes();
  }

  /** A vista que mostra a rede inteira. */
  private enquadramento(): Vista {
    const pos = this.sim?.posicoes;
    if (!pos || pos.size === 0) return { tx: 0, ty: 0, k: 1 };
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const p of pos.values()) {
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    }
    const folga = 24; // o ponto e um respiro em volta
    const { compacto } = this.props;
    const { w, h } = this.tamanho;
    // Dos lados cabe metade de um nome, sem comer a tela do celular.
    const margemX = compacto ? 12 : Math.min(72, w * 0.08);
    const margemY = compacto ? 12 : 32;
    const k = limitar(
      Math.min(
        (w - 2 * margemX) / (x1 - x0 + 2 * folga),
        (h - 2 * margemY) / (y1 - y0 + 2 * folga),
        compacto ? 1 : ZOOM_DO_ENQUADRAMENTO,
      ),
    );
    return { k, tx: (-(x0 + x1) / 2) * k, ty: (-(y0 + y1) / 2) * k };
  }

  private enquadrar() {
    this.vista = this.enquadramento();
    this.aplicarVista();
  }

  zoom(direcao: 1 | -1) {
    const { w, h } = this.tamanho;
    this.zoomEm({ x: w / 2, y: h / 2 }, direcao > 0 ? PASSO_DO_ZOOM : 1 / PASSO_DO_ZOOM);
  }

  centralizar() {
    this.seguir = true;
    this.enquadrar();
  }

  private paraTela(e: { clientX: number; clientY: number }): Ponto2 {
    const r = this.svg?.getBoundingClientRect();
    return { x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0) };
  }

  private paraGrafo(p: Ponto2): Ponto2 {
    const { tx, ty, k } = this.vista;
    const { w, h } = this.tamanho;
    return { x: (p.x - w / 2 - tx) / k, y: (p.y - h / 2 - ty) / k };
  }

  /** Muda o zoom mantendo `ancora` (na tela) sobre o mesmo ponto do grafo; `destino` é onde ele vai parar. */
  private zoomEm(ancora: Ponto2, fator: number, destino: Ponto2 = ancora) {
    const v = this.vista;
    const k = limitar(v.k * fator);
    const g = this.paraGrafo(ancora);
    const { w, h } = this.tamanho;
    this.vista = { k, tx: destino.x - w / 2 - g.x * k, ty: destino.y - h / 2 - g.y * k };
    this.seguir = false;
    this.aplicarVista();
  }

  roda = (e: WheelEvent) => {
    e.preventDefault();
    const linhas = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    // A pinça do trackpad chega como roda com Ctrl e passos pequenos.
    const sensibilidade = e.ctrlKey ? 0.01 : 0.002;
    this.zoomEm(this.paraTela(e), Math.exp(-e.deltaY * linhas * sensibilidade));
  };

  apertarFundo(e: PointerEvent<SVGSVGElement>) {
    this.ignorarClique = null;
    if (this.props.compacto || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const p = this.paraTela(e);
    this.ponteiros.set(e.pointerId, p);
    this.toqueNoFundo = this.ponteiros.size === 1 ? { ...p, moveu: false } : null;
  }

  mover(e: PointerEvent<SVGSVGElement>) {
    const a = this.arrasto;
    if (a && e.pointerId === a.pointerId) {
      if (!a.moveu && Math.abs(e.clientX - a.sx) + Math.abs(e.clientY - a.sy) <= ARRASTO_MINIMO) return;
      a.moveu = true;
      if (!this.props.compacto) this.seguir = false;
      const g = this.paraGrafo(this.paraTela(e));
      this.sim?.fixar(a.id, g.x, g.y);
      if (this.semAnimacao) {
        this.desenhar();
      } else {
        this.sim?.reaquecer();
        this.animar();
      }
      return;
    }
    const antes = this.ponteiros.get(e.pointerId);
    if (!antes) return;
    const p = this.paraTela(e);
    const toque = this.toqueNoFundo;
    if (toque && Math.abs(p.x - toque.x) + Math.abs(p.y - toque.y) > ARRASTO_MINIMO) toque.moveu = true;
    const outro = [...this.ponteiros].find(([id]) => id !== e.pointerId)?.[1];
    this.ponteiros.set(e.pointerId, p);
    if (outro) {
      // Pinça: o zoom segue a distância entre os dedos e a vista segue o meio deles.
      const d0 = Math.hypot(antes.x - outro.x, antes.y - outro.y);
      const d1 = Math.hypot(p.x - outro.x, p.y - outro.y);
      const meio0 = { x: (antes.x + outro.x) / 2, y: (antes.y + outro.y) / 2 };
      const meio1 = { x: (p.x + outro.x) / 2, y: (p.y + outro.y) / 2 };
      this.zoomEm(meio0, d0 > 0 ? d1 / d0 : 1, meio1);
      return;
    }
    this.vista = { ...this.vista, tx: this.vista.tx + p.x - antes.x, ty: this.vista.ty + p.y - antes.y };
    this.seguir = false;
    this.aplicarVista();
  }

  soltar(e: PointerEvent<SVGSVGElement>) {
    const a = this.arrasto;
    if (a && e.pointerId === a.pointerId) {
      this.arrasto = null;
      if (!a.moveu) return;
      this.ignorarClique = a.id;
      this.sim?.fixar(a.id, null, null);
      this.sim?.reaquecer();
      if (this.semAnimacao) this.assentar();
      else this.animar();
      return;
    }
    if (!this.ponteiros.delete(e.pointerId) || this.ponteiros.size > 0) return;
    const toque = this.toqueNoFundo;
    this.toqueNoFundo = null;
    // Tocar no fundo, sem arrastar, tira a seleção.
    if (toque && !toque.moveu && e.type === "pointerup" && this.podeDesselecionar()) this.props.onSelecionar(null);
  }

  teclaNoFundo(e: KeyboardEvent<SVGSVGElement>) {
    if (e.key === "Escape" && this.podeDesselecionar()) this.props.onSelecionar(null);
  }

  /** No modo "ao redor" (com centro) e no compacto a seleção é o que se vê: não se perde sem querer. */
  private podeDesselecionar() {
    const { compacto, centro, selecionada } = this.props;
    return !compacto && !centro && selecionada !== null;
  }

  // ---- Os pontos ----

  entrar(id: string) {
    if (!this.arrasto) this.acender(id);
  }

  sair(id: string) {
    if (this.arrasto || this.pairado !== id) return;
    this.limparSaida();
    this.saida = setTimeout(() => {
      this.saida = null;
      if (this.pairado === id) this.acender(null);
    }, ATRASO_AO_SAIR);
  }

  focar(id: string) {
    this.acender(id);
  }

  desfocar(id: string) {
    if (this.pairado === id) this.acender(null);
  }

  private acender(id: string | null) {
    this.limparSaida();
    if (this.pairado === id) return;
    this.pairado = id;
    this.desenharLinhas();
    this.avisar.aceso(id);
    this.props.onPairar?.(id);
  }

  private limparSaida() {
    if (this.saida !== null) clearTimeout(this.saida);
    this.saida = null;
  }

  apertar(e: PointerEvent<SVGGElement>, id: string) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    // O fundo não começa a mover a vista; o ponto segue o ponteiro mesmo fora dele.
    e.stopPropagation();
    this.ignorarClique = null;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    this.arrasto = { id, pointerId: e.pointerId, sx: e.clientX, sy: e.clientY, moveu: false };
  }

  clicar(id: string) {
    // O clique que termina um arrasto não seleciona.
    if (this.ignorarClique === id) {
      this.ignorarClique = null;
      return;
    }
    this.props.onSelecionar(id);
  }

  abrir(id: string) {
    this.props.onAbrir?.(id);
  }

  tecla(e: KeyboardEvent<SVGGElement>, id: string) {
    if (e.key === "Enter") {
      e.preventDefault();
      if (this.props.selecionada === id) this.props.onAbrir?.(id);
      else this.props.onSelecionar(id);
    } else if (e.key === " ") {
      e.preventDefault();
      this.props.onSelecionar(id);
    }
  }
}

const TOM_DO_PONTO: Record<TipoDeNo, string> = {
  nota: "text-muted-foreground",
  conteudo: "text-foreground/70",
  livro: "text-foreground/70",
  frase: "text-muted-foreground",
  materia: "text-muted-foreground",
};

/** Nota é círculo, conteúdo é quadrado, livro é retângulo em pé, frase é losango e matéria é hexágono. */
function Forma({ kind, r }: { kind: TipoDeNo; r: number }) {
  if (kind === "nota") return <circle data-forma={kind} r={r} fill="currentColor" />;
  if (kind === "materia") {
    const vertices = [0, 1, 2, 3, 4, 5].map((i) => `${(r * Math.cos((i * Math.PI) / 3)).toFixed(2)},${(r * Math.sin((i * Math.PI) / 3)).toFixed(2)}`);
    return <polygon data-forma={kind} points={vertices.join(" ")} fill="currentColor" />;
  }
  const largura = r * (kind === "conteudo" ? 1.8 : kind === "livro" ? 1.5 : 1.6);
  const altura = kind === "livro" ? r * 2.2 : largura;
  return (
    <rect
      data-forma={kind}
      x={-largura / 2}
      y={-altura / 2}
      width={largura}
      height={altura}
      rx={r * (kind === "conteudo" ? 0.35 : 0.2)}
      transform={kind === "frase" ? "rotate(45)" : undefined}
      fill="currentColor"
    />
  );
}

type PropsDoPonto = {
  no: No;
  estado: EstadoDoPonto;
  nome: Nome | null;
  selecionado: boolean;
  acoes: AcoesDoPonto;
};

const PontoDoGrafo = memo(function PontoDoGrafo({ no, estado, nome, selecionado, acoes }: PropsDoPonto) {
  const { id } = no;
  const r = raioDoPonto(no);
  const registrar = useCallback((el: SVGGElement | null) => acoes.registrar(id, el), [acoes, id]);
  const aceso = estado === "aceso";
  const lugar = nome && LUGARES[nome.lugar];
  const borda = bordaDoPonto(no, selecionado);
  return (
    <g
      ref={registrar}
      role="button"
      tabIndex={0}
      aria-label={rotuloAcessivel(no)}
      aria-current={selecionado ? "true" : undefined}
      className={cn(
        "cursor-pointer touch-none outline-none transition-opacity duration-200 motion-reduce:transition-none",
        aceso ? "text-data brilho-dado" : TOM_DO_PONTO[no.kind],
        estado === "apagado" && "opacity-20",
      )}
      onPointerEnter={() => acoes.entrar(id)}
      onPointerLeave={() => acoes.sair(id)}
      onFocus={() => acoes.focar(id)}
      onBlur={() => acoes.desfocar(id)}
      onPointerDown={(e) => acoes.apertar(e, id)}
      onClick={() => acoes.clicar(id)}
      onDoubleClick={() => acoes.abrir(id)}
      onKeyDown={(e) => acoes.tecla(e, id)}
    >
      {/* Área de toque maior que o ponto. */}
      <circle r={Math.max(12, r + 6)} fill="transparent" />
      {selecionado && (
        <circle r={borda} fill="none" strokeWidth={1.5} vectorEffect="non-scaling-stroke" className="stroke-data" />
      )}
      <Forma kind={no.kind} r={r} />
      {lugar && (
        // Desfaz o zoom da camada: o nome não cresce nem encolhe com a rede.
        <g style={{ transform: `translate(${lugar.dx * borda}px, ${lugar.dy * borda}px) scale(var(--tamanho-do-nome, 1))` }}>
          <text
            x={lugar.x}
            y={lugar.y}
            textAnchor={lugar.dx === 0 ? "middle" : lugar.dx === 1 ? "start" : "end"}
            paintOrder="stroke"
            strokeWidth={3}
            strokeLinejoin="round"
            className={cn(
              "pointer-events-none select-none stroke-background text-[11px] animate-in fade-in-0 duration-200 motion-reduce:animate-none",
              aceso || selecionado ? "fill-foreground" : "fill-muted-foreground",
            )}
          >
            {nome.texto}
          </text>
        </g>
      )}
    </g>
  );
});

/**
 * A rede das páginas, em SVG, com a física do d3-force. Ocupa o tamanho do elemento pai (que
 * define a altura). Cada tipo tem a sua forma, em tons de cinza; o ciano é só do ponto aceso
 * (sob o mouse ou o foco), dos vizinhos e das ligações dele.
 */
export const Grafo = forwardRef<ControlesDoGrafo, PropsDoGrafo>(function Grafo(props, ref) {
  const { rede, selecionada, centro = null, destaque, compacto = false } = props;
  const [aceso, setAceso] = useState<string | null>(null);
  const [nomes, setNomes] = useState(SEM_NOMES);
  const [motor] = useState(() => new MotorDoGrafo(props, movimentoReduzido(), { aceso: setAceso, nomes: setNomes }));
  motor.props = props;

  // A física recomeça só quando muda a forma da rede (pontos, tipos, ligações) ou o centro,
  // não a cada objeto novo de rede com o mesmo conteúdo.
  const forma = useMemo(
    () =>
      `${rede.nos.map((n) => `${n.id}:${n.kind}`).join(",")}|${rede.arestas.map((a) => `${a.de}>${a.para}`).join(",")}`,
    [rede],
  );

  // Antes da rede: o primeiro enquadramento já usa o tamanho de verdade.
  useLayoutEffect(() => motor.observarTamanho(), [motor]);

  useLayoutEffect(() => {
    motor.montarRede(motor.props.rede, centro);
  }, [motor, forma, centro]);

  useEffect(() => () => motor.desmontar(), [motor]);

  // A roda só dá zoom se puder impedir a rolagem da página (o React liga a roda como passiva).
  useEffect(() => (compacto ? undefined : motor.ouvirRoda()), [motor, compacto]);

  useImperativeHandle(ref, () => ({ zoom: (d) => motor.zoom(d), centralizar: () => motor.centralizar() }), [motor]);

  const vizinhos = useMemo(() => {
    const m = new Map<string, string[]>();
    const ligar = (de: string, para: string) => {
      const lista = m.get(de);
      if (lista) lista.push(para);
      else m.set(de, [para]);
    };
    for (const a of rede.arestas) {
      ligar(a.de, a.para);
      ligar(a.para, a.de);
    }
    return m;
  }, [rede.arestas]);
  const ids = useMemo(() => new Set(rede.nos.map((n) => n.id)), [rede.nos]);
  const acesos = useMemo<ReadonlySet<string> | null>(() => {
    if (aceso !== null && ids.has(aceso)) return new Set([aceso, ...(vizinhos.get(aceso) ?? [])]);
    return destaque ?? null;
  }, [aceso, ids, vizinhos, destaque]);
  motor.acesos = acesos;

  // Antes de pintar: o nome do ponto sob o mouse aparece junto com o brilho.
  useLayoutEffect(() => motor.escolherNomes(), [motor, acesos, selecionada, compacto, rede]);

  return (
    <svg
      ref={motor.refSvg}
      role="group"
      aria-label={props["aria-label"]}
      className={cn("block h-full w-full select-none", compacto ? "touch-pan-y" : "cursor-grab touch-none active:cursor-grabbing")}
      onPointerDown={(e) => motor.apertarFundo(e)}
      onPointerMove={(e) => motor.mover(e)}
      onPointerUp={(e) => motor.soltar(e)}
      onPointerCancel={(e) => motor.soltar(e)}
      onKeyDown={(e) => motor.teclaNoFundo(e)}
    >
      <g ref={motor.refCamada}>
        <path
          ref={motor.refLinhas}
          fill="none"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
          className={cn("stroke-white/10 transition-opacity duration-200 motion-reduce:transition-none", acesos && "opacity-50")}
        />
        <path
          ref={motor.refLinhasAcesas}
          fill="none"
          strokeWidth={1.4}
          strokeOpacity={0.8}
          vectorEffect="non-scaling-stroke"
          className="stroke-data"
        />
        {rede.nos.map((no) => {
          const estado: EstadoDoPonto = acesos === null ? "normal" : acesos.has(no.id) ? "aceso" : "apagado";
          const selecionado = no.id === selecionada;
          return (
            <PontoDoGrafo
              key={no.id}
              no={no}
              estado={estado}
              selecionado={selecionado}
              nome={nomes.get(no.id) ?? null}
              acoes={motor}
            />
          );
        })}
      </g>
    </svg>
  );
});
