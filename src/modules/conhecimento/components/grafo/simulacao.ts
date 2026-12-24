import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from "d3-force";
import type { Rede } from "../../lib/rede";
import type { TipoDePagina } from "../../lib/tipos";

/** Um ponto da física: o objeto que o d3 move a cada passo (x e y sempre preenchidos). */
export type Ponto = SimulationNodeDatum & { id: string; kind: TipoDePagina; ligacoes: number; x: number; y: number };
type Ligacao = SimulationLinkDatum<Ponto>;
type Posicao = { x: number; y: number };

export type Simulacao = {
  /** Posição de cada página, pelo id. Os valores são vivos: mudam a cada passo. */
  posicoes: Map<string, Posicao>;
  passo(n?: number): void;
  /** Dá energia de novo à rede (ao arrastar, ao soltar). */
  reaquecer(): void;
  /** Prende o ponto em x,y; com null, solta (o centro continua preso onde ficou). */
  fixar(id: string, x: number | null, y: number | null): void;
  parar(): void;
  /** A rede parou de se mexer. */
  assentada(): boolean;
  /** Ainda se ajeita, mas os pontos já estão perto de onde vão ficar. */
  calma(): boolean;
};

export type OpcoesDaSimulacao = {
  /** Fica fixo em 0,0 (o modo "ao redor da selecionada"). */
  centro?: string | null;
  /** Posições de uma rede anterior: quem continua sai de onde estava (filtros e modos sem recomeçar). */
  inicio?: ReadonlyMap<string, Posicao>;
};

const RAIO_BASE: Record<TipoDePagina, number> = { nota: 3.5, conteudo: 4.5, livro: 4.5, frase: 3 };

/** Raio do ponto: cresce com as ligações, até um teto, para os muito citados não cobrirem a rede. */
export function raioDoPonto(no: { kind: TipoDePagina; ligacoes: number }): number {
  const base = RAIO_BASE[no.kind];
  return base + Math.min(6, Math.sqrt(no.ligacoes) * 1.4);
}

// As forças imitam o mockup aprovado: repulsão forte, links curtos (mais longos quando há um
// conteúdo ou livro na ponta, bem curtos entre a frase e a origem) e uma gravidade leve para o
// centro, que deixa os pontos soltos em órbita.
// A repulsão só alcança 250 px: os soltos orbitam perto da rede, e 1.000 páginas cabem na tela
// com zoom ~0,4 (sem o alcance, ~0,15). θ 1,2 deixa o Barnes-Hut mais barato sem mudar o desenho.
const DISTANCIA_NOTA = 62;
const DISTANCIA_OBRA = 78;
const DISTANCIA_DA_ORIGEM = 40;
const REPULSAO = -220;
const ALCANCE_DA_REPULSAO = 250;
const GRAVIDADE = 0.06;
const REAQUECER = 0.3;
/** A energia em que os pontos quase não trocam mais de lugar (uns 2 segundos depois de começar). */
const CALMA = 0.1;
// A colisão custa 2 a 3 ms por passo com 1.000 pontos; acima disto a repulsão já os separa.
const COLISAO_ATE = 400;
/** Conteúdo e livro: o que tem volume próprio e de onde uma frase pode vir. */
const ehObra = (kind: TipoDePagina) => kind === "conteudo" || kind === "livro";

// A aresta não diz se é a da origem: toda ligação de uma frase com uma obra é tratada como tal.
function distanciaEntre(a: TipoDePagina, b: TipoDePagina): number {
  if ((a === "frase" && ehObra(b)) || (b === "frase" && ehObra(a))) return DISTANCIA_DA_ORIGEM;
  return ehObra(a) || ehObra(b) ? DISTANCIA_OBRA : DISTANCIA_NOTA;
}

// Espiral do d3 (filotaxia): o começo sem sobreposição.
const ANGULO = Math.PI * (3 - Math.sqrt(5));
const espiral = (i: number): Posicao => {
  const r = 10 * Math.sqrt(0.5 + i);
  return { x: r * Math.cos(i * ANGULO), y: r * Math.sin(i * ANGULO) };
};

