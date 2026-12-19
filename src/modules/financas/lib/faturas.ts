// Faturas de cartão pelo dia do fechamento ("Fecha 12/01", "Fechou 12/12").
// Desenho: docs/superpowers/specs/2026-12-18-flow-financas-cartoes-design.md.
//
// Ciclo de uma fatura: do dia do fechamento anterior até a véspera do fechamento (a compra feita no dia
// do fechamento já entra na fatura seguinte). Em mês mais curto que o dia de fechamento, fecha no último
// dia do mês. Vencimento: dia de vencimento ≥ dia de fechamento → mesmo mês do fechamento; senão, o
// mês seguinte. Todas as datas são texto ISO local (aaaa-mm-dd), sem fuso.

export type SituacaoFatura = "aberta" | "proxima" | "a_pagar" | "vencida" | "paga";
export type Ciclo = { fechamento: string; inicio: string; fim: string; vencimento: string };
export type CompraFatura = { id: string; amount: number | string | null; date: string; status: string | null };
export type Fatura = Ciclo & { total: number; pendente: number; compras: number; idsPendentes: string[]; situacao: SituacaoFatura };
export type PagamentoFatura = { id: string; description: string | null; date: string };

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (value: string) => {
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
};
// Dia `day` do mês (ano, mes), limitado ao último dia do mês. Aceita mês fora de 0–11 (o Date normaliza).
const clampDay = (ano: number, mes: number, day: number) => {
  const base = new Date(ano, mes, 1);
  const last = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  return new Date(base.getFullYear(), base.getMonth(), Math.min(day, last));
};
// Centavos inteiros para somar sem erro de ponto flutuante.
const cents = (value: number | string | null) => Math.round(Number(value || 0) * 100);

export const cicloQueFechaEm = (closingDay: number, dueDay: number, ano: number, mes: number): Ciclo => {
  const fechamento = clampDay(ano, mes, closingDay);
  const inicio = clampDay(ano, mes - 1, closingDay);
  const fim = new Date(fechamento);
  fim.setDate(fim.getDate() - 1);
  const vencimento = clampDay(ano, mes + (dueDay >= closingDay ? 0 : 1), dueDay);
  return { fechamento: iso(fechamento), inicio: iso(inicio), fim: iso(fim), vencimento: iso(vencimento) };
};

export const cicloDaData = (closingDay: number, dueDay: number, dataIso: string): Ciclo => {
  const data = parse(dataIso);
  const doMes = cicloQueFechaEm(closingDay, dueDay, data.getFullYear(), data.getMonth());
  if (dataIso.slice(0, 10) < doMes.fechamento) return doMes;
  return cicloQueFechaEm(closingDay, dueDay, data.getFullYear(), data.getMonth() + 1);
};

export const situacaoDoCiclo = (
  ciclo: Ciclo,
  pendente: number,
  compras: number,
  hojeIso: string,
  closingDay: number,
  dueDay: number,
): SituacaoFatura => {
  const aberto = cicloDaData(closingDay, dueDay, hojeIso).fechamento;
  if (ciclo.fechamento === aberto) return "aberta";
  if (ciclo.fechamento > aberto) return "proxima";
  if (pendente > 0) return hojeIso > ciclo.vencimento ? "vencida" : "a_pagar";
  // Fechada sem pendência. Sem compra nenhuma ela não entra na faixa (filtro de montarFaturas).
  return "paga";
};

const doze = (hojeIso: string) => {
  const d = parse(hojeIso);
  return iso(new Date(d.getFullYear(), d.getMonth() - 12, d.getDate()));
};

export const montarFaturas = (closingDay: number, dueDay: number, compras: CompraFatura[], hojeIso: string): Fatura[] => {
  const porCiclo = new Map<string, { ciclo: Ciclo; total: number; pendente: number; compras: number; idsPendentes: string[] }>();
  const aberto = cicloDaData(closingDay, dueDay, hojeIso);
  porCiclo.set(aberto.fechamento, { ciclo: aberto, total: 0, pendente: 0, compras: 0, idsPendentes: [] });

  for (const compra of compras) {
    const ciclo = cicloDaData(closingDay, dueDay, compra.date);
    const grupo = porCiclo.get(ciclo.fechamento) ?? { ciclo, total: 0, pendente: 0, compras: 0, idsPendentes: [] };
    grupo.total += cents(compra.amount);
    grupo.compras += 1;
    if (compra.status !== "paid") {
      grupo.pendente += cents(compra.amount);
      grupo.idsPendentes.push(compra.id);
    }
    porCiclo.set(ciclo.fechamento, grupo);
  }

  const corte = doze(hojeIso);
  return [...porCiclo.values()]
    .map(({ ciclo, total, pendente, compras: n, idsPendentes }) => ({
      ...ciclo,
      total: total / 100,
      pendente: pendente / 100,
      compras: n,
      idsPendentes,
      situacao: situacaoDoCiclo(ciclo, pendente, n, hojeIso, closingDay, dueDay),
    }))
    .filter((f) => {
      if (f.situacao === "aberta") return true;
      if (f.situacao === "proxima") return f.compras > 0;
      if (f.situacao === "a_pagar" || f.situacao === "vencida") return true;
      return f.compras > 0 && f.fechamento >= corte;
    })
    .sort((a, b) => a.fechamento.localeCompare(b.fechamento));
};

export const faturaInicial = (faturas: Fatura[]): Fatura | null =>
  faturas.find((f) => f.situacao === "a_pagar" || f.situacao === "vencida") ?? faturas.find((f) => f.situacao === "aberta") ?? null;

const diaMes = (value: string) => `${value.slice(8, 10)}/${value.slice(5, 7)}`;

export const nomeFatura = (f: Pick<Fatura, "fechamento" | "situacao">): string =>
  `${f.situacao === "aberta" || f.situacao === "proxima" ? "Fecha" : "Fechou"} ${diaMes(f.fechamento)}`;

export const diasEntre = (deIso: string, ateIso: string): number =>
  Math.round((parse(ateIso).getTime() - parse(deIso).getTime()) / 86_400_000);

// Igual à descrição gravada desde antes desta tela (mês do fechamento, inicial maiúscula). O "Desfazer
// pagamento" acha o lançamento por ela: não mudar.
export const descricaoPagamento = (nomeCartao: string, fechamentoIso: string): string => {
  const mes = parse(fechamentoIso).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return `Pagamento Fatura — ${nomeCartao} (${mes.charAt(0).toUpperCase()}${mes.slice(1)})`;
};

export const acharPagamento = (pagamentos: PagamentoFatura[], nomeCartao: string, fechamentoIso: string): PagamentoFatura | null => {
  const descricao = descricaoPagamento(nomeCartao, fechamentoIso);
  return pagamentos.find((p) => p.description === descricao) ?? null;
};
