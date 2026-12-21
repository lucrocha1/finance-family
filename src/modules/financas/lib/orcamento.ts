// Regras do Orçamento (sem React e sem banco).
// Desenho: docs/superpowers/specs/2026-12-21-flow-financas-orcamento-design.md ("Regras da tela").
// Separa o já gasto do previsto, soma por categoria e por grupo (a regra do limite que continua, em budgetSticky.ts)
// e calcula a sobra por dia. Somas em centavos; datas em ISO (AAAA-MM-DD), no dia local.
import { diaEmSaoPaulo, diasEntre, mesDe, type Mes } from "@/modules/financas/lib/agenda";
import { activeStickyAmount } from "@/modules/financas/lib/budgetSticky";
import { somarMeses } from "@/modules/financas/lib/dividas";
import { isInvoicePayment } from "@/modules/financas/lib/invoicePayment";

export type Categoria = { id: string; name: string };
export type LimiteRow = { id: string; category_id: string; amount: number; month: number; year: number };
export type Grupo = { id: string; name: string };
export type TetoRow = { id: string; group_id: string; amount: number; month: number; year: number };
export type Membro = { id: string; group_id: string; category_id: string; created_at: string };
export type Despesa = {
  id: string;
  category_id: string | null;
  amount: number;
  date: string;
  status: string | null;
  card_id: string | null;
  description: string | null;
  is_invoice_payment: boolean | null;
  repasse_id: string | null;
};
export type CompromissoAberto = { category_id: string | null; amount: number; due_date: string };
export type CompromissoForaDoApp = { category_id: string | null; amount: number; paid_amount: number | null; paid_at: string };
export type DadosOrcamento = {
  categorias: Categoria[];
  limites: LimiteRow[];
  grupos: Grupo[];
  tetos: TetoRow[];
  membros: Membro[];
  despesas: Despesa[];
  pagamentosDeDivida: string[];
  compromissosAbertos: CompromissoAberto[];
  compromissosForaDoApp: CompromissoForaDoApp[];
};

export type Situacao = "ok" | "atencao" | "estourou";
export type ItemOrcamento = {
  chave: string;
  tipo: "categoria" | "grupo";
  id: string;
  nome: string;
  limite: number;
  gasto: number;
  previsto: number;
  sobra: number;
  pct: number;
  situacao: Situacao;
  porDia: number | null;
  membros: { id: string; nome: string; total: number }[];
};
export type SemLimite = {
  chave: string;
  tipo: "categoria" | "grupo" | "sem_categoria";
  id: string | null;
  nome: string;
  total: number;
  media: number;
  lancamentos: number;
};
export type Resumo = {
  orcado: number;
  gasto: number;
  previsto: number;
  sobra: number;
  porDia: number | null;
  pctGasto: number;
  estouradas: number;
  previstos: number;
  nLimites: number;
  nGrupos: number;
  fim: string;
};
export type Orcamento = {
  itens: ItemOrcamento[];
  semLimite: SemLimite[];
  semGasto: Categoria[];
  resumo: Resumo;
  marcaHoje: number | null;
  diaDeHoje: number | null;
  diasDoMes: number;
  editavel: boolean;
};

const SEM = "__sem_categoria__";
const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const cent = (v: number) => Math.round(v * 100);
const reais = (c: number) => c / 100;
const noMes = (data: string, mes: Mes) => data >= mes.inicio && data <= mes.fim;
const anoMes = (mes: Mes) => ({ year: Number(mes.inicio.slice(0, 4)), month: Number(mes.inicio.slice(5, 7)) });
const ordemDoMes = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7));

/** De 3 meses antes do mês visto até o fim dele: as despesas que a tela e a média precisam. */
export const janelaDasDespesas = (mes: Mes): Mes => ({ inicio: somarMeses(mes.inicio, -3), fim: mes.fim });

/** O registro (limite ou teto) gravado no próprio mês, se houver: é ele que se atualiza ao salvar. */
export const limiteNoMes = (linhas: { id: string; month: number; year: number }[], mes: Mes): string | null => {
  const { year, month } = anoMes(mes);
  return linhas.find((l) => l.year === year && l.month === month)?.id ?? null;
};

type Lancamento = { categoria: string | null; centavos: number; tipo: "gasto" | "previsto"; data: string };

