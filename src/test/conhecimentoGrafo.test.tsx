import { fireEvent, render, screen } from "@testing-library/react";
import { Grafo } from "@/modules/conhecimento/components/grafo/Grafo";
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
    const discurso = screen.getByRole("button", { name: "Discurso, Nota, 2 ligações" });
    expect(discurso).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("button", { name: "Comunicação – G4, Conteúdo, 1 ligação" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Solta, Nota, 0 ligações" })).toBeInTheDocument();
    // Nota é círculo; conteúdo, quadrado arredondado.
    expect(discurso.querySelector('circle[fill="currentColor"]')).not.toBeNull();
    expect(discurso.querySelector("rect")).toBeNull();
    expect(botao("Comunicação – G4").querySelector('rect[fill="currentColor"]')).not.toBeNull();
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
