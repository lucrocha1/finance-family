import { diasEntre } from "@/modules/financas/lib/faturas";

// Regras dos números dos investimentos: investido, valor numa data, rendimento e a série do gráfico de evolução.
// Desenho: docs/superpowers/specs/2026-12-18-flow-financas-investimentos-design.md ("Como os números funcionam").
//
// - Investido é o líquido: aporte e abertura somam o valor, resgate subtrai o valor resgatado (só consolidados).
//   O custo-base (`amount_invested`) não aparece na tela; só entra na estimativa de quem não tem ponto nem foto.
// - Valor numa data: o último ponto até a data, mais aportes e menos resgates registrados depois dele. Sem ponto, a
//   foto diária (investment_snapshots); sem foto, o custo-base na data mais o ganho em aberto de hoje.
// - No mesmo dia, ponto e movimento se ordenam pela hora do registro (updated_at do ponto, consolidado_em do
//   movimento), como no recálculo do banco (_invest_recompute).

export type TipoInvestimento = "stocks" | "crypto" | "fixed_income" | "fund" | "savings" | "real_estate" | "other";

export type Investimento = {
  id: string;
  name: string;
  type: TipoInvestimento;
  institution: string | null;
  notes: string | null;
  target_value: number | null;
  target_date: string | null;
  created_at: string;
  amount_invested: number;
  current_value: number;
  unrealized_pnl: number;
  realized_gain_total: number;
};

export type Movimento = {
  id: string;
  investment_id: string;
  kind: "aporte" | "resgate" | "abertura";
  amount: number;
  invested_delta: number;
  realized_gain: number;
  date: string;
  consolidated: boolean;
  consolidado_em: string | null;
  transaction_id: string | null;
  account_id: string | null;
  /** Descrição da transferência ("Aporte recorrente" quando veio da regra). */
  descricao: string | null;
};

export type PontoValor = {
  id: string;
  investment_id: string;
  valor_em: string;
  valor: number;
  /** legado: o valor que o app tinha, guardado ao gravar o primeiro ponto com data passada (não é conferido). */
  origem: "manual" | "abertura" | "resgate" | "legado";
  updated_at: string;
  transaction_id: string | null;
};

