import { createRef } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Grafo, type ControlesDoGrafo } from "@/modules/conhecimento/components/grafo/Grafo";
import { criarSimulacao } from "@/modules/conhecimento/components/grafo/simulacao";
import type { No, Rede } from "@/modules/conhecimento/lib/rede";

// Com movimento reduzido a rede assenta na hora (300 passos de uma vez, sem animação).
const matchMediaOriginal = window.matchMedia;
beforeEach(() => {
  window.matchMedia = ((query: string) => ({
    matches: query.includes("prefers-reduced-motion"),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
});
afterEach(() => {
  window.matchMedia = matchMediaOriginal;
});

/** Os passos que o grafo pediu à física, quadro a quadro. */
const passosDados: number[] = [];
vi.mock("@/modules/conhecimento/components/grafo/simulacao", async (original) => {
  const real = await original<typeof import("@/modules/conhecimento/components/grafo/simulacao")>();
  return {
    ...real,
    criarSimulacao: (...a: Parameters<typeof real.criarSimulacao>) => {
      const sim = real.criarSimulacao(...a);
      return { ...sim, passo: (n = 1) => (passosDados.push(n), sim.passo(n)) };
    },
  };
});

const LONGO = "Psicologia financeira aplicada";

const no = (id: string, title: string, kind: No["kind"], ligacoes: number): No => ({ id, title, kind, ligacoes });
const REDE: Rede = {
  nos: [
    no("n1", "Discurso", "nota", 2),
    no("n2", "Storytelling", "nota", 1),
    no("c1", "Comunicação – G4", "conteudo", 1),
    no("n9", "Solta", "nota", 0),
    no("n3", LONGO, "nota", 0),
  ],
  arestas: [
    { de: "c1", para: "n1" },
    { de: "n1", para: "n2" },
  ],
};

type Props = Parameters<typeof Grafo>[0];

function props(mais: Partial<Props> = {}): Props {
  return {
    rede: REDE,
    selecionada: null,
    onSelecionar: vi.fn(),
    "aria-label": "Grafo das páginas",
    ...mais,
  };
}

const botao = (titulo: string) =>
  screen.getByRole("button", { name: (nome) => nome.startsWith(`${titulo},`) });
const rotulo = (titulo: string) => botao(titulo).querySelector("text")?.textContent ?? null;

describe("Grafo", () => {
  it("criarSimulacao dá posições finitas e fixa o centro", () => {
    const sim = criarSimulacao(REDE, { centro: "n1" });
    sim.passo(300);
    expect(sim.posicoes.size).toBe(REDE.nos.length);
    for (const [id, p] of sim.posicoes) {
      expect(Number.isFinite(p.x), id).toBe(true);
      expect(Number.isFinite(p.y), id).toBe(true);
    }
    expect(sim.posicoes.get("n1")).toEqual(expect.objectContaining({ x: 0, y: 0 }));
    // Os outros se espalham em volta.
    const solta = sim.posicoes.get("n9")!;
    expect(Math.hypot(solta.x, solta.y)).toBeGreaterThan(10);

    // Fixar segura o ponto onde foi posto; soltar devolve à física.
    sim.fixar("n2", 40, -30);
    sim.passo(5);
    expect(sim.posicoes.get("n2")).toEqual(expect.objectContaining({ x: 40, y: -30 }));
    sim.fixar("n2", null, null);
    sim.reaquecer();
    sim.passo(50);
    expect(sim.posicoes.get("n2")).not.toEqual(expect.objectContaining({ x: 40, y: -30 }));
    sim.parar();
  });

  it("um botão por página, com o rótulo", () => {
    render(<Grafo {...props()} />);
    expect(screen.getByRole("group", { name: "Grafo das páginas" })).toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(REDE.nos.length);
    const discurso = screen.getByRole("button", { name: "Discurso, Conceito, 2 ligações" });
    expect(discurso).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("button", { name: "Comunicação – G4, Conteúdo, 1 ligação" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Solta, Conceito, 0 ligações" })).toBeInTheDocument();
    // Conceito é círculo; conteúdo, quadrado arredondado.
    expect(discurso.querySelector('circle[fill="currentColor"]')).not.toBeNull();
    expect(discurso.querySelector("rect")).toBeNull();
    expect(botao("Comunicação – G4").querySelector('rect[fill="currentColor"]')).not.toBeNull();
  });

  const OBRAS: Rede = {
    nos: [
      no("n", "Uma nota", "nota", 0),
      no("c", "Um curso", "conteudo", 0),
      no("l", "Um livro", "livro", 1),
      no("f", "Uma frase", "frase", 1),
    ],
    arestas: [{ de: "f", para: "l" }],
  };

  it("cada tipo tem a sua forma", () => {
    render(<Grafo {...props({ rede: OBRAS })} />);
    const forma = (titulo: string) => botao(titulo).querySelector("[data-forma]")!;
    const medida = (titulo: string, atributo: string) => Number(forma(titulo).getAttribute(atributo));
    for (const [titulo, tipo, tag] of [
      ["Uma nota", "nota", "circle"],
      ["Um curso", "conteudo", "rect"],
      ["Um livro", "livro", "rect"],
      ["Uma frase", "frase", "rect"],
    ]) {
      expect(forma(titulo)).toHaveAttribute("data-forma", tipo);
      expect(forma(titulo).tagName).toBe(tag);
      expect(forma(titulo)).toHaveAttribute("fill", "currentColor");
    }
    // Conteúdo é quadrado, livro é retângulo em pé, frase é o quadrado virado (losango).
    expect(medida("Um curso", "height")).toBe(medida("Um curso", "width"));
    expect(medida("Um livro", "height")).toBeGreaterThan(medida("Um livro", "width"));
    expect(medida("Uma frase", "height")).toBe(medida("Uma frase", "width"));
    expect(forma("Uma frase").getAttribute("transform")).toBe("rotate(45)");
    for (const titulo of ["Um curso", "Um livro"]) expect(forma(titulo)).not.toHaveAttribute("transform");
    expect(screen.getByRole("button", { name: "Um livro, Livro, 1 ligação" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Uma frase, Frase, 1 ligação" })).toBeInTheDocument();
  });

  it("a frase, pequena, tem a mesma área de toque e o mesmo destaque", () => {
    render(<Grafo {...props({ rede: OBRAS, selecionada: "f" })} />);
    expect(botao("Uma frase").querySelector('circle[fill="transparent"]')).toHaveAttribute("r", "12");
    expect(botao("Uma frase").querySelector("circle.stroke-data")).not.toBeNull();
    fireEvent.pointerEnter(botao("Uma frase"));
    expect(botao("Uma frase")).toHaveClass("text-data", "brilho-dado");
    expect(botao("Um livro")).toHaveClass("brilho-dado");
    expect(botao("Uma nota")).toHaveClass("opacity-20");
  });

  it("livro puxa como conteúdo; a frase fica junto da origem", () => {
    const distancia = (a: No["kind"], b: No["kind"]) => {
      const sim = criarSimulacao({ nos: [no("a", "A", a, 1), no("b", "B", b, 1)], arestas: [{ de: "a", para: "b" }] });
      sim.passo(300);
      const p = sim.posicoes.get("a")!;
      const q = sim.posicoes.get("b")!;
      sim.parar();
      return Math.hypot(p.x - q.x, p.y - q.y);
    };
    expect(distancia("nota", "livro")).toBeCloseTo(distancia("nota", "conteudo"), 5);
    expect(distancia("nota", "livro")).toBeGreaterThan(distancia("nota", "nota"));
    for (const origem of ["livro", "conteudo"] as const) {
      expect(distancia("frase", origem)).toBeLessThan(distancia("nota", "nota"));
    }
  });

  it("pairar acende os vizinhos", () => {
    const onPairar = vi.fn();
    render(<Grafo {...props({ onPairar })} />);
    expect(botao("Storytelling")).not.toHaveClass("brilho-dado");
    expect(botao("Solta")).not.toHaveClass("opacity-20");

    fireEvent.pointerEnter(botao("Discurso"));
    expect(onPairar).toHaveBeenCalledWith("n1");
    for (const aceso of ["Discurso", "Storytelling", "Comunicação – G4"]) {
      expect(botao(aceso)).toHaveClass("text-data", "brilho-dado");
      expect(botao(aceso)).not.toHaveClass("opacity-20");
    }
    expect(botao("Solta")).toHaveClass("opacity-20");
    expect(botao("Solta")).not.toHaveClass("brilho-dado");

    // O foco pelo teclado acende do mesmo jeito.
    fireEvent.focus(botao("Solta"));
    expect(onPairar).toHaveBeenLastCalledWith("n9");
    expect(botao("Solta")).toHaveClass("brilho-dado");
    expect(botao("Storytelling")).toHaveClass("opacity-20");
  });

  it("clicar seleciona e Enter de novo abre", () => {
    const onSelecionar = vi.fn();
    const onAbrir = vi.fn();
    const { rerender } = render(<Grafo {...props({ onSelecionar, onAbrir })} />);

    fireEvent.click(botao("Discurso"));
    expect(onSelecionar).toHaveBeenCalledWith("n1");
    expect(onAbrir).not.toHaveBeenCalled();

    rerender(<Grafo {...props({ onSelecionar, onAbrir, selecionada: "n1" })} />);
    fireEvent.keyDown(botao("Discurso"), { key: "Enter" });
    expect(onAbrir).toHaveBeenCalledWith("n1");

    // Enter numa página que não é a selecionada só seleciona.
    fireEvent.keyDown(botao("Storytelling"), { key: "Enter" });
    expect(onSelecionar).toHaveBeenLastCalledWith("n2");
    expect(onAbrir).toHaveBeenCalledTimes(1);

    // Clique duplo abre.
    fireEvent.doubleClick(botao("Solta"));
    expect(onAbrir).toHaveBeenLastCalledWith("n9");
  });

  it("o nome não cresce com o zoom, e aproximar mostra os que não cabiam", () => {
    vi.useFakeTimers();
    try {
      // Vinte notas ligadas à mesma: em volta dela não há lugar para vinte nomes compridos.
      const nos = [no("m", "Meio", "nota", 20), ...Array.from({ length: 20 }, (_, i) => no(`v${i}`, `Vizinha número ${i}`, "nota", 1))];
      const rede: Rede = { nos, arestas: nos.slice(1).map((n) => ({ de: "m", para: n.id })) };
      const ref = createRef<ControlesDoGrafo>();
      const { container } = render(<Grafo {...props({ rede })} ref={ref} />);
      const camada = container.querySelector<SVGGElement>("svg > g")!;
      const zoom = () => Number(/scale\(([\d.]+)\)/.exec(camada.getAttribute("transform")!)![1]);
      const noTamanhoDaTela = () => zoom() * Number(camada.style.getPropertyValue("--tamanho-do-nome"));
      const nomes = () => container.querySelectorAll("text").length;
      const grupoDoNome = () => botao("Meio").querySelector("text")!.parentElement!.style.transform;
      const mexer = (direcao: 1 | -1, vezes: number) =>
        act(() => {
          for (let i = 0; i < vezes; i++) ref.current!.zoom(direcao);
          vi.runOnlyPendingTimers();
        });

      expect(noTamanhoDaTela()).toBeCloseTo(1, 2);
      expect(grupoDoNome()).toContain("scale(var(--tamanho-do-nome");
      mexer(-1, 6);
      const longe = nomes();
      expect(noTamanhoDaTela()).toBeCloseTo(1, 2);
      expect(longe).toBeLessThan(nos.length);
      expect(rotulo("Meio")).toBe("Meio"); // a mais ligada vem primeiro
      mexer(1, 6);
      expect(noTamanhoDaTela()).toBeCloseTo(1, 2);
      expect(nomes()).toBeGreaterThan(longe);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a selecionada mostra o nome mesmo sem espaço, e o nome começa depois do anel", () => {
    vi.useFakeTimers();
    try {
      const nos = [no("m", "Meio", "nota", 30), ...Array.from({ length: 30 }, (_, i) => no(`v${i}`, `Vizinha número ${i}`, "nota", 1))];
      const rede: Rede = { nos, arestas: nos.slice(1).map((n) => ({ de: "m", para: n.id })) };
      const ref = createRef<ControlesDoGrafo>();
      const { container, rerender } = render(<Grafo {...props({ rede })} ref={ref} />);
      act(() => {
        for (let i = 0; i < 12; i++) ref.current!.zoom(-1);
        vi.runOnlyPendingTimers();
      });
      const semNome = nos.find((n) => rotulo(n.title) === null)!;
      expect(semNome).toBeDefined();
      rerender(<Grafo {...props({ rede, selecionada: semNome.id })} ref={ref} />);
      expect(rotulo(semNome.title)).toBe(semNome.title);
      const anel = Number(container.querySelector("circle.stroke-data")!.getAttribute("r"));
      const grupo = botao(semNome.title).querySelector("text")!.parentElement!.style.transform;
      const [x, y] = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(grupo)!.slice(1).map(Number);
      expect(Math.abs(x) + Math.abs(y)).toBeCloseTo(anel, 5);
    } finally {
      vi.useRealTimers();
    }
  });

  it("numa rede grande os nomes esperam ela se arranjar, e quem já tem nome não o perde", () => {
    window.matchMedia = matchMediaOriginal; // com animação
    vi.useFakeTimers();
    try {
      const nos = Array.from({ length: 50 }, (_, i) => no(`p${i}`, `Página ${i}`, "nota", 1));
      const { container, rerender } = render(<Grafo {...props({ rede: { nos, arestas: [] } })} />);
      const nomes = () => [...container.querySelectorAll("text")].map((t) => t.textContent);
      const passar = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
      passar(600);
      expect(nomes()).toEqual([]);
      // O nome pedido não espera.
      fireEvent.pointerEnter(botao("Página 7"));
      expect(nomes()).toEqual(["Página 7"]);
      fireEvent.pointerLeave(botao("Página 7"));
      passar(4000);
      const calmos = nomes();
      expect(calmos.length).toBeGreaterThan(20);
      // Chegam páginas com a tela aberta: a rede se arranja de novo, e só as novas esperam.
      const novas = Array.from({ length: 10 }, (_, i) => no(`n${i}`, `Nova ${i}`, "nota", 1));
      rerender(<Grafo {...props({ rede: { nos: [...nos, ...novas], arestas: [] } })} />);
      passar(300);
      expect(nomes().length).toBeGreaterThan(calmos.length / 2);
      expect(nomes().some((n) => n?.startsWith("Nova"))).toBe(false);
      passar(4000);
      expect(nomes().some((n) => n?.startsWith("Nova"))).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("páginas novas com a rede já parada também esperam para mostrar o nome", () => {
    window.matchMedia = matchMediaOriginal;
    vi.useFakeTimers();
    try {
      const nos = Array.from({ length: 50 }, (_, i) => no(`p${i}`, `Página ${i}`, "nota", 1));
      const { container, rerender } = render(<Grafo {...props({ rede: { nos, arestas: [] } })} />);
      act(() => void vi.advanceTimersByTime(9000));
      const novas = Array.from({ length: 10 }, (_, i) => no(`n${i}`, `Nova ${i}`, "nota", 1));
      const daNova = () => [...container.querySelectorAll("text")].filter((t) => t.textContent?.startsWith("Nova"));
      rerender(<Grafo {...props({ rede: { nos: [...nos, ...novas], arestas: [] } })} />);
      expect(daNova()).toHaveLength(0);
      act(() => void vi.advanceTimersByTime(300));
      expect(daNova()).toHaveLength(0);
      act(() => void vi.advanceTimersByTime(4000));
      expect(daNova().length).toBeGreaterThan(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([15, 60, 120, 144])("com %s quadros por segundo, a física dá 60 passos por segundo e começa por um", (quadros) => {
    window.matchMedia = matchMediaOriginal;
    vi.useFakeTimers();
    vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => setTimeout(() => f(performance.now()), 1000 / quadros));
    vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
    try {
      passosDados.length = 0;
      const { rerender, unmount } = render(<Grafo {...props()} />);
      act(() => void vi.advanceTimersByTime(1000));
      expect(passosDados[0]).toBe(1);
      const total = passosDados.reduce((a, b) => a + b, 0);
      expect(total).toBeGreaterThan(54);
      expect(total).toBeLessThan(66);
      // Parada há tempos, a rede recomeça também por um passo: sem salto.
      act(() => void vi.advanceTimersByTime(20_000));
      const ateParar = passosDados.length;
      act(() => void vi.advanceTimersByTime(5000));
      expect(passosDados).toHaveLength(ateParar);
      rerender(<Grafo {...props({ rede: { nos: [...REDE.nos, no("n8", "Nova", "nota", 0)], arestas: REDE.arestas } })} />);
      act(() => void vi.advanceTimersByTime(300));
      expect(passosDados.length).toBeGreaterThan(ateParar);
      expect(passosDados[ateParar]).toBe(1);
      unmount();
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it("num aparelho lento a espera dos nomes tem fim", () => {
    window.matchMedia = matchMediaOriginal;
    vi.useFakeTimers();
    vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => setTimeout(() => f(performance.now()), 200));
    vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
    try {
      const nos = Array.from({ length: 50 }, (_, i) => no(`p${i}`, `Página ${i}`, "nota", 1));
      const { container, unmount } = render(<Grafo {...props({ rede: { nos, arestas: [] } })} />);
      act(() => void vi.advanceTimersByTime(2000));
      expect(container.querySelectorAll("text")).toHaveLength(0);
      // Com 5 quadros por segundo, a rede ainda está longe de parar.
      act(() => void vi.advanceTimersByTime(1000));
      expect(container.querySelectorAll("text").length).toBeGreaterThan(20);
      unmount();
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it.each(["o evento", "a promessa (Safari)"])("a letra do app chega depois da tela: os nomes são medidos de novo, por %s", async (caminho) => {
    let porLetra = 1;
    vi.stubGlobal("OffscreenCanvas", class {
      getContext = () => ({ font: "", measureText: (t: string) => ({ width: t.length * porLetra }) });
    });
    let pronta = () => {};
    const letras = Object.assign(new EventTarget(), { ready: new Promise<void>((ok) => (pronta = ok)) });
    Object.defineProperty(document, "fonts", { configurable: true, value: letras });
    try {
      const { container } = render(<Grafo {...props()} />);
      expect(container.querySelectorAll("text")).toHaveLength(REDE.nos.length);
      porLetra = 500; // mais largos que a tela: nenhum cabe
      if (caminho === "o evento") letras.dispatchEvent(new Event("loadingdone"));
      else pronta();
      await waitFor(() => expect(container.querySelectorAll("text")).toHaveLength(0));
    } finally {
      vi.unstubAllGlobals();
      Reflect.deleteProperty(document, "fonts");
    }
  });

  it("título longo encurtado", () => {
    expect(LONGO).toHaveLength(30);
    const { unmount } = render(<Grafo {...props()} />);
    expect(rotulo(LONGO)).toBe(`${LONGO.slice(0, 24)}…`);
    expect(rotulo("Discurso")).toBe("Discurso");
    // Aceso, o título aparece inteiro.
    fireEvent.pointerEnter(botao(LONGO));
    expect(rotulo(LONGO)).toBe(LONGO);
    unmount();

    // O compacto mostra só os títulos acesos.
    render(<Grafo {...props({ compacto: true })} />);
    expect(rotulo("Discurso")).toBeNull();
    fireEvent.pointerEnter(botao("Discurso"));
    expect(rotulo("Discurso")).toBe("Discurso");
    expect(rotulo("Storytelling")).toBe("Storytelling");
    expect(rotulo("Solta")).toBeNull();
  });
});