export function criarSimulacao(rede: Rede, opcoes: OpcoesDaSimulacao = {}): Simulacao {
  const centro = opcoes.centro ?? null;
  const inicio = opcoes.inicio;
  const ids = new Set(rede.nos.map((n) => n.id));
  const arestas = rede.arestas.filter((a) => ids.has(a.de) && ids.has(a.para) && a.de !== a.para);

  const vizinhos = new Map<string, string[]>();
  const ligar = (de: string, para: string) => {
    const lista = vizinhos.get(de);
    if (lista) lista.push(para);
    else vizinhos.set(de, [para]);
  };
  for (const a of arestas) {
    ligar(a.de, a.para);
    ligar(a.para, a.de);
  }

  // Quem já tinha lugar volta para ele; com centro, tudo anda junto para ele cair em 0,0.
  const deslocamento = centro && inicio?.get(centro) ? inicio.get(centro)! : { x: 0, y: 0 };
  const pontos: Ponto[] = rede.nos.map((n, i) => {
    const antes = inicio?.get(n.id);
    const { x, y } = antes ? { x: antes.x - deslocamento.x, y: antes.y - deslocamento.y } : espiral(i);
    return { id: n.id, kind: n.kind, ligacoes: n.ligacoes, x, y };
  });
  const posicoes = new Map<string, Ponto>(pontos.map((p) => [p.id, p]));
  if (inicio) {
    // Quem chega numa rede que já existia nasce perto de um vizinho que já tinha lugar.
    pontos.forEach((p, i) => {
      if (inicio.has(p.id)) return;
      const ancora = (vizinhos.get(p.id) ?? []).find((v) => inicio.has(v));
      if (!ancora) return;
      const a = posicoes.get(ancora)!;
      p.x = a.x + 24 * Math.cos(i * ANGULO);
      p.y = a.y + 24 * Math.sin(i * ANGULO);
    });
  }
  const preso = centro ? posicoes.get(centro) : undefined;
  if (preso) {
    preso.x = preso.fx = 0;
    preso.y = preso.fy = 0;
  }

  const ligacoes: Ligacao[] = arestas.map((a) => ({ source: a.de, target: a.para }));
  const sim = forceSimulation<Ponto, Ligacao>(pontos)
    .force(
      "link",
      forceLink<Ponto, Ligacao>(ligacoes)
        .id((p) => p.id)
        // Ao medir a distância, o d3 já trocou os ids das pontas pelos próprios pontos.
        .distance((l) => distanciaEntre((l.source as Ponto).kind, (l.target as Ponto).kind)),
    )
    .force("repulsao", forceManyBody<Ponto>().strength(REPULSAO).distanceMax(ALCANCE_DA_REPULSAO).theta(1.2))
    .force("x", forceX<Ponto>(0).strength(GRAVIDADE))
    .force("y", forceY<Ponto>(0).strength(GRAVIDADE))
    .stop();
  if (pontos.length <= COLISAO_ATE) sim.force("colisao", forceCollide<Ponto>((p) => raioDoPonto(p) + 3).strength(0.7));
  // Recomeço com lugar guardado: menos energia, a rede se ajeita sem explodir.
  const guardados = inicio ? pontos.filter((p) => inicio.has(p.id)).length : 0;
  if (guardados > pontos.length / 2) sim.alpha(0.5);

  let parada = false;
  return {
    posicoes,
    passo(n = 1) {
      if (!parada) sim.tick(n);
    },
    reaquecer() {
      if (!parada) sim.alpha(Math.max(sim.alpha(), REAQUECER));
    },
    fixar(id, x, y) {
      const p = posicoes.get(id);
      if (!p) return;
      if (x === null || y === null) {
        if (id === centro) return;
        p.fx = null;
        p.fy = null;
        return;
      }
      p.x = p.fx = x;
      p.y = p.fy = y;
      p.vx = 0;
      p.vy = 0;
    },
    parar() {
      parada = true;
      sim.stop();
    },
    assentada() {
      return parada || sim.alpha() < sim.alphaMin();
    },
    calma() {
      return parada || sim.alpha() < CALMA;
    },
  };
}