export type FotoValor = { investment_id: string; snapshot_date: string; value: number };
export type Periodo = "6m" | "12m" | "tudo";
export type PontoSerie = { mes: string; data: string; rotulo: string; investido: number; valor: number; conferido: boolean };
export type Recorrencia = {
  id: string;
  investment_id: string;
  account_id: string;
  amount: number;
  day: number;
  end_date: string | null;
  active: boolean;
  last_run: string | null;
};
export type ItemHistorico = {
  chave: string;
  data: string;
  tipo: "aporte" | "resgate" | "abertura" | "ponto";
  valor: number;
  pendente: boolean;
  mov: Movimento | null;
  ponto: PontoValor | null;
};

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const cents = (n: number | null | undefined) => Math.round(Number(n || 0) * 100);
const sinal = (m: Movimento) => (m.kind === "resgate" ? -1 : 1);
const instante = (iso: string | null | undefined) => (iso ? Date.parse(iso) : 0);
const pad = (n: number) => String(n).padStart(2, "0");
const ultimoDiaDoMes = (mes: string) => {
  const [y, m] = mes.split("-").map(Number);
  return `${mes}-${pad(new Date(y, m, 0).getDate())}`;
};
const somarMeses = (mes: string, n: number) => {
  const [y, m] = mes.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
const indiceMes = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;

const consolidadosAte = (movs: Movimento[], ateIso: string) => movs.filter((m) => m.consolidated && m.date <= ateIso);

export const investidoAte = (movs: Movimento[], ateIso: string): number =>
  consolidadosAte(movs, ateIso).reduce((sum, m) => sum + sinal(m) * cents(m.amount), 0) / 100;

export const custoAte = (movs: Movimento[], ateIso: string): number =>
  consolidadosAte(movs, ateIso).reduce((sum, m) => sum + sinal(m) * cents(m.invested_delta), 0) / 100;

export const totalAportado = (movs: Movimento[]): number =>
  movs.filter((m) => m.consolidated && m.kind !== "resgate").reduce((sum, m) => sum + cents(m.amount), 0) / 100;

const maisNovoPrimeiro = (a: PontoValor, b: PontoValor) => b.valor_em.localeCompare(a.valor_em) || instante(b.updated_at) - instante(a.updated_at);

/** Pontos que contam como valor conferido (o legado é só o valor que o app tinha). */
export const pontosConferidos = (pontos: PontoValor[]): PontoValor[] => pontos.filter((p) => p.origem !== "legado");

export const ultimoPonto = (pontos: PontoValor[], ateIso?: string): PontoValor | null =>
  [...pontos].filter((p) => ateIso === undefined || p.valor_em <= ateIso).sort(maisNovoPrimeiro)[0] ?? null;

const depoisDoPonto = (m: Movimento, p: PontoValor) =>
  m.date > p.valor_em || (m.date === p.valor_em && instante(m.consolidado_em) > instante(p.updated_at));

export const valorNaData = (
  inv: Investimento,
  movs: Movimento[],
  pontos: PontoValor[],
  fotos: FotoValor[],
  dataIso: string,
  /** Com hoje: de hoje em diante vale o valor atual do banco (a foto do dia é da manhã e perde os movimentos). */
  hojeIso?: string,
): { valor: number; base: "ponto" | "foto" | "estimado" } => {
  const meus = movs.filter((m) => m.investment_id === inv.id);
  const ponto = ultimoPonto(
    pontos.filter((p) => p.investment_id === inv.id),
    dataIso,
  );
  if (hojeIso && dataIso >= hojeIso) return { valor: Number(inv.current_value || 0), base: ponto ? "ponto" : "estimado" };
  if (ponto) {
    const depois = consolidadosAte(meus, dataIso)
      .filter((m) => depoisDoPonto(m, ponto))
      .reduce((sum, m) => sum + sinal(m) * cents(m.amount), 0);
    return { valor: (cents(ponto.valor) + depois) / 100, base: "ponto" };
  }
  const foto = fotos
    .filter((f) => f.investment_id === inv.id && f.snapshot_date <= dataIso)
    .sort((a, b) => b.snapshot_date.localeCompare(a.snapshot_date))[0];
  if (foto) return { valor: Number(foto.value || 0), base: "foto" };
  return { valor: (cents(custoAte(meus, dataIso)) + cents(inv.unrealized_pnl)) / 100, base: "estimado" };
};

export type ResumoInvestimento = { valor: number; investido: number; rendimento: number; pct: number | null; ganhoResgatado: number; aportado: number };

const pctSobre = (rendimento: number, aportado: number) => (aportado > 0 ? (rendimento / aportado) * 100 : null);

export const resumoInvestimento = (inv: Investimento, movs: Movimento[]): ResumoInvestimento => {
  const meus = movs.filter((m) => m.investment_id === inv.id);
  const valor = cents(inv.current_value);
  const investido = cents(investidoAte(meus, "9999-12-31"));
  const aportado = totalAportado(meus);
  const rendimento = (valor - investido) / 100;
  return { valor: valor / 100, investido: investido / 100, rendimento, pct: pctSobre(rendimento, aportado), ganhoResgatado: Number(inv.realized_gain_total || 0), aportado };
};

// Encerrado: valor e custo zerados depois de algum movimento consolidado e sem aporte agendado. Investimento novo,
// vazio ou só com o aporte agendado, não é encerrado.
export const encerrado = (inv: Investimento, movs: Movimento[]): boolean => {
  const meus = movs.filter((m) => m.investment_id === inv.id);
  return (
    Math.abs(Number(inv.current_value || 0)) < 0.005 &&
    Math.abs(Number(inv.amount_invested || 0)) < 0.005 &&
    meus.some((m) => m.consolidated) &&
    !meus.some((m) => !m.consolidated)
  );
};

// Sem os movimentos (erro na leitura): o líquido sai do custo-base menos o ganho já resgatado, que é o mesmo número
// quando tudo bate; sem o total aportado, sem %.
export const resumoSemMovimentos = (invs: Investimento[]): ResumoInvestimento & { quantidade: number } => {
  const soma = (f: (i: Investimento) => number) => invs.reduce((s, i) => s + cents(f(i)), 0) / 100;
  const valor = soma((i) => i.current_value);
  const investido = soma((i) => Number(i.amount_invested || 0) - Number(i.realized_gain_total || 0));
  return {
    valor,
    investido,
    rendimento: (cents(valor) - cents(investido)) / 100,
    pct: null,
    ganhoResgatado: soma((i) => i.realized_gain_total),
    aportado: 0,
    quantidade: invs.filter((i) => !(Math.abs(Number(i.current_value || 0)) < 0.005 && Math.abs(Number(i.amount_invested || 0)) < 0.005)).length,
  };
};

export const resumoCarteira = (invs: Investimento[], movs: Movimento[]): ResumoInvestimento & { quantidade: number } => {
  const partes = invs.map((i) => resumoInvestimento(i, movs));
  const soma = (k: "valor" | "investido" | "ganhoResgatado" | "aportado") => partes.reduce((s, p) => s + cents(p[k]), 0) / 100;
  const valor = soma("valor");
  const investido = soma("investido");
  const aportado = soma("aportado");
  const rendimento = (cents(valor) - cents(investido)) / 100;
  return { valor, investido, rendimento, pct: pctSobre(rendimento, aportado), ganhoResgatado: soma("ganhoResgatado"), aportado, quantidade: invs.filter((i) => !encerrado(i, movs)).length };
};

export const serieMensal = (
  invs: Investimento[],
  movs: Movimento[],
  pontos: PontoValor[],
  fotos: FotoValor[],
  hojeIso: string,
  periodo: Periodo,
): PontoSerie[] => {
  const mesHoje = hojeIso.slice(0, 7);
  const ids = new Set(invs.map((i) => i.id));
  const datas = movs.filter((m) => m.consolidated && ids.has(m.investment_id)).map((m) => m.date).sort();
  // Começa no primeiro movimento (sem meses zerados antes dele); 6m e 12m cortam antes disso.
  const primeiro = datas[0] && datas[0].slice(0, 7) < mesHoje ? datas[0].slice(0, 7) : mesHoje;
  const corte = periodo === "6m" ? somarMeses(mesHoje, -5) : periodo === "12m" ? somarMeses(mesHoje, -11) : primeiro;
  const inicio = corte > primeiro ? corte : primeiro;
  const comeco = new Map(invs.map((i) => [i.id, movs.filter((m) => m.investment_id === i.id && m.consolidated).map((m) => m.date).sort()[0] ?? null]));

  const serie: PontoSerie[] = [];
  for (let mes = inicio; mes <= mesHoje; mes = somarMeses(mes, 1)) {
    const data = mes === mesHoje ? hojeIso : ultimoDiaDoMes(mes);
    const presentes = invs.filter((i) => {
      const c = comeco.get(i.id);
      return c !== null && c !== undefined && c <= data;
    });
    let investido = 0;
    let valor = 0;
    // Para o mês ser conferido, todo investimento aberto no mês precisa de ponto; o já encerrado (custo e valor
    // zerados na data) não ganha ponto novo e não segura o mês como estimado.
    const precisamDePonto: Investimento[] = [];
    for (const i of presentes) {
      const meus = movs.filter((m) => m.investment_id === i.id);
      const valorDele = valorNaData(i, movs, pontos, fotos, data, hojeIso).valor;
      investido += cents(investidoAte(meus, data));
      valor += cents(valorDele);
      if (!(Math.abs(custoAte(meus, data)) < 0.005 && Math.abs(valorDele) < 0.005)) precisamDePonto.push(i);
    }
    const conferido =
      precisamDePonto.length > 0 &&
      precisamDePonto.every((i) => pontosConferidos(pontos).some((p) => p.investment_id === i.id && p.valor_em >= `${mes}-01` && p.valor_em <= data));
    serie.push({ mes, data, rotulo: mes === mesHoje ? "hoje" : MESES[Number(mes.slice(5, 7)) - 1], investido: investido / 100, valor: valor / 100, conferido });
  }
  return serie;
};

// O gráfico desenha o tracejado antes do sólido: um trecho é sólido só entre dois meses conferidos.
export const segmentos = (serie: PontoSerie[]): { solido: (number | null)[]; tracejado: (number | null)[] } => ({
  solido: serie.map((p) => (p.conferido ? p.valor : null)),
  tracejado: serie.map((p, i) =>
    !p.conferido || (i > 0 && !serie[i - 1].conferido) || (i < serie.length - 1 && !serie[i + 1].conferido) ? p.valor : null,
  ),
});

// Dias desde o último valor conferido (nunca negativo: o banco em UTC pode datar um ponto de amanhã à noite).
export const diasDesdeAtualizacao = (pontos: PontoValor[], hojeIso: string): number | null => {
  const p = ultimoPonto(pontosConferidos(pontos));
  return p ? Math.max(0, diasEntre(p.valor_em, hojeIso)) : null;
};

// Para o aviso de desatualizado: sem valor conferido, conta desde o começo do investimento (quem acabou de aportar
// não fica amarelo no mesmo dia).
export const diasSemConferir = (pontos: PontoValor[], movs: Movimento[], hojeIso: string): number | null => {
  const dias = diasDesdeAtualizacao(pontos, hojeIso);
  if (dias !== null) return dias;
  const inicio = movs.filter((m) => m.consolidated).map((m) => m.date).sort()[0];
  return inicio ? Math.max(0, diasEntre(inicio, hojeIso)) : null;
};

export const desatualizado = (dias: number | null): boolean => dias === null || dias > 35;

// Próxima ocorrência da regra (o app dispara ao abrir, como invest_run_recurrences): a deste mês se ainda não
// rodou, senão a do mês seguinte; dia 31 cai no último dia do mês.
export const proximoAporte = (r: Recorrencia, hojeIso: string): string | null => {
  if (!r.active) return null;
  const ocorrencia = (mes: string) => {
    const ultimo = ultimoDiaDoMes(mes);
    return `${mes}-${pad(Math.min(r.day, Number(ultimo.slice(8, 10))))}`;
  };
  const mesHoje = hojeIso.slice(0, 7);
  const rodouEsteMes = r.last_run !== null && r.last_run >= `${mesHoje}-01`;
  let proximo: string;
  if (!rodouEsteMes) {
    const deste = ocorrencia(mesHoje);
    proximo = deste < hojeIso ? hojeIso : deste;
  } else {
    proximo = ocorrencia(somarMeses(mesHoje, 1));
  }
  if (r.end_date && proximo > r.end_date) return null;
  return proximo;
};

export const progressoMeta = (valor: number, meta: number, dataMetaIso: string, hojeIso: string): { pct: number; falta: number; porMes: number | null } => {
  const falta = Math.max(cents(meta) - cents(valor), 0);
  const meses = indiceMes(dataMetaIso) - indiceMes(hojeIso);
  return {
    pct: meta > 0 ? (valor / meta) * 100 : 0,
    falta: falta / 100,
    porMes: meses > 0 && falta > 0 ? Math.round(falta / meses) / 100 : null,
  };
};

export const historico = (movs: Movimento[], pontos: PontoValor[]): ItemHistorico[] => {
  const itens: (ItemHistorico & { hora: number })[] = [
    ...movs.map((m) => ({ chave: `m:${m.id}`, data: m.date, tipo: m.kind, valor: Number(m.amount || 0), pendente: !m.consolidated, mov: m, ponto: null, hora: instante(m.consolidado_em) })),
    ...pontos.map((p) => ({ chave: `p:${p.id}`, data: p.valor_em, tipo: "ponto" as const, valor: Number(p.valor || 0), pendente: false, mov: null, ponto: p, hora: instante(p.updated_at) })),
  ];
  return itens
    .sort((a, b) => b.data.localeCompare(a.data) || b.hora - a.hora)
    .map((i) => ({ chave: i.chave, data: i.data, tipo: i.tipo, valor: i.valor, pendente: i.pendente, mov: i.mov, ponto: i.ponto }));
};
