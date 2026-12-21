// Regras dos Relatórios (sem React e sem banco): vários meses de uma vez.
// Desenho: docs/superpowers/specs/2026-12-21-flow-financas-relatorios-design.md ("Regras").
// Conta o mesmo que o "Até hoje" da Visão geral (lib/monthResult.ts): receita e despesa pagas, ou compra no cartão,
// com data até hoje; fora pagamento de fatura, pagamento de dívida e repasse. Somas em centavos.
import { somarMeses } from "@/modules/financas/lib/dividas";
import { isInvoicePayment } from "@/modules/financas/lib/invoicePayment";

export type Periodo = "12meses" | "ano" | "anoAnterior";

export type LancamentoRel = {
  id: string;
  type: string;
  amount: number;
  date: string;
  status: string | null;
  card_id: string | null;
  description: string | null;
  is_invoice_payment: boolean | null;
  category_id: string | null;
  category_name: string | null;
  repasse_id: string | null;
  is_recurring: boolean | null;
  recurrence_parent_id: string | null;
  installment_group_id: string | null;
  installment_total: number | null;
};

export type DadosRelatorios = { lancamentos: LancamentoRel[]; pagamentosDeDivida: string[] };

export type MesRel = {
  mes: string;
  rotulo: string;
  entrou: number;
  saiu: number;
  sobrou: number;
  guardou: number | null;
  atual: boolean;
};
export type Mudanca = { id: string; nome: string; antes: number; agora: number; variacao: number };
export type Gasto = { chave: string; data: string; descricao: string; categoria: string | null; valor: number; parcelas: number | null };
export type Relatorio = {
  vazio: boolean;
  meses: MesRel[];
  resumo: {
    entrou: number;
    saiu: number;
    sobrou: number;
    mediaEntrou: number;
    mediaSaiu: number;
    guardou: number | null;
    melhor: MesRel | null;
    pior: MesRel | null;
  };
  mudou: { suficiente: boolean; recentes: string[]; anteriores: number; subiram: Mudanca[]; cairam: Mudanca[] };
  paraOnde: { total: number; itens: { id: string; nome: string; valor: number; parte: number }[]; outras: { quantidade: number; valor: number; parte: number } | null };
  maiores: Gasto[];
};

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const SEM = "__sem_categoria__";
const CATEGORIAS_NA_LISTA = 7;
const MAIORES = 20;
// "O que mudou": só o que mudou de verdade (sem variação de centavos).
const VARIACAO_MINIMA = 0.1;
const DIFERENCA_MINIMA = 30;
const BASE_MINIMA = 50;

const cent = (v: number) => Math.round(v * 100);
const reais = (c: number) => c / 100;
const chaveDoMes = (iso: string) => iso.slice(0, 7);

export const intervaloDoPeriodo = (p: Periodo, hojeIso: string): { inicio: string; fim: string } => {
  const ano = Number(hojeIso.slice(0, 4));
  if (p === "anoAnterior") return { inicio: `${ano - 1}-01-01`, fim: `${ano - 1}-12-31` };
  if (p === "ano") return { inicio: `${ano}-01-01`, fim: hojeIso };
  return { inicio: somarMeses(`${hojeIso.slice(0, 7)}-01`, -11), fim: hojeIso };
};

const conta = (l: LancamentoRel, hojeIso: string, dividas: Set<string>) =>
  (l.type === "income" || l.type === "expense") &&
  !isInvoicePayment(l) &&
  !dividas.has(l.id) &&
  !l.repasse_id &&
  (l.status === "paid" || Boolean(l.card_id)) &&
  l.date <= hojeIso;

const mesesEntre = (primeiro: string, ultimo: string) => {
  const lista: string[] = [];
  for (let m = `${primeiro}-01`; chaveDoMes(m) <= ultimo; m = somarMeses(m, 1)) lista.push(chaveDoMes(m));
  return lista;
};

const VAZIO: Relatorio = {
  vazio: true,
  meses: [],
  resumo: { entrou: 0, saiu: 0, sobrou: 0, mediaEntrou: 0, mediaSaiu: 0, guardou: null, melhor: null, pior: null },
  mudou: { suficiente: false, recentes: [], anteriores: 0, subiram: [], cairam: [] },
  paraOnde: { total: 0, itens: [], outras: null },
  maiores: [],
};

