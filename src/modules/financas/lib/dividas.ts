// Regras da tela de Dívidas & Empréstimos (sem React e sem banco).
// Desenho: docs/superpowers/specs/2026-12-21-flow-financas-dividas-design.md ("Regras da tela").
// Somas em centavos; datas em ISO (AAAA-MM-DD), no dia local.

export type Divida = {
  id: string;
  name: string;
  description: string | null;
  type: "debt" | "loan";
  direction: "i_owe" | "they_owe";
  counterpart_name: string | null;
  counterpart_type: string | null;
  original_amount: number;
  total_with_interest: number | null;
  iof_amount: number | null;
  amount_paid: number;
  has_interest: boolean;
  interest_rate: number | null;
  interest_type: "monthly" | "yearly" | "total" | null;
  has_installments: boolean;
  total_installments: number | null;
  installments_paid: number | null;
  installment_amount: number | null;
  start_date: string;
  due_date: string | null;
  status: "active" | "paid_off" | "renegotiated";
  priority: "low" | "medium" | "high" | "urgent";
  created_at: string;
  renegotiated_from: string | null;
};

export type PagamentoDivida = {
  id: string;
  debt_id: string;
  amount: number;
  date: string;
  installment_number: number | null;
  notes: string | null;
  transaction_id: string | null;
  account_id: string | null;
};

export type Grupo = "atrasadas" | "proximos" | "depois" | "encerradas";
export type Ordem = "vencimento" | "restante" | "prioridade";

const cent = (v: number) => Math.round(v * 100);
const reais = (c: number) => c / 100;

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const partes = (iso: string) => {
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  return { a, m, d };
};

