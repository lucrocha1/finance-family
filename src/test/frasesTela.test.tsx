import { useState } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/ui/sonner";
import { useIsMobile } from "@/hooks/use-mobile";
import type { EditorDeTexto } from "@/modules/conhecimento/editor/EditorDeTexto";
import { useArquivos } from "@/modules/conhecimento/hooks/useArquivos";
import { useAssuntos } from "@/modules/conhecimento/hooks/useAssuntos";
import { useCitacoes } from "@/modules/conhecimento/hooks/useCitacoes";
import { usePagina } from "@/modules/conhecimento/hooks/usePagina";
import { usePaginas } from "@/modules/conhecimento/hooks/usePaginas";
import { fraseDoDia } from "@/modules/conhecimento/lib/frases";
import type { CamposDaPagina, Citacao, Link, NovaPagina, Pagina, PaginaCompleta } from "@/modules/conhecimento/lib/tipos";
import FrasesPage from "@/modules/conhecimento/pages/Frases";
import PaginaPage from "@/modules/conhecimento/pages/Pagina";

// A tela Frases, a janela "Nova frase" e a página da frase, com os hooks do módulo no lugar do banco.

vi.mock("@/modules/conhecimento/hooks/usePaginas", () => ({ usePaginas: vi.fn() }));
vi.mock("@/modules/conhecimento/hooks/useAssuntos", () => ({ useAssuntos: vi.fn() }));
vi.mock("@/modules/conhecimento/hooks/useArquivos", () => ({ useArquivos: vi.fn() }));
vi.mock("@/modules/conhecimento/hooks/usePagina", () => ({ usePagina: vi.fn() }));
vi.mock("@/modules/conhecimento/hooks/useCitacoes", () => ({ useCitacoes: vi.fn() }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
// O banco, só para o useCitacoes de verdade (as menções sem link que falham).
const banco = vi.hoisted(() => ({ linhas: {} as Record<string, unknown[]>, rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => {
  const ler = (tabela: string) => {
    const consulta: Record<string, unknown> = {
      then: (ok: (r: unknown) => void) => Promise.resolve({ data: banco.linhas[tabela] ?? [], error: null }).then(ok),
    };
    for (const metodo of ["select", "eq", "in"]) consulta[metodo] = () => consulta;
    return consulta;
  };
  return { supabase: { from: ler, rpc: banco.rpc } };
});
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/modules/conhecimento/editor/EditorDeTexto", async () => {
  const React = await import("react");
  const EditorDeTexto = (props: Parameters<typeof EditorDeTexto_>[0]) =>
    React.createElement("textarea", { "aria-label": "Texto da página", defaultValue: props.markdown });
  return { EditorDeTexto };
});
declare const EditorDeTexto_: typeof EditorDeTexto;

const pagina = (over: Partial<Pagina>): Pagina => ({
  id: "p", kind: "nota", title: "Página", subject_id: null, tags: [], cover: null, source: null, status: null,
  url: null, author: null, quote: null, place: null, source_note_id: null, started_on: null, finished_on: null, pages: null, rating: null,
  college_course_id: null, class_day: null, completed_at: null, created_at: "2026-12-01T10:00:00", updated_at: "2026-12-01T10:00:00", ...over,
});
const frase = (over: Partial<Pagina>) => pagina({ kind: "frase", ...over });

const LIVRO = pagina({ id: "l1", kind: "livro", title: "Sobre a brevidade da vida", author: "Sêneca", status: "concluido", subject_id: "a1" });
const VIDEO = pagina({ id: "c1", kind: "conteudo", title: "25 mandamentos do dinheiro", source: "video", status: "quero", subject_id: "a2" });
const NOTA = pagina({ id: "n1", title: "Produtividade" });
const TEMPO = frase({
  id: "f1", title: "Não é que tenhamos pouco tempo", quote: "Não é que tenhamos pouco tempo, mas desperdiçamos muito.",
  source_note_id: "l1", place: "14", subject_id: "a1", tags: ["tempo"], created_at: "2026-12-10T10:00:00",
});
const PAGUE = frase({
  id: "f2", title: "Pague-se primeiro", quote: "Pague-se primeiro:\no investimento sai no dia em que o dinheiro entra.",
  source_note_id: "c1", place: "12:40", subject_id: "a2", created_at: "2026-12-15T10:00:00",
});
const COISAS = frase({
  id: "f3", title: "Não são as coisas", quote: "Não são as coisas que nos perturbam.", author: "Epicteto", created_at: "2026-12-05T10:00:00",
});
const SOLTA = frase({ id: "f4", title: "Sem ninguém", quote: "Uma frase sem ninguém.", created_at: "2026-12-20T10:00:00" });
const FRASES = [TEMPO, PAGUE, COISAS, SOLTA];
const TUDO = [LIVRO, VIDEO, NOTA, ...FRASES];
const HOJE = "2026-12-22";

type Mudanca = Partial<CamposDaPagina>;

/** A lista de páginas: a criada entra nela, como no hook de verdade. */
function mockPaginas(lista: Pagina[] = TUDO, links: Link[] = [], over: Record<string, unknown> = {}) {
  const criar = vi.fn(async (n: NovaPagina): Promise<Pagina | null> => {
    const { title, ...campos } = n;
    return pagina({ created_at: "2026-12-22T15:00:00", ...campos, id: `nova-${criar.mock.calls.length}`, title: typeof title === "function" ? title([]) : title });
  });
  const mudar: { lista?: (l: Pagina[]) => void } = {};
  vi.mocked(usePaginas).mockImplementation(() => {
    const [paginas, setPaginas] = useState(lista);
    mudar.lista = setPaginas;
    return {
      paginas, links, loading: false, recarregar: vi.fn(async () => {}), previa: vi.fn(async () => null), atualizar: vi.fn(), buscar: vi.fn(),
      criar: async (n: NovaPagina) => {
        const nova = await criar(n);
        if (nova) setPaginas((l) => [nova, ...l]);
        return nova;
      },
      ...over,
    } as unknown as ReturnType<typeof usePaginas>;
  });
  return { criar, mudarLista: (l: Pagina[]) => act(() => mudar.lista!(l)) };
}

/** Quem cita cada frase; sem a frase aqui, ninguém. */
function mockCitacoes(porId: Record<string, Citacao[]> = {}, over: Record<string, unknown> = {}) {
  vi.mocked(useCitacoes).mockImplementation(
    (p) =>
      ({
        citadoEm: (p && porId[p.id]) ?? [], mencoes: [], loading: false, ligar: vi.fn(async () => true), recarregar: vi.fn(), ...over,
      }) as unknown as ReturnType<typeof useCitacoes>,
  );
}

/** A página aberta: mudar a frase ou um campo aparece na hora. */
function mockPagina(inicial: Pagina, over: Record<string, unknown> = {}) {
  const api = {
    atualizar: vi.fn(async (_c: Mudanca): Promise<boolean> => true),
    renomear: vi.fn(async (_t: string): Promise<string | null> => null),
    mudarFrase: vi.fn((_t: string) => {}), sairDaFrase: vi.fn(),
    mudarTipo: vi.fn(async () => true), excluir: vi.fn(async () => true),
    mudarTexto: vi.fn(), salvarAgora: vi.fn(async () => {}), resolverConflito: vi.fn(async () => {}), recarregar: vi.fn(async () => {}),
  };
  vi.mocked(usePagina).mockImplementation(() => {
    const [p, setP] = useState<PaginaCompleta | null>({ ...inicial, content: "" });
    return {
      loading: false, naoExiste: false, erroAoCarregar: false, estado: "salvo", versaoDoTexto: 0, conflito: null, ...api, ...over,
      pagina: p,
      atualizar: async (campos: Mudanca) => {
        setP((x) => x && { ...x, ...campos });
        return api.atualizar(campos);
      },
      mudarFrase: (quote: string) => {
        api.mudarFrase(quote);
        setP((x) => x && { ...x, quote });
      },
    } as unknown as ReturnType<typeof usePagina>;
  });
  return api;
}

function adiado<T>() {
  let resolver!: (v: T) => void;
  const promessa = new Promise<T>((ok) => (resolver = ok));
  return { promessa, resolver };
}

const Endereco = () => <span data-testid="endereco">{useLocation().pathname}</span>;
const renderizar = (caminho = "/conhecimento/frases") =>
  render(
    <MemoryRouter initialEntries={[caminho]}>
      <Routes>
        <Route path="/conhecimento/frases" element={<FrasesPage />} />
        {["notas", "aprendizado", "livros", "frases"].map((tela) => (
          <Route key={tela} path={`/conhecimento/${tela}/:id`} element={<PaginaPage />} />
        ))}
        <Route path="*" element={null} />
      </Routes>
      <Endereco />
    </MemoryRouter>,
  );

const endereco = () => screen.getByTestId("endereco");
const clicar = async (el: HTMLElement) => {
  await act(async () => {
    fireEvent.click(el);
  });
};
const preencher = async (el: HTMLElement, valor: string) => {
  fireEvent.focus(el);
  fireEvent.change(el, { target: { value: valor } });
  await act(async () => {
    fireEvent.blur(el);
  });
};

const dia = () => screen.getByRole("region", { name: /^Frase do dia/ });
const lista = () => screen.getByRole("list", { name: "Frases" });
const cartoes = () => within(lista()).getAllByRole("listitem");
const cartao = (texto: RegExp) => within(lista()).getByRole("button", { name: texto });
const lateral = () => screen.getByRole("complementary", { name: "Frase escolhida" });
const buscar = (texto: string) => fireEvent.change(screen.getByRole("searchbox", { name: "Buscar nas frases" }), { target: { value: texto } });
const janela = () => screen.getByRole("dialog", { name: "Nova frase" });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-22T15:00:00Z"));
  localStorage.clear();
  vi.clearAllMocks();
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
  vi.mocked(useIsMobile).mockReturnValue(false);
  vi.mocked(useAssuntos).mockReturnValue({
    assuntos: [{ id: "a1", name: "Filosofia", position: 0 }, { id: "a2", name: "Finanças", position: 1 }], loading: false, criar: vi.fn(async () => null),
  } as unknown as ReturnType<typeof useAssuntos>);
  vi.mocked(useArquivos).mockReturnValue({ urlDe: () => undefined, enviar: vi.fn(), apagar: vi.fn() } as unknown as ReturnType<typeof useArquivos>);
  mockPaginas();
  mockCitacoes();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("Frase do dia", () => {
  const doDia = (passo = 0) => fraseDoDia(FRASES, HOJE, passo)!;
  const mostra = (f: Pagina) => expect(dia().querySelector("blockquote")!.textContent).toBe(`“${f.quote}”`);

  it("é a do dia, com a data e a origem, e o filtro e a busca não a mudam", () => {
    renderizar();
    expect(dia()).toHaveAccessibleName("Frase do dia · 22/12/2026");
    mostra(doDia());
    fireEvent.click(screen.getByRole("button", { name: "Soltas" }));
    buscar("nada disso existe");
    mostra(doDia());
  });

  it("Outra passa por todas e volta à primeira, sem gravar nada; reabrir mostra a do dia", () => {
    const { unmount } = renderizar();
    const vistas = new Set([doDia().id]);
    for (let passo = 1; passo <= FRASES.length; passo++) {
      fireEvent.click(within(dia()).getByRole("button", { name: "Outra" }));
      mostra(doDia(passo));
      vistas.add(doDia(passo).id);
    }
    expect(vistas.size).toBe(FRASES.length);
    mostra(doDia());
    fireEvent.click(within(dia()).getByRole("button", { name: "Outra" }));
    expect(localStorage).toHaveLength(0);
    unmount();
    renderizar();
    mostra(doDia());
  });

  it("com uma frase só não há Outra, nem quando as demais são de hoje", () => {
    mockPaginas([COISAS]);
    const { unmount } = renderizar();
    mostra(COISAS);
    expect(dia()).toHaveTextContent("Epicteto");
    expect(within(dia()).queryByRole("button", { name: "Outra" })).not.toBeInTheDocument();
    unmount();
    mockPaginas([COISAS, { ...SOLTA, created_at: "2026-12-22T12:00:00" }]);
    renderizar();
    mostra(COISAS);
    expect(within(dia()).queryByRole("button", { name: "Outra" })).not.toBeInTheDocument();
  });

  it("sem origem nem quem disse, diz Sem origem", () => {
    mockPaginas([SOLTA]);
    renderizar();
    expect(dia()).toHaveTextContent("Sem origem");
  });

  it("Ver ao lado a escolhe na lateral, mesmo fora do filtro; no celular, Abrir vai para a página", () => {
    mockPaginas([LIVRO, TEMPO]);
    const { unmount } = renderizar();
    fireEvent.click(screen.getByRole("button", { name: "Soltas" }));
    fireEvent.click(within(dia()).getByRole("button", { name: "Ver ao lado" }));
    expect(lateral()).toHaveTextContent("“Não é que tenhamos pouco tempo, mas desperdiçamos muito.”");
    expect(screen.getByText("Nenhuma frase encontrada.")).toBeInTheDocument();
    unmount();

    vi.mocked(useIsMobile).mockReturnValue(true);
    renderizar();
    expect(within(dia()).queryByRole("button", { name: "Ver ao lado" })).not.toBeInTheDocument();
    mockPagina(TEMPO);
    fireEvent.click(within(dia()).getByRole("link", { name: "Abrir" }));
    expect(endereco()).toHaveTextContent(/^\/conhecimento\/frases\/f1$/);
  });
});

describe("Os cartões", () => {
  const nomes = () => cartoes().map((c) => FRASES.find((f) => c.textContent!.includes(f.quote!))!.id);

  it("da mais nova para a mais antiga, com a frase inteira, a origem e quantas páginas citam", () => {
    mockPaginas(TUDO, [
      { from_note_id: "n1", to_title: TEMPO.title.toLowerCase() },
      { from_note_id: "c1", to_title: TEMPO.title.toLowerCase() },
    ]);
    renderizar();
    expect(nomes()).toEqual(["f4", "f2", "f1", "f3"]);
    const [solta, pague, tempo, coisas] = cartoes();
    expect(within(solta).getByText("Sem origem")).toHaveClass("text-faint");
    expect(pague).toHaveTextContent("25 mandamentos do dinheiro (vídeo), aos 12:40");
    // As quebras de linha da frase aparecem.
    expect(within(pague).getByText(/^“Pague-se primeiro/)).toHaveClass("whitespace-pre-wrap");
    expect(tempo).toHaveTextContent("Sêneca · Sobre a brevidade da vida, p. 14");
    expect(tempo).toHaveTextContent("citada em 2");
    expect(coisas).toHaveTextContent("Epicteto");
    // Ter origem não é ser citada.
    expect(pague).toHaveTextContent("ainda não citada");
  });

  it("os quatro filtros e a busca sem acento, no texto, no nome, em quem disse e na origem", () => {
    renderizar();
    const filtrar = (nome: string) => fireEvent.click(screen.getByRole("button", { name: nome }));
    expect(screen.getByRole("button", { name: "Todas" })).toHaveAttribute("aria-pressed", "true");
    filtrar("De livros");
    expect(nomes()).toEqual(["f1"]);
    filtrar("De conteúdos");
    expect(nomes()).toEqual(["f2"]);
    filtrar("Soltas");
    expect(nomes()).toEqual(["f4", "f3"]);
    buscar("EPICTETO");
    expect(nomes()).toEqual(["f3"]);
    filtrar("Todas");
    buscar("seneca");
    expect(nomes()).toEqual(["f1"]);
    buscar("mandamentos");
    expect(nomes()).toEqual(["f2"]);
    buscar("nao sao as coisas que nos");
    expect(nomes()).toEqual(["f3"]);
    buscar("xyz");
    expect(screen.getByText("Nenhuma frase encontrada.")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Frases" })).not.toBeInTheDocument();
  });

  it("no celular, o cartão é um link para a página, e não há lateral", () => {
    vi.mocked(useIsMobile).mockReturnValue(true);
    renderizar();
    expect(within(lista()).queryByRole("button")).not.toBeInTheDocument();
    expect(within(lista()).getByRole("link", { name: /pouco tempo/ })).toHaveAttribute("href", "/conhecimento/frases/f1");
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    expect(useCitacoes).not.toHaveBeenCalled();
  });

  it("enquanto a lista carrega, não diz que não há frases", () => {
    mockPaginas([], [], { loading: true });
    renderizar();
    expect(screen.queryByText("Nenhuma frase ainda")).not.toBeInTheDocument();
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  });

  it("falha ao ler não diz que não há frases, e Tentar de novo lê outra vez", async () => {
    const recarregar = vi.fn(async () => {});
    mockPaginas([], [], { erro: true, recarregar });
    renderizar();
    expect(screen.getByText("Não deu para carregar")).toBeInTheDocument();
    expect(screen.queryByText(/^Nenhuma frase/)).not.toBeInTheDocument();
    await clicar(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(recarregar).toHaveBeenCalledTimes(1);
  });
});

describe("A lateral", () => {
  const CITA: Citacao[] = [
    { id: "n1", title: "Produtividade", kind: "nota", trecho: "O problema não é a agenda cheia." },
    { id: "l1", title: "Sobre a brevidade da vida", kind: "livro", trecho: "" },
  ];
  const campo = (nome: string) => within(lateral()).getByText(nome).nextElementSibling as HTMLElement;

  it("começa pedindo uma escolha, e clicar num cartão mostra a frase, os campos e quem cita", () => {
    mockCitacoes({ f1: CITA });
    renderizar();
    expect(lateral()).toHaveTextContent("Escolha uma frase");
    expect(useCitacoes).not.toHaveBeenCalled();
    fireEvent.click(cartao(/pouco tempo/));
    expect(cartao(/pouco tempo/)).toHaveAttribute("aria-pressed", "true");
    expect(within(lista()).getAllByRole("button", { pressed: true })).toHaveLength(1);
    expect(endereco()).toHaveTextContent(/^\/conhecimento\/frases$/);

    // A frase aparece uma vez só, e as notas mostram o que há em volta da citação.
    expect(within(lateral()).getAllByText(/desperdiçamos muito/)).toHaveLength(1);
    expect(within(campo("De onde veio")).getByRole("link", { name: "Sobre a brevidade da vida" })).toHaveAttribute("href", "/conhecimento/livros/l1");
    expect(campo("Página")).toHaveTextContent("p. 14");
    // Sem quem disse, vale o autor do livro.
    expect(campo("Quem disse")).toHaveTextContent("Sêneca");
    expect(campo("Assunto")).toHaveTextContent("Filosofia");
    expect(within(lateral()).getByRole("link", { name: "Abrir página" })).toHaveAttribute("href", "/conhecimento/frases/f1");
    const citada = within(lateral()).getByRole("region", { name: "Citada em · 2" });
    const quem = within(citada).getAllByRole("link");
    expect(quem.map((a) => a.getAttribute("href"))).toEqual(["/conhecimento/notas/n1", "/conhecimento/livros/l1"]);
    expect(quem[0]).toHaveTextContent("ProdutividadeO problema não é a agenda cheia.");
    expect(quem[1].textContent).toBe("Sobre a brevidade da vida");
    // Só leitura.
    expect(within(lateral()).queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("a do conteúdo diz Minuto ou página; a solta, Sem origem; não citada, avisa", () => {
    renderizar();
    fireEvent.click(cartao(/Pague-se/));
    expect(campo("Minuto ou página")).toHaveTextContent("aos 12:40");
    expect(campo("Quem disse")).toHaveTextContent("—");
    fireEvent.click(cartao(/coisas/));
    expect(campo("De onde veio")).toHaveTextContent("Sem origem");
    expect(campo("Página")).toHaveTextContent("—");
    expect(campo("Quem disse")).toHaveTextContent("Epicteto");
    expect(campo("Assunto")).toHaveTextContent("—");
    expect(within(lateral()).getByRole("region", { name: "Citada em · 0" })).toHaveTextContent("Ainda não citada em nenhuma página.");
  });

  it("enquanto lê quem cita, mostra o número do cartão, e sem os trechos não diz que ninguém cita", () => {
    const links = [{ from_note_id: "n1", to_title: TEMPO.title.toLowerCase() }];
    mockPaginas(TUDO, links);
    mockCitacoes({}, { loading: true });
    const { unmount } = renderizar();
    fireEvent.click(cartao(/pouco tempo/));
    expect(within(lateral()).getByRole("region", { name: "Citada em · 1" })).toHaveTextContent("Carregando…");
    unmount();
    // A leitura falhou (o aviso já saiu pelo hook).
    mockCitacoes({}, { erro: true });
    renderizar();
    fireEvent.click(cartao(/pouco tempo/));
    const citada = within(lateral()).getByRole("region", { name: "Citada em · 1" });
    expect(citada).not.toHaveTextContent("Ainda não citada");
    expect(citada).toHaveTextContent("Não deu para carregar quem cita.");
  });

  it("a leitura que deu certo e veio vazia não diz que falhou, mesmo com o cartão ainda contando uma", () => {
    // A nota que a citava mudou depois que a lista foi lida.
    mockPaginas(TUDO, [{ from_note_id: "n1", to_title: TEMPO.title.toLowerCase() }]);
    renderizar();
    fireEvent.click(cartao(/pouco tempo/));
    expect(within(lateral()).getByRole("region", { name: "Citada em · 0" })).toHaveTextContent("Ainda não citada em nenhuma página.");
  });

  it("as menções sem link falharem não esconde quem cita", async () => {
    const real = await vi.importActual<typeof import("@/modules/conhecimento/hooks/useCitacoes")>("@/modules/conhecimento/hooks/useCitacoes");
    vi.mocked(useCitacoes).mockImplementation(real.useCitacoes);
    banco.linhas = {
      note_links: [{ from_note_id: "n1" }],
      notes: [{ id: "n1", title: "Produtividade", kind: "nota", content: `A agenda cheia. ![[${TEMPO.title}]]` }],
    };
    banco.rpc.mockResolvedValue({ data: null, error: { code: "500" } });
    renderizar();
    fireEvent.click(cartao(/pouco tempo/));
    expect(await within(lateral()).findByText("A agenda cheia.")).toBeInTheDocument();
    expect(within(lateral()).getByRole("region", { name: "Citada em · 1" })).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("trocar de frase não deixa na tela quem cita a anterior", () => {
    vi.mocked(useCitacoes).mockImplementation((p) => {
      // Como no hook de verdade: ao mudar a página, a lista antiga fica até a nova chegar.
      const [citadoEm] = useState(p?.id === "f1" ? CITA : []);
      return { citadoEm, mencoes: [], loading: false } as unknown as ReturnType<typeof useCitacoes>;
    });
    renderizar();
    fireEvent.click(cartao(/pouco tempo/));
    expect(lateral()).toHaveTextContent("Produtividade");
    fireEvent.click(cartao(/coisas/));
    expect(lateral()).not.toHaveTextContent("Produtividade");
  });

  it("a escolhida continua ao sair do filtro; se ela some da lista, volta o convite", () => {
    const { mudarLista } = mockPaginas();
    renderizar();
    fireEvent.click(cartao(/pouco tempo/));
    buscar("epicteto");
    expect(lateral()).toHaveTextContent("desperdiçamos muito");
    buscar("");
    expect(cartao(/pouco tempo/)).toHaveAttribute("aria-pressed", "true");
    mudarLista(TUDO.filter((p) => p.id !== "f1"));
    expect(lateral()).toHaveTextContent("Escolha uma frase");
  });
});

describe("Nova frase", () => {
  const abrir = async () => {
    const tela = renderizar();
    const botao = screen.getByRole("button", { name: "Nova frase" });
    act(() => botao.focus());
    await clicar(botao);
    return { ...tela, botao };
  };
  const texto = () => within(janela()).getByLabelText("A frase");
  const guardar = () => within(janela()).getByRole("button", { name: "Guardar frase" });
  const fecharCom = (el: HTMLElement) => act(async () => void fireEvent.keyDown(el, { key: "Escape" }));

  it("abre com o foco na frase, sem origem, sem painel dentro de painel nem nome repetido", async () => {
    await abrir();
    expect(texto()).toHaveFocus();
    expect(within(janela()).getByRole("button", { name: "De onde veio" })).toHaveTextContent("Vazio");
    expect(janela().querySelector(".glass-inner")).toBeNull();
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
    expect(within(janela()).getAllByText("Nova frase")).toHaveLength(1);
    expect(within(janela()).getAllByText(/Dá para citar em qualquer/)).toHaveLength(1);
  });

  it("só com quem disse já vale; guardar avisa, limpa a frase e mantém a janela aberta", async () => {
    const { criar } = mockPaginas();
    await abrir();
    fireEvent.change(texto(), { target: { value: "“O obstáculo é o caminho.”" } });
    fireEvent.change(within(janela()).getByLabelText("Quem disse (opcional)"), { target: { value: "Marco Aurélio" } });
    await clicar(guardar());
    expect(criar.mock.calls[0][0]).toMatchObject({ kind: "frase", quote: "O obstáculo é o caminho.", source_note_id: null, place: null, author: "Marco Aurélio", subject_id: null });
    expect(toast.success).toHaveBeenCalledWith("Frase guardada.");
    expect(texto()).toHaveValue("");
    expect(texto()).toHaveFocus();
    expect(within(janela()).getByLabelText("Quem disse (opcional)")).toHaveValue("Marco Aurélio");
    await clicar(within(janela()).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(cartoes()[0]).toHaveTextContent("“O obstáculo é o caminho.”Marco Aurélio");
  });

  it("com origem, a frase nasce com o assunto dela", async () => {
    const { criar } = mockPaginas();
    await abrir();
    await clicar(within(janela()).getByRole("button", { name: "De onde veio" }));
    await clicar(await screen.findByRole("button", { name: /mandamentos/ }));
    fireEvent.change(within(janela()).getByLabelText("Minuto ou página (opcional)"), { target: { value: "3:10" } });
    fireEvent.change(texto(), { target: { value: "Gaste menos do que ganha." } });
    await clicar(guardar());
    expect(criar.mock.calls[0][0]).toMatchObject({ source_note_id: "c1", place: "3:10", subject_id: "a2" });
  });

  it("falhou: a janela fica, com o que foi digitado e sem avisar que guardou", async () => {
    const { criar } = mockPaginas();
    criar.mockResolvedValue(null);
    await abrir();
    fireEvent.change(texto(), { target: { value: "Uma frase" } });
    await clicar(guardar());
    expect(texto()).toHaveValue("Uma frase");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("não fecha no meio da gravação, para uma falha não levar o texto; depois fecha e devolve o foco", async () => {
    const { criar } = mockPaginas();
    const { promessa, resolver } = adiado<Pagina | null>();
    criar.mockReturnValue(promessa);
    const { botao } = await abrir();
    fireEvent.change(texto(), { target: { value: "Uma frase" } });
    await clicar(guardar());
    await fecharCom(texto());
    await clicar(within(janela()).getByRole("button", { name: "Cancelar" }));
    expect(texto()).toHaveValue("Uma frase");
    await act(async () => {
      resolver(null);
      await promessa;
    });
    await fecharCom(texto());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(botao).toHaveFocus());
  });

  it("clicar fora não fecha, para um toque sem querer não levar o texto; o X fecha", async () => {
    await abrir();
    fireEvent.change(texto(), { target: { value: "Uma frase" } });
    // A janela só passa a ouvir o clique fora na volta seguinte.
    await act(async () => void (await new Promise((ok) => setTimeout(ok, 0))));
    const fundo = janela().previousElementSibling as HTMLElement;
    expect(fundo).toHaveClass("fixed", "inset-0");
    await act(async () => {
      fireEvent.pointerDown(fundo, { button: 0, pointerType: "mouse" });
      fireEvent.click(fundo);
    });
    expect(texto()).toHaveValue("Uma frase");
    await clicar(within(janela()).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  describe("a lista de origens dentro da janela", () => {
    const abrirLista = async () => {
      const botao = within(janela()).getByRole("button", { name: "De onde veio" });
      await clicar(botao);
      return { botao, busca: await screen.findByRole("textbox", { name: "Buscar livro ou conteúdo" }) };
    };

    it("rola com a roda do mouse: a janela não prende a rolagem dela", async () => {
      await abrir();
      await abrirLista();
      const item = screen.getByRole("button", { name: /brevidade/ });
      const rolavel = item.parentElement!;
      expect(rolavel).toHaveClass("overflow-y-auto");
      // O jsdom não tem layout nem o CSS do Tailwind: a lista é mais alta do que a caixa dela.
      rolavel.style.overflowY = "auto";
      Object.defineProperty(rolavel, "scrollHeight", { value: 600 });
      Object.defineProperty(rolavel, "clientHeight", { value: 240 });
      const roda = new WheelEvent("wheel", { deltaY: 40, bubbles: true, cancelable: true });
      act(() => void item.dispatchEvent(roda));
      expect(roda.defaultPrevented).toBe(false);
    });

    it("Esc fecha só a lista, e escolher um item não fecha a janela", async () => {
      await abrir();
      const { busca } = await abrirLista();
      await fecharCom(busca);
      expect(screen.queryByRole("textbox", { name: "Buscar livro ou conteúdo" })).not.toBeInTheDocument();
      expect(janela()).toBeInTheDocument();
      const { botao } = await abrirLista();
      await clicar(screen.getByRole("button", { name: /brevidade/ }));
      expect(janela()).toBeInTheDocument();
      expect(botao).toHaveTextContent("Sobre a brevidade da vida");
      expect(within(janela()).getByLabelText("Quem disse (opcional)")).toHaveAttribute("placeholder", "Sêneca");
    });
  });

  it("sem frases, o vazio oferece Nova frase, e guardar a primeira não fecha a janela", async () => {
    mockPaginas([LIVRO, NOTA]);
    await abrir();
    expect(screen.getByText("Nenhuma frase ainda")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: /^Frase do dia/, hidden: true })).not.toBeInTheDocument();
    fireEvent.change(texto(), { target: { value: "A primeira." } });
    await clicar(guardar());
    expect(janela()).toBeInTheDocument();
    expect(texto()).toHaveValue("");
    expect(screen.queryByText("Nenhuma frase ainda")).not.toBeInTheDocument();
  });

  it("perto do limite mostra a conta, e no limite avisa que o resto não entra", async () => {
    await abrir();
    fireEvent.change(texto(), { target: { value: "a".repeat(1799) } });
    expect(janela()).not.toHaveTextContent("2.000");
    fireEvent.change(texto(), { target: { value: "a".repeat(1850) } });
    expect(janela()).toHaveTextContent("1.850 de 2.000 caracteres");
    expect(within(janela()).getByRole("status")).toBeEmptyDOMElement();
    fireEvent.change(texto(), { target: { value: "a".repeat(2000) } });
    expect(within(janela()).getByRole("status")).toHaveTextContent("Limite de 2.000 caracteres: o que passar disso não entra.");
  });
});

describe("A página da frase", () => {
  const abrir = (f: Pagina = TEMPO, over: Record<string, unknown> = {}) => {
    const api = mockPagina(f, over);
    return { api, ...renderizar(`/conhecimento/frases/${f.id}`) };
  };
  const campos = () => screen.getByRole("group", { name: "Campos da página" });
  const campo = (nome: string) => within(campos()).getByLabelText<HTMLInputElement>(nome);
  const caixa = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Frase" });
  const abrirExcluir = async () => {
    fireEvent.keyDown(screen.getByRole("button", { name: "Mais opções" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Excluir" }));
    return screen.findByRole("alertdialog");
  };

  it("mostra a frase em destaque e, embaixo, os campos na ordem do desenho", () => {
    abrir();
    expect(caixa()).toHaveValue("Não é que tenhamos pouco tempo, mas desperdiçamos muito.");
    expect(Array.from(campos().children, (linha) => linha.firstElementChild!.textContent)).toEqual([
      "Nome", "De onde veio", "Página", "Quem disse", "Assunto", "Tags", "Criado em",
    ]);
    expect(campo("Nome")).toHaveValue("Não é que tenhamos pouco tempo");
    expect(screen.queryByLabelText("Título da página")).not.toBeInTheDocument();
    expect(campo("De onde veio")).toHaveTextContent("Sobre a brevidade da vida");
    expect(campo("Página")).toHaveValue("14");
    expect(campo("Página")).toHaveAttribute("maxlength", "40");
    // Sem quem disse, o autor da origem aparece apagado.
    expect(campo("Quem disse")).toHaveValue("");
    expect(campo("Quem disse")).toHaveAttribute("placeholder", "Sêneca");
    expect(campo("Quem disse")).toHaveAttribute("maxlength", "200");
    expect(campo("Assunto")).toHaveTextContent("Filosofia");
    expect(within(campos()).getByText("tempo")).toBeInTheDocument();
    expect(within(campos()).getByText("10/12/2026")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Suas anotações" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Texto da página" })).toBeInTheDocument();
  });

  it("sem a lista de páginas, De onde veio não diz Vazio: a origem existe, só não foi lida", async () => {
    mockPaginas([], [], { erro: true });
    const { unmount } = abrir();
    expect(campo("De onde veio")).toHaveTextContent("…");
    expect(campo("De onde veio")).not.toHaveTextContent("Vazio");
    unmount();
    abrir(SOLTA);
    expect(campo("De onde veio")).toHaveTextContent("Vazio");
  });

  it("o caminho mostra Frases › nome", () => {
    abrir();
    const caminho = screen.getByRole("navigation", { name: "Caminho" });
    expect(caminho).toHaveTextContent("Frases›Não é que tenhamos pouco tempo");
    fireEvent.click(within(caminho).getByRole("link", { name: "Frases" }));
    expect(endereco()).toHaveTextContent(/^\/conhecimento\/frases$/);
  });

  it("escrever muda a frase, e sair do campo avisa o hook", async () => {
    const { api } = abrir();
    act(() => caixa().focus());
    fireEvent.change(caixa(), { target: { value: "Corrigida.\nCom outra linha." } });
    expect(api.mudarFrase.mock.calls).toEqual([["Corrigida.\nCom outra linha."]]);
    expect(caixa()).toHaveValue("Corrigida.\nCom outra linha.");
    // O nome não muda sozinho.
    expect(campo("Nome")).toHaveValue("Não é que tenhamos pouco tempo");
    expect(api.sairDaFrase).not.toHaveBeenCalled();
    act(() => caixa().blur());
    expect(api.sairDaFrase).toHaveBeenCalledTimes(1);
  });

  it("a frase vai até 2.000, com o aviso, e nada maior chega ao hook", () => {
    const { api } = abrir();
    expect(caixa()).toHaveAttribute("maxlength", "2000");
    expect(screen.queryByText(/2\.000/)).not.toBeInTheDocument();
    fireEvent.change(caixa(), { target: { value: "a".repeat(1900) } });
    expect(screen.getByText("1.900 de 2.000 caracteres")).toBeInTheDocument();
    // O teclado do celular pode passar do maxLength no meio de uma palavra.
    fireEvent.change(caixa(), { target: { value: "b".repeat(2001) } });
    expect(api.mudarFrase).toHaveBeenLastCalledWith("b".repeat(2000));
    expect(screen.getByRole("status")).toHaveTextContent("Limite de 2.000 caracteres");
    // O banco conta um emoji como um caractere; o campo, como dois.
    fireEvent.change(caixa(), { target: { value: "🙂".repeat(1500) } });
    expect(api.mudarFrase).toHaveBeenLastCalledWith("🙂".repeat(1500));
  });

  describe("a altura do campo", () => {
    // O jsdom não calcula tamanho: a largura e a altura do texto vêm daqui.
    const medidas = { largura: 600, altura: 34 };
    let mudouDeTamanho: () => void;
    let fontes: EventTarget;
    let fontesProntas: () => void;
    beforeEach(() => {
      Object.assign(medidas, { largura: 600, altura: 34 });
      vi.spyOn(HTMLTextAreaElement.prototype, "scrollHeight", "get").mockImplementation(() => medidas.altura);
      vi.spyOn(HTMLTextAreaElement.prototype, "clientWidth", "get").mockImplementation(() => medidas.largura);
      const avisos: (() => void)[] = [];
      mudouDeTamanho = () => avisos.forEach((avisar) => avisar());
      vi.stubGlobal("ResizeObserver", class {
        constructor(avisar: () => void) { avisos.push(avisar); }
        observe() {}
        unobserve() {}
        disconnect() {}
      });
      fontes = Object.assign(new EventTarget(), { ready: new Promise<void>((ok) => (fontesProntas = ok)) });
      Object.defineProperty(document, "fonts", { value: fontes, configurable: true });
    });
    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
      Reflect.deleteProperty(document, "fonts");
    });

    it("acompanha a largura quando ela muda sem a janela mudar, como ao recolher o menu", async () => {
      abrir();
      expect(caixa().style.height).toBe("34px");
      Object.assign(medidas, { largura: 300, altura: 68 });
      mudouDeTamanho();
      await waitFor(() => expect(caixa().style.height).toBe("68px"));
    });

    it("medir não rola a tela: quem estava rolado volta para onde estava", async () => {
      const { container } = abrir();
      container.style.overflowY = "auto";
      container.scrollTop = 500;
      document.documentElement.scrollTop = 40;
      // Com a altura solta o campo encolhe, a tela fica curta e o navegador corta a rolagem.
      const encolher = () => {
        if (caixa().style.height !== "auto") return medidas.altura;
        container.scrollTop = 120;
        document.documentElement.scrollTop = 0;
        return medidas.altura;
      };
      vi.spyOn(HTMLTextAreaElement.prototype, "scrollHeight", "get").mockImplementation(encolher);
      medidas.altura = 68;
      fireEvent.change(caixa(), { target: { value: "Uma frase bem mais comprida." } });
      expect(caixa().style.height).toBe("68px");
      expect(container.scrollTop).toBe(500);
      expect(document.documentElement.scrollTop).toBe(40);
      document.documentElement.scrollTop = 0;
    });

    it.each(["o evento", "a promessa (Safari)"])("mede de novo quando a fonte chega depois do texto, por %s", async (caminho) => {
      abrir();
      medidas.altura = 68;
      if (caminho === "o evento") fontes.dispatchEvent(new Event("loadingdone"));
      else fontesProntas();
      await waitFor(() => expect(caixa().style.height).toBe("68px"));
    });
  });

  it("o Nome renomeia, com o erro embaixo dele", async () => {
    const { api } = abrir();
    await preencher(campo("Nome"), "Pouco [tempo]");
    expect(within(campos()).getByRole("alert")).toHaveTextContent("O título não pode ter [ ] | # ^.");
    expect(campo("Nome")).toBeInvalid();
    expect(api.renomear).not.toHaveBeenCalled();
    api.renomear.mockResolvedValue("Já existe uma página com esse nome.");
    await preencher(campo("Nome"), "Produtividade");
    expect(api.renomear).toHaveBeenCalledWith("Produtividade");
    expect(within(campos()).getByRole("alert")).toHaveTextContent("Já existe uma página com esse nome.");
  });

  it("De onde veio, Página e Quem disse gravam no lugar", async () => {
    const { api } = abrir();
    await clicar(campo("De onde veio"));
    await clicar(await screen.findByRole("button", { name: /mandamentos/ }));
    expect(api.atualizar).toHaveBeenLastCalledWith({ source_note_id: "c1" });
    expect(campo("De onde veio")).toHaveTextContent("25 mandamentos do dinheiro");
    // Veio de um conteúdo: pode ser um minuto, e não há autor para emprestar.
    expect(screen.queryByLabelText("Página")).not.toBeInTheDocument();
    expect(campo("Quem disse")).toHaveAttribute("placeholder", "Vazio");
    await preencher(campo("Minuto ou página"), " 12:40 ");
    expect(api.atualizar).toHaveBeenLastCalledWith({ place: "12:40" });
    await preencher(campo("Quem disse"), "Fulano");
    expect(api.atualizar).toHaveBeenLastCalledWith({ author: "Fulano" });
    await preencher(campo("Quem disse"), "");
    expect(api.atualizar).toHaveBeenLastCalledWith({ author: null });
  });

  it("não tem capa, nem por colar, nem Mudar para", async () => {
    const { container } = abrir();
    expect(screen.queryByRole("button", { name: /capa/i })).not.toBeInTheDocument();
    expect(container.querySelector('input[type="file"]')).toBeNull();
    fireEvent.keyDown(screen.getByRole("button", { name: "Mais opções" }), { key: "Enter" });
    expect(await screen.findByRole("menuitem", { name: "Excluir" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Mudar para/ })).not.toBeInTheDocument();
  });

  it("a nota e o conteúdo continuam com a capa", () => {
    mockPagina(NOTA);
    const { container } = renderizar("/conhecimento/notas/n1");
    expect(screen.getByRole("button", { name: "Adicionar capa" })).toBeInTheDocument();
    expect(container.querySelector('input[type="file"]')).not.toBeNull();
  });

  it("excluir diz quantas páginas ficam só com o nome", async () => {
    const cita = (id: string): Citacao => ({ id, title: id, kind: "nota", trecho: "" });
    mockCitacoes({ f1: [cita("n1"), cita("n2")] });
    const duas = abrir();
    expect(await abrirExcluir()).toHaveTextContent("2 páginas citam esta frase. Nelas fica só o nome, sem o texto.");
    duas.unmount();
    mockCitacoes({ f1: [cita("n1")] });
    const uma = abrir();
    expect(await abrirExcluir()).toHaveTextContent("1 página cita esta frase. Nela fica só o nome, sem o texto.");
    uma.unmount();
    // A origem não cita.
    mockCitacoes();
    const { api } = abrir();
    const aviso = await abrirExcluir();
    expect(aviso).toHaveTextContent("Nenhuma página cita esta.");
    await clicar(within(aviso).getByRole("button", { name: "Excluir" }));
    expect(api.excluir).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(endereco()).toHaveTextContent(/^\/conhecimento\/frases$/));
  });

  it("excluir sem ter lido quem cita diz que não deu para conferir", async () => {
    for (const falta of [{ erro: true }, { loading: true }]) {
      mockCitacoes({}, falta);
      const { unmount } = abrir();
      const aviso = await abrirExcluir();
      expect(aviso).toHaveTextContent("Não deu para conferir quem cita esta frase.");
      expect(aviso).not.toHaveTextContent("Nenhuma página");
      unmount();
    }
  });
});