const porcento = (sobrou: number, entrou: number) => (entrou > 0 ? Math.round((sobrou / entrou) * 100) : null);

export const montarRelatorio = (d: DadosRelatorios, periodo: Periodo, hojeIso: string): Relatorio => {
  const { inicio, fim } = intervaloDoPeriodo(periodo, hojeIso);
  const dividas = new Set(d.pagamentosDeDivida);
  const lista = d.lancamentos.filter((l) => l.date >= inicio && l.date <= fim && conta(l, hojeIso, dividas));
  if (lista.length === 0) return VAZIO;

  // O período começa no primeiro mês com entrada ou gasto fora do cartão: antes dele, os meses não entram em nada. A
  // parcela de cartão não marca o começo, porque uma compra antiga lançada depois cria parcelas com datas de antes do
  // histórico (e esses meses viriam só com gasto). Só com parcelas de cartão, valem elas.
  const ancoras = lista.filter((l) => l.type === "income" || !l.card_id);
  const primeiro = (ancoras.length > 0 ? ancoras : lista).reduce((min, l) => (chaveDoMes(l.date) < min ? chaveDoMes(l.date) : min), chaveDoMes(fim));
  const listaNoPeriodo = lista.filter((l) => chaveDoMes(l.date) >= primeiro);
  const chaves = mesesEntre(primeiro, chaveDoMes(fim));
  const doisAnos = chaves[0].slice(0, 4) !== chaves.at(-1)!.slice(0, 4);
  const mesDeHoje = chaveDoMes(hojeIso);

  const somas = new Map(chaves.map((k) => [k, { entrou: 0, saiu: 0 }]));
  const porCategoriaMes = new Map<string, Map<string, number>>();
  const nomeDe = new Map<string, string>();
  for (const l of listaNoPeriodo) {
    const s = somas.get(chaveDoMes(l.date))!;
    const c = cent(Number(l.amount || 0));
    if (l.type === "income") {
      s.entrou += c;
      continue;
    }
    s.saiu += c;
    const cat = l.category_id ?? SEM;
    nomeDe.set(cat, l.category_id ? (l.category_name ?? "Sem nome") : "Sem categoria");
    const doMes = porCategoriaMes.get(cat) ?? new Map<string, number>();
    doMes.set(chaveDoMes(l.date), (doMes.get(chaveDoMes(l.date)) ?? 0) + c);
    porCategoriaMes.set(cat, doMes);
  }

  const meses: MesRel[] = chaves.map((k) => {
    const s = somas.get(k)!;
    const nome = MESES[Number(k.slice(5, 7)) - 1];
    return {
      mes: k,
      rotulo: doisAnos ? `${nome}/${k.slice(2, 4)}` : nome,
      entrou: reais(s.entrou),
      saiu: reais(s.saiu),
      sobrou: reais(s.entrou - s.saiu),
      guardou: porcento(s.entrou - s.saiu, s.entrou),
      atual: k === mesDeHoje,
    };
  });

  // Resumo do período (o mês atual entra nos totais e nas médias; não decide melhor e pior).
  const entrou = chaves.reduce((t, k) => t + somas.get(k)!.entrou, 0);
  const saiu = chaves.reduce((t, k) => t + somas.get(k)!.saiu, 0);
  const fechados = meses.filter((m) => !m.atual);
  const ordenados = [...fechados].sort((a, b) => cent(b.sobrou) - cent(a.sobrou));
  const resumo = {
    entrou: reais(entrou),
    saiu: reais(saiu),
    sobrou: reais(entrou - saiu),
    mediaEntrou: reais(Math.round(entrou / meses.length)),
    mediaSaiu: reais(Math.round(saiu / meses.length)),
    guardou: porcento(entrou - saiu, entrou),
    melhor: fechados.length >= 2 ? ordenados[0] : null,
    pior: fechados.length >= 2 ? ordenados.at(-1)! : null,
  };

  // O que mudou: os 3 últimos meses fechados contra os fechados antes deles, por categoria (sem categoria fica fora).
  let mudou: Relatorio["mudou"] = { suficiente: false, recentes: [], anteriores: 0, subiram: [], cairam: [] };
  if (fechados.length >= 4) {
    const recentes = fechados.slice(-3);
    const antes = fechados.slice(0, -3);
    const media = (doMes: Map<string, number>, ms: MesRel[]) => Math.round(ms.reduce((t, m) => t + (doMes.get(m.mes) ?? 0), 0) / ms.length);
    const mudancas: Mudanca[] = [];
    for (const [cat, doMes] of porCategoriaMes) {
      if (cat === SEM) continue;
      const a = media(doMes, antes);
      const b = media(doMes, recentes);
      const diferenca = b - a;
      const variacao = a > 0 ? diferenca / a : b > 0 ? Number.POSITIVE_INFINITY : 0;
      if (Math.abs(variacao) < VARIACAO_MINIMA || Math.abs(diferenca) < cent(DIFERENCA_MINIMA) || Math.max(a, b) < cent(BASE_MINIMA)) continue;
      mudancas.push({ id: cat, nome: nomeDe.get(cat) ?? "", antes: reais(a), agora: reais(b), variacao });
    }
    const dif = (m: Mudanca) => cent(m.agora) - cent(m.antes);
    mudou = {
      suficiente: true,
      recentes: recentes.map((m) => m.rotulo),
      anteriores: antes.length,
      subiram: mudancas.filter((m) => dif(m) > 0).sort((x, y) => dif(y) - dif(x)).slice(0, 3),
      cairam: mudancas.filter((m) => dif(m) < 0).sort((x, y) => dif(x) - dif(y)).slice(0, 3),
    };
  }

  // Para onde foi: o que saiu no período por categoria; as 7 maiores e "Outras".
  const porCategoria = [...porCategoriaMes].map(([cat, doMes]) => ({
    id: cat,
    nome: nomeDe.get(cat) ?? "",
    centavos: [...doMes.values()].reduce((t, v) => t + v, 0),
  }));
  porCategoria.sort((a, b) => b.centavos - a.centavos || a.nome.localeCompare(b.nome, "pt-BR"));
  const parte = (c: number) => (saiu > 0 ? c / saiu : 0);
  const resto = porCategoria.slice(CATEGORIAS_NA_LISTA);
  const restoCentavos = resto.reduce((t, c) => t + c.centavos, 0);
  const paraOnde = {
    total: reais(saiu),
    itens: porCategoria.slice(0, CATEGORIAS_NA_LISTA).map((c) => ({ id: c.id, nome: c.nome, valor: reais(c.centavos), parte: parte(c.centavos) })),
    outras: resto.length > 0 ? { quantidade: resto.length, valor: reais(restoCentavos), parte: parte(restoCentavos) } : null,
  };

  // Maiores gastos: fora o que se repete; as parcelas de uma compra viram uma linha só.
  const grupos = new Map<string, { data: string; descricao: string; categoria: string | null; centavos: number; parcelas: number | null }>();
  for (const l of listaNoPeriodo) {
    if (l.type !== "expense" || l.is_recurring || l.recurrence_parent_id) continue;
    const chave = l.installment_group_id ? `parcelas:${l.installment_group_id}` : l.id;
    const g = grupos.get(chave);
    const c = cent(Number(l.amount || 0));
    if (g) {
      g.centavos += c;
      if (l.date < g.data) g.data = l.date;
    } else {
      grupos.set(chave, {
        data: l.date,
        descricao: (l.description ?? "").replace(/\s*\(\d+\/\d+\)\s*$/, "") || "Sem descrição",
        categoria: l.category_name,
        centavos: c,
        parcelas: l.installment_group_id ? (l.installment_total ?? null) : null,
      });
    }
  }
  const maiores = [...grupos]
    .map(([chave, g]) => ({ chave, data: g.data, descricao: g.descricao, categoria: g.categoria, valor: reais(g.centavos), parcelas: g.parcelas }))
    .sort((a, b) => cent(b.valor) - cent(a.valor) || a.data.localeCompare(b.data))
    .slice(0, MAIORES);

  return { vazio: false, meses, resumo, mudou, paraOnde, maiores };
};