const iso = (a: number, m: number, d: number) =>
  `${String(a).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** Dias de `de` até `ate` (negativo quando `ate` já passou). */
export const diasEntre = (de: string, ate: string) => {
  const x = partes(de);
  const y = partes(ate);
  return Math.round((Date.UTC(y.a, y.m - 1, y.d) - Date.UTC(x.a, x.m - 1, x.d)) / 86_400_000);
};

/** Soma n meses (n pode ser negativo); quando o dia não existe no mês, cai no último dia (como o Postgres). */
export const somarMeses = (data: string, n: number) => {
  const { a, m, d } = partes(data);
  const total = a * 12 + (m - 1) + n;
  const ano = Math.floor(total / 12);
  const mes = total - ano * 12 + 1;
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return iso(ano, mes, Math.min(d, ultimo));
};

const somarDias = (data: string, n: number) => {
  const { a, m, d } = partes(data);
  const x = new Date(Date.UTC(a, m - 1, d + n));
  return iso(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate());
};

export const totalDivida = (d: Divida) => d.total_with_interest ?? d.original_amount;

export const restante = (d: Divida) => reais(Math.max(0, cent(totalDivida(d)) - cent(d.amount_paid)));

export const pctPago = (d: Divida) => {
  const total = totalDivida(d);
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, (d.amount_paid / total) * 100));
};

const parcelada = (d: Divida) =>
  d.has_installments && (d.total_installments ?? 0) > 0 && (d.installment_amount ?? 0) > 0;

export const vencimentoParcela = (d: Divida, k: number) => somarMeses(d.start_date, k);

const valorDaParcela = (d: Divida) => reais(Math.min(cent(d.installment_amount ?? 0), cent(restante(d))));

export const proximaParcela = (d: Divida): { numero: number | null; valor: number; vence: string | null } | null => {
  if (d.status !== "active" || restante(d) <= 0) return null;
  if (parcelada(d)) {
    const k = (d.installments_paid ?? 0) + 1;
    if (k <= (d.total_installments ?? 0)) return { numero: k, valor: valorDaParcela(d), vence: vencimentoParcela(d, k) };
  }
  return { numero: null, valor: restante(d), vence: d.due_date };
};

/** Vencimento que vale para a lista: o da próxima parcela (ou o da dívida, sem parcelas). */
const vencimentoAtual = (d: Divida) => proximaParcela(d)?.vence ?? null;

export const atrasada = (d: Divida, hojeIso: string) => {
  const vence = vencimentoAtual(d);
  return vence !== null && vence < hojeIso;
};

export const grupoDaDivida = (d: Divida, hojeIso: string): Grupo => {
  if (d.status !== "active") return "encerradas";
  const vence = vencimentoAtual(d);
  if (vence === null) return "depois";
  if (vence < hojeIso) return "atrasadas";
  if (vence <= somarDias(hojeIso, 30)) return "proximos";
  return "depois";
};

const PESO_PRIORIDADE: Record<Divida["priority"], number> = { urgent: 0, high: 1, medium: 2, low: 3 };

const porVencimento = (a: Divida, b: Divida) =>
  (vencimentoAtual(a) ?? a.due_date ?? "9999-12-31").localeCompare(vencimentoAtual(b) ?? b.due_date ?? "9999-12-31");

const comparar: Record<Ordem, (a: Divida, b: Divida) => number> = {
  vencimento: porVencimento,
  restante: (a, b) => cent(restante(b)) - cent(restante(a)) || porVencimento(a, b),
  prioridade: (a, b) => PESO_PRIORIDADE[a.priority] - PESO_PRIORIDADE[b.priority] || porVencimento(a, b),
};

export const agrupar = (ds: Divida[], hojeIso: string, ordem: Ordem): Record<Grupo, Divida[]> => {
  const grupos: Record<Grupo, Divida[]> = { atrasadas: [], proximos: [], depois: [], encerradas: [] };
  for (const d of ds) grupos[grupoDaDivida(d, hojeIso)].push(d);
  for (const g of Object.keys(grupos) as Grupo[]) grupos[g].sort(comparar[ordem]);
  return grupos;
};

/** A parcela (ou o vencimento) mais próxima de hoje em diante, mesmo quando há uma atrasada antes dela. */
const proximoDesdeHoje = (d: Divida, hojeIso: string): { valor: number; vence: string } | null => {
  const prox = proximaParcela(d);
  if (!prox) return null;
  if (prox.numero !== null) {
    for (let k = prox.numero; k <= (d.total_installments ?? 0); k++) {
      const vence = vencimentoParcela(d, k);
      if (vence >= hojeIso) return { valor: prox.valor, vence };
    }
    return null;
  }
  return prox.vence !== null && prox.vence >= hojeIso ? { valor: prox.valor, vence: prox.vence } : null;
};

export const resumoDividas = (ds: Divida[], hojeIso: string) => {
  const ativas = ds.filter((d) => d.status === "active");
  const devo = ativas.filter((d) => d.direction === "i_owe");
  const devem = ativas.filter((d) => d.direction === "they_owe");
  const soma = (lista: Divida[]) => lista.reduce((s, d) => s + cent(restante(d)), 0);
  const nomes = new Set(devem.map((d) => (d.counterpart_name ?? d.name).trim().toLocaleLowerCase("pt-BR")));

  let proximo: { divida: Divida; valor: number; vence: string; dias: number } | null = null;
  for (const d of ativas) {
    const p = proximoDesdeHoje(d, hojeIso);
    if (p && (!proximo || p.vence < proximo.vence)) {
      proximo = { divida: d, valor: p.valor, vence: p.vence, dias: diasEntre(hojeIso, p.vence) };
    }
  }

  const euDevo = soma(devo);
  const meDevem = soma(devem);
  return {
    euDevo: reais(euDevo),
    euDevoQtd: devo.length,
    atrasadas: devo.filter((d) => atrasada(d, hojeIso)).length,
    meDevem: reais(meDevem),
    pessoas: nomes.size,
    saldo: reais(meDevem - euDevo),
    proximo,
  };
};

export const parcelas = (d: Divida, pagamentos: PagamentoDivida[], hojeIso: string) => {
  if (!parcelada(d)) return [];
  const pagas = d.installments_paid ?? 0;
  return Array.from({ length: d.total_installments ?? 0 }, (_, i) => {
    const numero = i + 1;
    const vence = vencimentoParcela(d, numero);
    const situacao: "paga" | "atrasada" | "a_vencer" =
      numero <= pagas ? "paga" : vence < hojeIso ? "atrasada" : "a_vencer";
    return {
      numero,
      vence,
      valor: d.installment_amount ?? 0,
      situacao,
      pagamento: pagamentos.find((p) => p.installment_number === numero) ?? null,
      dias: diasEntre(hojeIso, vence),
    };
  });
};

export const mesAnoCurto = (data: string) => {
  const { a, m } = partes(data);
  return `${MESES[m - 1]}/${a}`;
};

export const simular = (saldo: number, porMes: number, hojeIso: string) => {
  if (!(porMes > 0) || !(saldo > 0)) return null;
  const meses = Math.ceil(cent(saldo) / cent(porMes));
  return { meses, ate: mesAnoCurto(somarMeses(hojeIso, meses)) };
};

/** Parcelado: a parcela k vence em início + k meses, com início = primeira − 1 mês. Um dia 29 a 31 que o mês
 * anterior não tem faria a primeira cair antes (31/03 → início 28/02 → parcelas no dia 28). */
export const primeiraParcelaFixa = (primeira: string) => somarMeses(somarMeses(primeira, -1), 1) === primeira;

export const previaRenegociacao = (total: number, n: number, primeira: string, restanteHoje: number) => {
  const vezes = Math.max(1, Math.floor(n));
  const parcela = cent(total / vezes);
  const totalReal = vezes >= 2 ? parcela * vezes : cent(total);
  const ultima = vezes >= 2 ? somarMeses(somarMeses(primeira, -1), vezes) : primeira;
  return { parcela: reais(vezes >= 2 ? parcela : cent(total)), ultima, diferenca: reais(totalReal - cent(restanteHoje)) };
};
