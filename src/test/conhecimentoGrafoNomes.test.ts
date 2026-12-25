import { caixaDoNome, escolherNomes, type Nome, type PontoComNome } from "@/modules/conhecimento/components/grafo/nomes";
import { criarSimulacao, raioDoPonto } from "@/modules/conhecimento/components/grafo/simulacao";
import type { No, Rede } from "@/modules/conhecimento/lib/rede";

// 6 px por letra: perto da Inter 11 px, e fácil de conferir na cabeça.
const largura = (texto: string) => texto.length * 6;
const NENHUM: ReadonlyMap<string, Nome> = new Map();
const TELA = { x0: -5000, x1: 5000, y0: -5000, y1: 5000 };
const ponto = (id: string, x: number, y: number, mais: Partial<PontoComNome> = {}): PontoComNome => ({
  id,
  x,
  y,
  raio: 4,
  textos: [`Página ${id}`], // 8 letras: 48 px
  ...mais,
});
const lugares = (pontos: PontoComNome[], antes = NENHUM, area = TELA) =>
  Object.fromEntries([...escolherNomes(pontos, largura, antes, area)].map(([id, nome]) => [id, nome.lugar]));
/** Pontos sem nome que fecham os quatro lados de quem está em x, y. */
const cerco = (x: number, y: number) =>
  [[0, 14], [0, -14], [16, 0], [-16, 0]].map(([dx, dy], i) => ponto(`cerco${i}`, x + dx, y + dy, { textos: [] }));