/** Tudo o que conta no orçamento, já separado em gasto e previsto. */
const lancamentos = (d: DadosOrcamento, hojeIso: string): Lancamento[] => {
  const dividas = new Set(d.pagamentosDeDivida);
  const conhecidas = new Set(d.categorias.map((c) => c.id));
  // Despesa numa categoria que não é de despesa (ou apagada) fica de fora, como antes; sem categoria vai para "Sem categoria".
  const categoria = (id: string | null) => (id === null ? null : conhecidas.has(id) ? id : undefined);
  const lista: Lancamento[] = [];
  for (const x of d.despesas) {
    if (x.repasse_id || isInvoicePayment(x) || dividas.has(x.id)) continue;
    const c = categoria(x.category_id);
    if (c === undefined) continue;
    const gasto = x.status === "paid" || (Boolean(x.card_id) && x.date <= hojeIso);
    lista.push({ categoria: c, centavos: cent(Number(x.amount || 0)), tipo: gasto ? "gasto" : "previsto", data: x.date });
  }
  for (const x of d.compromissosAbertos) {
    const c = categoria(x.category_id);
    if (c === undefined) continue;
    lista.push({ categoria: c, centavos: cent(Number(x.amount || 0)), tipo: "previsto", data: x.due_date });
  }
  for (const x of d.compromissosForaDoApp) {
    const c = categoria(x.category_id);
    if (c === undefined) continue;
    lista.push({ categoria: c, centavos: cent(Number(x.paid_amount ?? x.amount ?? 0)), tipo: "gasto", data: diaEmSaoPaulo(x.paid_at) });
  }
  return lista;
};

type Somas = { gasto: number; previsto: number; previstos: number; lancamentos: number };
const vazio = (): Somas => ({ gasto: 0, previsto: 0, previstos: 0, lancamentos: 0 });

const somasPorCategoria = (lista: Lancamento[], mes: Mes) => {
  const mapa = new Map<string, Somas>();
  for (const l of lista) {
    if (!noMes(l.data, mes)) continue;
    const chave = l.categoria ?? SEM;
    const s = mapa.get(chave) ?? vazio();
    if (l.tipo === "gasto") s.gasto += l.centavos;
    else {
      s.previsto += l.centavos;
      s.previstos += 1;
    }
    s.lancamentos += 1;
    mapa.set(chave, s);
  }
  return mapa;
};

const mediaPorCategoria = (lista: Lancamento[], mes: Mes) => {
  const inicio = somarMeses(mes.inicio, -3);
  const soma = new Map<string, number>();
  for (const l of lista) {
    if (l.data < inicio || l.data >= mes.inicio) continue;
    const chave = l.categoria ?? SEM;
    soma.set(chave, (soma.get(chave) ?? 0) + l.centavos);
  }
  return new Map([...soma].map(([k, v]) => [k, Math.round(v / 3)]));
};

/** Média dos 3 meses inteiros antes do mês visto, por categoria (mês sem gasto conta como zero). */
export const mediaDe3Meses = (d: DadosOrcamento, mes: Mes): Map<string, number> =>
  new Map([...mediaPorCategoria(lancamentos(d, "9999-12-31"), mes)].map(([k, v]) => [k, reais(v)]));

/** Os 3 meses antes e o mês visto ("dez até hoje" no mês atual), para as barras da janela do limite. */
export const historico = (d: DadosOrcamento, mes: Mes, hojeIso: string, categoriaId: string) => {
  const lista = lancamentos(d, hojeIso).filter((l) => l.categoria === categoriaId);
  const atual = noMes(hojeIso, mes);
  return [-3, -2, -1, 0].map((n) => {
    const m = mesDe(somarMeses(mes.inicio, n));
    const rotulo = MESES_CURTOS[Number(m.inicio.slice(5, 7)) - 1];
    const valor = lista.filter((l) => noMes(l.data, m)).reduce((s, l) => s + l.centavos, 0);
    return { rotulo: n === 0 && atual ? `${rotulo} até hoje` : rotulo, valor: reais(valor), atual: n === 0 };
  });
};

const situacao = (total: number, limite: number): Situacao => (total > limite ? "estourou" : total * 10 >= limite * 8 ? "atencao" : "ok");

