import { normalizarTitulo, titulosEscritos } from "./links";
import type { Link, PaginaResumo, TipoDePagina } from "./tipos";

export type No = PaginaResumo & { ligacoes: number };
export type Aresta = { de: string; para: string };
export type Rede = { nos: No[]; arestas: Aresta[] };

function comLigacoes(paginas: PaginaResumo[], arestas: Aresta[]): Rede {
  const vizinhos = new Map<string, Set<string>>();
  for (const p of paginas) vizinhos.set(p.id, new Set());
  for (const a of arestas) {
    vizinhos.get(a.de)?.add(a.para);
    vizinhos.get(a.para)?.add(a.de);
  }
  return {
    nos: paginas.map((p) => ({ id: p.id, title: p.title, kind: p.kind, ligacoes: vizinhos.get(p.id)?.size ?? 0 })),
    arestas,
  };
}

export function montarRede(paginas: PaginaResumo[], links: Link[]): Rede {
  const porTitulo = new Map<string, string>();
  for (const p of paginas) {
    const t = normalizarTitulo(p.title);
    if (!porTitulo.has(t)) porTitulo.set(t, p.id);
  }
  const ids = new Set(paginas.map((p) => p.id));
  const vistas = new Set<string>();
  const arestas: Aresta[] = [];
  for (const l of links) {
    const para = porTitulo.get(normalizarTitulo(l.to_title));
    if (!para || !ids.has(l.from_note_id) || para === l.from_note_id) continue;
    const chave = `${l.from_note_id}>${para}`;
    if (vistas.has(chave)) continue;
    vistas.add(chave);
    arestas.push({ de: l.from_note_id, para });
  }
  return comLigacoes(paginas, arestas);
}

function recorte(rede: Rede, ids: Set<string>): Rede {
  return comLigacoes(
    rede.nos.filter((n) => ids.has(n.id)),
    rede.arestas.filter((a) => ids.has(a.de) && ids.has(a.para)),
  );
}

export function filtrarRede(rede: Rede, tipos: ReadonlySet<TipoDePagina>): Rede {
  return recorte(rede, new Set(rede.nos.filter((n) => tipos.has(n.kind)).map((n) => n.id)));
}

export function vizinhanca(rede: Rede, centro: string, niveis: 1 | 2): Rede {
  const dentro = new Set<string>();
  if (rede.nos.some((n) => n.id === centro)) dentro.add(centro);
  let fronteira = [...dentro];
  for (let i = 0; i < niveis; i++) {
    const proximos: string[] = [];
    for (const a of rede.arestas) {
      for (const [x, y] of [[a.de, a.para], [a.para, a.de]]) {
        if (fronteira.includes(x) && !dentro.has(y)) {
          dentro.add(y);
          proximos.push(y);
        }
      }
    }
    fronteira = proximos;
  }
  return recorte(rede, dentro);
}

export function ligacoesDe(rede: Rede, id: string): { ligaPara: string[]; citadoEm: string[] } {
  return {
    ligaPara: rede.arestas.filter((a) => a.de === id).map((a) => a.para),
    citadoEm: rede.arestas.filter((a) => a.para === id).map((a) => a.de),
  };
}

/** Títulos citados no texto que não são de nenhuma página, como foram escritos, sem repetir. */
export function linksSemDestino(md: string, paginas: PaginaResumo[]): string[] {
  const existentes = new Set(paginas.map((p) => normalizarTitulo(p.title)));
  const vistos = new Set<string>();
  const saida: string[] = [];
  for (const t of titulosEscritos(md)) {
    const n = normalizarTitulo(t);
    if (existentes.has(n) || vistos.has(n)) continue;
    vistos.add(n);
    saida.push(t);
  }
  return saida;
}
