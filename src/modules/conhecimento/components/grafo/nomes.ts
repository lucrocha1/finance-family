// Que nomes aparecem no Second Brain, e de que lado do ponto. O nome tem sempre o mesmo tamanho na tela e só
// entra se couber: nunca em cima de outro nome nem de um ponto. Aproximar afasta os pontos, e aí cabem mais.
// Tudo aqui é em pixels da tela.

export type Lugar = "abaixo" | "acima" | "direita" | "esquerda";
export type Nome = { texto: string; lugar: Lugar };

export type PontoComNome = {
  id: string;
  x: number;
  y: number;
  raio: number;
  /** O que pode ser escrito, do mais comprido ao mais curto. Vazio: o ponto só ocupa o lugar dele. */
  textos: string[];
  /** Aparece mesmo sem espaço (o ponto sob o mouse, a página selecionada), de preferência sem sair da área. */
  sempre?: boolean;
  /** Fora do que está aceso: o ponto só tira o lugar de outros nomes apagados. Vem depois dos acesos. */
  apagado?: boolean;
};

export type Caixa = { x0: number; y0: number; x1: number; y1: number };

/** Onde o texto começa, a partir da borda do ponto: `x` para o lado e `y` até a linha de base. */
export const LUGARES: Record<Lugar, { dx: -1 | 0 | 1; dy: -1 | 0 | 1; x: number; y: number }> = {
  abaixo: { dx: 0, dy: 1, x: 0, y: 12 },
  acima: { dx: 0, dy: -1, x: 0, y: -6 },
  direita: { dx: 1, dy: 0, x: 5, y: 4 },
  esquerda: { dx: -1, dy: 0, x: -5, y: 4 },
};
const EM_ORDEM = Object.keys(LUGARES) as Lugar[];
/** O que a letra de 11 px ocupa em cima e embaixo da linha de base. */
const SOBE = 10;
const DESCE = 3;
/** O espaço livre dos lados que um nome precisa para entrar. Quem já aparece só sai quando encosta. */
const FOLGA = 4;

export function caixaDoNome(
  { x, y, raio }: Pick<PontoComNome, "x" | "y" | "raio">,
  lugar: Lugar,
  largura: number,
  folga = 0,
): Caixa {
  const l = LUGARES[lugar];
  const base = y + l.dy * raio + l.y;
  const comeco = x + l.dx * raio + l.x - (l.dx === 0 ? largura / 2 : l.dx === -1 ? largura : 0);
  return { x0: comeco - folga, x1: comeco + largura + folga, y0: base - SOBE, y1: base + DESCE };
}

/** As caixas já postas, por pedaço da tela: cada nome só se compara com o que está perto dele. */
class Ocupado {
  private static readonly LADO = 64;
  private readonly pedacos = new Map<number, { caixa: Caixa; dono: string }[]>();

  private *chaves({ x0, y0, x1, y1 }: Caixa) {
    const L = Ocupado.LADO;
    for (let i = Math.floor(x0 / L); i <= Math.floor(x1 / L); i++)
      for (let j = Math.floor(y0 / L); j <= Math.floor(y1 / L); j++) yield i * 1e6 + j;
  }

  por(caixa: Caixa, dono: string) {
    for (const chave of this.chaves(caixa)) {
      const pedaco = this.pedacos.get(chave);
      if (pedaco) pedaco.push({ caixa, dono });
      else this.pedacos.set(chave, [{ caixa, dono }]);
    }
  }

  /** Alguma caixa de outro ponto encosta nesta? */
  encosta(a: Caixa, dono: string): boolean {
    for (const chave of this.chaves(a)) {
      const bate = this.pedacos
        .get(chave)
        ?.some(({ caixa: b, dono: outro }) => outro !== dono && a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1);
      if (bate) return true;
    }
    return false;
  }
}

/**
 * O nome de cada página que aparece. `pontos` vem do mais ao menos importante: sem espaço para dois, fica o
 * primeiro. `antes` são os nomes na tela, que têm preferência para ficar onde estão (a rede se mexe, e eles
 * não piscam nem trocam de lado à toa). Um nome que sairia da `area` visível procura outro lado, ou não entra.
 */
export function escolherNomes(
  pontos: PontoComNome[],
  largura: (texto: string) => number,
  antes: ReadonlyMap<string, Nome>,
  area: Caixa,
): Map<string, Nome> {
  const nomes = new Map<string, Nome>();
  const ocupado = new Ocupado();
  const porPontos = (apagados: boolean) => {
    for (const { id, x, y, raio, apagado = false } of pontos)
      if (apagado === apagados) ocupado.por({ x0: x - raio, x1: x + raio, y0: y - raio, y1: y + raio }, id);
  };
  porPontos(false);

  const visivel = (c: Caixa) => c.x0 >= area.x0 && c.x1 <= area.x1 && c.y0 >= area.y0 && c.y1 <= area.y1;
  const achar = (ponto: PontoComNome, porCima = false): Nome | null => {
    const atual = antes.get(ponto.id);
    const lugares = atual ? [atual.lugar, ...EM_ORDEM.filter((l) => l !== atual.lugar)] : EM_ORDEM;
    for (const texto of ponto.textos) {
      for (const lugar of lugares) {
        const fica = atual?.texto === texto && atual.lugar === lugar;
        const caixa = caixaDoNome(ponto, lugar, largura(texto), fica ? 0 : FOLGA);
        if (visivel(caixa) && (porCima || !ocupado.encosta(caixa, ponto.id))) return { texto, lugar };
      }
    }
    const menor = ponto.textos.at(-1);
    return porCima && menor ? { texto: menor, lugar: lugares[0] } : null;
  };

  let faltamOsApagados = true;
  for (const ponto of pontos) {
    if (ponto.apagado && faltamOsApagados) {
      porPontos(true);
      faltamOsApagados = false;
    }
    const nome = achar(ponto) ?? (ponto.sempre ? achar(ponto, true) : null);
    if (!nome) continue;
    nomes.set(ponto.id, nome);
    ocupado.por(caixaDoNome(ponto, nome.lugar, largura(nome.texto)), ponto.id);
  }
  return nomes;
}