export const montarOrcamento = (d: DadosOrcamento, mes: Mes, hojeIso: string): Orcamento => {
  const { year, month } = anoMes(mes);
  const lista = lancamentos(d, hojeIso);
  const somas = somasPorCategoria(lista, mes);
  const medias = mediaPorCategoria(lista, mes);
  const de = (id: string) => somas.get(id) ?? vazio();

  const diasDoMes = Number(mes.fim.slice(8, 10));
  const atual = noMes(hojeIso, mes);
  const passado = mes.fim < hojeIso;
  const dias = passado ? null : atual ? diasEntre(hojeIso, mes.fim) + 1 : diasDoMes;
  const porDia = (sobra: number) => (dias !== null && sobra > 0 ? Math.round(sobra / dias) : null);

  // Teto ativo de cada grupo e as categorias que contam nele (a partir do mês em que entraram).
  const ordemM = year * 12 + month;
  const tetoAtivo = new Map(d.grupos.map((g) => [g.id, activeStickyAmount(d.tetos.filter((t) => t.group_id === g.id), year, month)]));
  const ativosDoGrupo = new Map<string, string[]>();
  for (const m of d.membros) {
    // O mês de entrada é o de São Paulo (como na tela antiga e nos avisos do celular), não o do horário UTC gravado.
    if (ordemDoMes(diaEmSaoPaulo(m.created_at)) > ordemM) continue;
    ativosDoGrupo.set(m.group_id, [...(ativosDoGrupo.get(m.group_id) ?? []), m.category_id]);
  }
  const suprimidas = new Set<string>();
  for (const [grupo, cats] of ativosDoGrupo) if (tetoAtivo.get(grupo) != null) cats.forEach((c) => suprimidas.add(c));

  const nomeDe = new Map(d.categorias.map((c) => [c.id, c.name]));
  const item = (tipo: ItemOrcamento["tipo"], id: string, nome: string, limiteReais: number, cats: string[]): ItemOrcamento => {
    const limite = cent(limiteReais);
    const gasto = cats.reduce((s, c) => s + de(c).gasto, 0);
    const previsto = cats.reduce((s, c) => s + de(c).previsto, 0);
    const sobra = limite - gasto - previsto;
    const membros =
      tipo === "grupo"
        ? cats
            .map((c) => ({ id: c, nome: nomeDe.get(c) ?? "", total: reais(de(c).gasto + de(c).previsto) }))
            .sort((a, b) => b.total - a.total)
        : [];
    return {
      chave: `${tipo}:${id}`,
      tipo,
      id,
      nome,
      limite: reais(limite),
      gasto: reais(gasto),
      previsto: reais(previsto),
      sobra: reais(sobra),
      pct: limite > 0 ? (gasto + previsto) / limite : 0,
      situacao: situacao(gasto + previsto, limite),
      porDia: porDia(sobra) === null ? null : reais(porDia(sobra)!),
      membros,
    };
  };

  const itens: ItemOrcamento[] = [];
  const semLimite: SemLimite[] = [];
  const semGasto: Categoria[] = [];

  for (const g of d.grupos) {
    const cats = (ativosDoGrupo.get(g.id) ?? []).filter((c) => nomeDe.has(c));
    const teto = tetoAtivo.get(g.id);
    if (teto != null) itens.push(item("grupo", g.id, g.name, teto, cats));
    else if (cats.length > 0) {
      const total = cats.reduce((s, c) => s + de(c).gasto + de(c).previsto, 0);
      const media = cats.reduce((s, c) => s + (medias.get(c) ?? 0), 0);
      const lanc = cats.reduce((s, c) => s + de(c).lancamentos, 0);
      semLimite.push({ chave: `grupo:${g.id}`, tipo: "grupo", id: g.id, nome: g.name, total: reais(total), media: reais(media), lancamentos: lanc });
    }
  }
  for (const c of d.categorias) {
    if (suprimidas.has(c.id)) continue;
    const limite = activeStickyAmount(d.limites.filter((l) => l.category_id === c.id), year, month);
    if (limite != null) {
      itens.push(item("categoria", c.id, c.name, limite, [c.id]));
      continue;
    }
    const s = de(c.id);
    if (s.gasto + s.previsto > 0)
      semLimite.push({ chave: `categoria:${c.id}`, tipo: "categoria", id: c.id, nome: c.name, total: reais(s.gasto + s.previsto), media: reais(medias.get(c.id) ?? 0), lancamentos: s.lancamentos });
    else semGasto.push(c);
  }
  itens.sort((a, b) => b.pct - a.pct || a.nome.localeCompare(b.nome, "pt-BR"));
  semLimite.sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, "pt-BR"));
  const sem = de(SEM);
  if (sem.gasto + sem.previsto > 0)
    semLimite.push({ chave: "sem_categoria", tipo: "sem_categoria", id: null, nome: "Sem categoria", total: reais(sem.gasto + sem.previsto), media: reais(medias.get(SEM) ?? 0), lancamentos: sem.lancamentos });

  const orcado = itens.reduce((s, i) => s + cent(i.limite), 0);
  const gasto = itens.reduce((s, i) => s + cent(i.gasto), 0);
  const previsto = itens.reduce((s, i) => s + cent(i.previsto), 0);
  const previstos = itens.reduce((s, i) => s + (i.tipo === "grupo" ? i.membros.reduce((n, m) => n + de(m.id).previstos, 0) : de(i.id).previstos), 0);
  const sobra = orcado - gasto - previsto;
  const diaDeHoje = atual ? Number(hojeIso.slice(8, 10)) : null;

  return {
    itens,
    semLimite,
    semGasto,
    resumo: {
      orcado: reais(orcado),
      gasto: reais(gasto),
      previsto: reais(previsto),
      sobra: reais(sobra),
      porDia: porDia(sobra) === null ? null : reais(porDia(sobra)!),
      pctGasto: orcado > 0 ? Math.round((gasto / orcado) * 1000) / 10 : 0,
      estouradas: itens.filter((i) => i.situacao === "estourou").length,
      previstos,
      nLimites: itens.filter((i) => i.tipo === "categoria").length,
      nGrupos: itens.filter((i) => i.tipo === "grupo").length,
      fim: mes.fim,
    },
    marcaHoje: diaDeHoje === null ? null : diaDeHoje / diasDoMes,
    diaDeHoje,
    diasDoMes,
    editavel: !passado,
  };
};