describe("escolherNomes", () => {
  it("longe um do outro, todos aparecem embaixo do ponto", () => {
    expect(lugares([ponto("a", 0, 0), ponto("b", 100, 0), ponto("c", 0, 60)])).toEqual({ a: "abaixo", b: "abaixo", c: "abaixo" });
  });

  it("sem espaço embaixo, procura em cima e depois dos lados", () => {
    expect(lugares([ponto("a", 0, 0), ponto("x", 0, 14, { textos: [] })])).toEqual({ a: "acima" });
    const [baixo, cima, direita] = cerco(0, 0);
    expect(lugares([ponto("a", 0, 0), baixo, cima])).toEqual({ a: "direita" });
    expect(lugares([ponto("a", 0, 0), baixo, cima, direita])).toEqual({ a: "esquerda" });
  });

  it("sem espaço para os dois, fica o que vem primeiro", () => {
    // Um embaixo do outro, com os lados e as pontas fechados: só o nome entre eles cabe.
    const a = ponto("a", 0, 0);
    const b = ponto("b", 0, 25);
    const fechados = [ponto("t", 0, -14), ponto("e", 0, 39), ...[-16, 16].flatMap((x) => [ponto(`p${x}`, x, 0), ponto(`q${x}`, x, 25)])].map(
      (p) => ({ ...p, textos: [] }),
    );
    expect(lugares([a, b, ...fechados])).toEqual({ a: "abaixo" });
    expect(lugares([b, a, ...fechados])).toEqual({ b: "acima" });
  });

  it("cercado de pontos, o nome não aparece; sob o mouse, aparece mesmo assim", () => {
    expect(lugares([ponto("a", 0, 0), ...cerco(0, 0)])).toEqual({});
    expect(lugares([ponto("a", 0, 0, { sempre: true }), ...cerco(0, 0)])).toEqual({ a: "abaixo" });
  });

  it("sem espaço, o nome que sempre aparece ainda procura não sair da tela", () => {
    const area = { x0: 0, x1: 200, y0: 0, y1: 200 };
    const textos = ["Um título que é bem mais largo do que a tela", "Um título"]; // 264 e 54 px
    const naBeirada = ponto("a", 10, 100, { sempre: true, textos });
    expect(escolherNomes([naBeirada, ...cerco(10, 100)], largura, NENHUM, area).get("a")).toEqual({ texto: textos[1], lugar: "direita" });
    // Nem o menor cabe: fica o menor, e não o mais comprido.
    const apertada = { x0: 0, x1: 40, y0: 0, y1: 200 };
    expect(escolherNomes([naBeirada], largura, NENHUM, apertada).get("a")?.texto).toBe(textos[1]);
  });

  it("os pontos apagados não tiram o nome de quem está aceso, só o dos outros apagados", () => {
    const apagados = cerco(0, 0).map((p) => ({ ...p, apagado: true }));
    expect(lugares([ponto("a", 0, 0), ...apagados])).toEqual({ a: "abaixo" });
    expect(lugares([ponto("a", 0, 0, { apagado: true }), ...apagados])).toEqual({});
  });

  it("o título inteiro que não cabe dá lugar ao encurtado", () => {
    const textos = ["Um título bem comprido mesmo", "Um título"];
    const comprido = ponto("a", 0, 0, { textos });
    expect(escolherNomes([comprido], largura, NENHUM, TELA).get("a")?.texto).toBe(textos[0]);
    // Duas colunas de pontos deixam 80 px no meio: o inteiro tem 168, o encurtado 54.
    const colunas = [-40, 40].flatMap((x) => [-10, 0, 10, 20].map((y) => ponto(`${x}/${y}`, x, y, { textos: [] })));
    expect(escolherNomes([comprido, ...colunas], largura, NENHUM, TELA).get("a")).toEqual({ texto: textos[1], lugar: "abaixo" });
  });

  it("quem já aparece só sai quando encosta: a rede se mexendo não faz o nome piscar", () => {
    const [, cima, direita, esquerda] = cerco(0, 0);
    // Só embaixo há lugar, e com 2 px de sobra do lado: é pouco para entrar, mas basta para ficar.
    const quase = [ponto("a", 0, 0), cima, direita, esquerda, ponto("x", 30, 14, { textos: [] })];
    const antes = new Map<string, Nome>([["a", { texto: "Página a", lugar: "abaixo" }]]);
    expect(lugares(quase)).toEqual({});
    expect(lugares(quase, antes)).toEqual({ a: "abaixo" });
    // E não troca de lado porque o de sempre ficou livre.
    expect(lugares([ponto("a", 0, 0)], new Map([["a", { texto: "Página a", lugar: "direita" }]]))).toEqual({ a: "direita" });
  });

  it("na beirada o nome vai para o lado de dentro, e fora da tela ele não aparece", () => {
    const area = { x0: 0, x1: 300, y0: 0, y1: 200 };
    const pontos = [ponto("esq", 6, 100), ponto("dir", 294, 100), ponto("pe", 150, 194), ponto("fora", 400, 100)];
    expect(lugares(pontos, NENHUM, area)).toEqual({ esq: "direita", dir: "esquerda", pe: "acima" });
  });

  it("numa rede cheia nenhum nome encosta em outro, e aproximar mostra mais", () => {
    let semente = 7;
    const sorte = () => (semente = (semente * 48271) % 2147483647) / 2147483647;
    const nos: No[] = Array.from({ length: 150 }, (_, i) => ({
      id: `p${i}`,
      title: "x".repeat(4 + Math.floor(sorte() * 21)),
      kind: sorte() < 0.4 ? "conteudo" : "nota",
      ligacoes: 1 + Math.floor(sorte() * 8),
    }));
    const arestas = nos.slice(1).map((n, i) => ({ de: n.id, para: `p${Math.floor(sorte() * sorte() * (i + 1))}` }));
    const rede: Rede = { nos, arestas };
    const sim = criarSimulacao(rede);
    sim.passo(300);
    const porLigacoes = [...nos].sort((a, b) => b.ligacoes - a.ligacoes);

    const quantos = [1, 2, 3].map((k) => {
      const pontos = porLigacoes.map((n): PontoComNome => {
        const p = sim.posicoes.get(n.id)!;
        return { id: n.id, x: p.x * k, y: p.y * k, raio: raioDoPonto(n) * k, textos: [n.title] };
      });
      const nomes = escolherNomes(pontos, largura, NENHUM, TELA);
      const caixas = pontos.flatMap((p) => {
        const nome = nomes.get(p.id);
        return nome ? [caixaDoNome(p, nome.lugar, largura(nome.texto))] : [];
      });
      const encostam = caixas.filter((a, i) =>
        caixas.some((b, j) => i !== j && a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1),
      );
      expect(encostam).toEqual([]);
      return nomes.size;
    });
    expect(quantos[0]).toBeGreaterThan(40);
    expect(quantos[1]).toBeGreaterThan(quantos[0]);
    expect(quantos[2]).toBeGreaterThan(quantos[1]);
  });
});
