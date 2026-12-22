import { diasEntre, proximaParcela, restante, vencimentoParcela, type Divida } from "@/modules/financas/lib/dividas";

// As contas da tela Ferramentas (sem React e sem banco): à vista ou parcelado, quitar ou investir e quanto vai render.
// Desenho: docs/superpowers/specs/2026-12-22-flow-financas-ferramentas-design.md ("Regras").
// Todo valor em dinheiro sai arredondado em centavos, e as diferenças saem dos valores já arredondados (os números da
// tela batem entre si). Taxas em fração (0,0189 = 1,89%).

export type Pagamento = { valor: number; meses: number };

const cent = (v: number) => Math.round(v * 100);
const reais = (c: number) => c / 100;
const arred = (v: number) => reais(cent(v));
const EMPATE = 100; // R$ 1,00 em centavos
const DIAS_NO_ANO = 365;
const mesesAte = (dias: number) => (Math.max(0, dias) * 12) / DIAS_NO_ANO;

/** "12", "10,5" ou "10.5" → número de 0 a 100; o resto (vazio, pela metade, fora da faixa) → null. */
export const lerTaxa = (texto: string): number | null => {
  const t = texto.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return n >= 0 && n <= 100 ? n : null;
};

/** % ao ano → a taxa mensal equivalente (composta), em fração. */
export const taxaMensal = (anoPct: number) => Math.pow(1 + anoPct / 100, 1 / 12) - 1;

const presente = (ps: Pagamento[], juro: number) => ps.reduce((s, p) => s + p.valor / Math.pow(1 + juro, p.meses), 0);

/** Quanto valem hoje os pagamentos, descontados a um juro mensal. */
export const valorPresente = (ps: Pagamento[], juroMensal: number) => arred(presente(ps, juroMensal));

/** O juro mensal que faz os pagamentos valerem `alvo` hoje (bisseção de 0 a 100% ao mês). Sem desconto, ou quando nem
 * 100% ao mês fecha (dívida vencida com desconto, por exemplo), null. */
export const taxaQueIguala = (alvo: number, ps: Pagamento[]): number | null => {
  const soma = ps.reduce((s, p) => s + cent(p.valor), 0);
  if (!(alvo > 0) || ps.length === 0 || cent(alvo) >= soma) return null;
  let baixo = 0;
  let alto = 1;
  if (presente(ps, alto) > alvo) return null;
  for (let i = 0; i < 100; i++) {
    const meio = (baixo + alto) / 2;
    if (presente(ps, meio) > alvo) baixo = meio;
    else alto = meio;
  }
  return (baixo + alto) / 2;
};

const resposta = <A extends string, B extends string>(diferencaCent: number, positiva: A, negativa: B): A | B | "empate" =>
  Math.abs(diferencaCent) < EMPATE ? "empate" : diferencaCent > 0 ? positiva : negativa;

// ---- À vista ou parcelado ----

export type ResultadoAVista = {
  totalPapel: number;
  valorHoje: number;
  /** Fração; null quando o à vista não é menor que o total. */
  descontoOferecido: number | null;
  descontoEmpata: number;
  /** valorHoje − aVista */
  diferenca: number;
  resposta: "avista" | "parcelar" | "empate";
};

export const aVistaOuParcelado = (
  e: { parcelas: number; valorParcela: number; aVista: number; primeira: "mes" | "hoje" },
  anoPct: number,
): ResultadoAVista | null => {
  if (!Number.isInteger(e.parcelas) || e.parcelas < 1 || e.parcelas > 120) return null;
  if (!(e.valorParcela > 0) || !(e.aVista > 0)) return null;
  const inicio = e.primeira === "hoje" ? 0 : 1;
  const ps = Array.from({ length: e.parcelas }, (_, i) => ({ valor: e.valorParcela, meses: inicio + i }));
  const total = cent(e.valorParcela) * e.parcelas;
  const hoje = cent(presente(ps, taxaMensal(anoPct)));
  const diferenca = hoje - cent(e.aVista);
  return {
    totalPapel: reais(total),
    valorHoje: reais(hoje),
    descontoOferecido: cent(e.aVista) < total ? 1 - cent(e.aVista) / total : null,
    descontoEmpata: Math.max(0, 1 - hoje / total),
    diferenca: reais(diferenca),
    resposta: resposta(diferenca, "avista", "parcelar"),
  };
};

// ---- Quitar ou investir ----

const parcelada = (d: Divida) => d.has_installments && (d.total_installments ?? 0) > 0 && (d.installment_amount ?? 0) > 0;

/** As dívidas que dá para comparar: as que eu devo, ativas, com restante e com prazo; pelo próximo vencimento. */
export const dividasParaQuitar = (ds: Divida[], hojeIso: string): Divida[] => {
  void hojeIso;
  const vence = (d: Divida) => proximaParcela(d)?.vence ?? d.due_date ?? "9999-12-31";
  return ds
    .filter((d) => d.direction === "i_owe" && d.status === "active" && restante(d) > 0 && (parcelada(d) || d.due_date !== null))
    .sort((a, b) => vence(a).localeCompare(vence(b)));
};

/** O que falta pagar: as parcelas em aberto (a última fica no que sobra do restante) ou o pagamento único. */
export const pagamentosDaDivida = (d: Divida, hojeIso: string): Pagamento[] => {
  let falta = cent(restante(d));
  if (falta <= 0) return [];
  if (parcelada(d)) {
    const total = d.total_installments ?? 0;
    const parcela = cent(d.installment_amount ?? 0);
    const ps: Pagamento[] = [];
    for (let k = (d.installments_paid ?? 0) + 1; k <= total && falta > 0; k++) {
      const valor = k === total ? falta : Math.min(parcela, falta);
      falta -= valor;
      ps.push({ valor: reais(valor), meses: mesesAte(diasEntre(hojeIso, vencimentoParcela(d, k))) });
    }
    return ps;
  }
  if (!d.due_date) return [];
  return [{ valor: reais(falta), meses: mesesAte(diasEntre(hojeIso, d.due_date)) }];
};

/** Uma dívida digitada: a primeira parcela daqui a 1 mês e as outras mês a mês. */
export const pagamentosDigitados = (parcela: number, faltam: number): Pagamento[] => {
  if (!(parcela > 0) || !Number.isInteger(faltam) || faltam < 1 || faltam > 360) return [];
  return Array.from({ length: faltam }, (_, i) => ({ valor: parcela, meses: i + 1 }));
};

/** Os juros digitados na dívida, ao mês (o anual vira o mensal equivalente); sem taxa ao mês ou ao ano, null. */
export const juroDigitado = (d: Divida): number | null => {
  const taxa = d.interest_rate ?? 0;
  if (!d.has_interest || !(taxa > 0)) return null;
  if (d.interest_type === "monthly") return taxa / 100;
  return d.interest_type === "yearly" ? taxaMensal(taxa) : null;
};

/** Os juros da dívida, ao mês e compostos. Parcelada: o digitado (o app calcula pela Price); senão, o que sai do
 * principal e dos pagamentos desde o começo. Pagamento único: primeiro o que sai do principal e do total, porque o app
 * cobra juros simples nele. Sem juros, 0; com juros que não dá para saber, null (o valor para quitar vira
 * obrigatório). */
export const juroDaDivida = (d: Divida): number | null => {
  const digitado = juroDigitado(d);
  if (digitado !== null && parcelada(d)) return digitado;

  const principal = cent(d.original_amount) + cent(d.iof_amount ?? 0);
  const total = cent(d.total_with_interest ?? d.original_amount);
  // Sem juros, as parcelas arredondadas podem passar do principal em até um centavo cada.
  if (!d.has_interest && total - principal <= (d.total_installments ?? 0)) return 0;
  if (total > principal) {
    const desdeOComeco = (vence: string) => mesesAte(diasEntre(d.start_date, vence));
    const ps: Pagamento[] = parcelada(d)
      ? Array.from({ length: d.total_installments ?? 0 }, (_, i) => ({ valor: d.installment_amount ?? 0, meses: desdeOComeco(vencimentoParcela(d, i + 1)) }))
      : d.due_date
        ? [{ valor: reais(total), meses: desdeOComeco(d.due_date) }]
        : [];
    if (ps.some((p) => p.meses > 0)) return taxaQueIguala(reais(principal), ps) ?? digitado;
  }
  return digitado;
};

export type ResultadoQuitar = {
  quitarHoje: number;
  manterHoje: number;
  manterPapel: number;
  /** manterHoje − quitarHoje */
  diferenca: number;
  resposta: "quitar" | "manter" | "empate";
  /** Quitar custa menos que o que falta pagar. */
  desconto: boolean;
  /** O juro que esse desconto representa; null sem desconto ou quando nenhuma taxa fecha (dívida vencida). */
  juroQuitar: number | null;
  juroSeu: number;
};

export const quitarOuInvestir = (ps: Pagamento[], quitarHoje: number, anoPct: number): ResultadoQuitar | null => {
  if (ps.length === 0 || !(quitarHoje > 0)) return null;
  const juroSeu = taxaMensal(anoPct);
  const manter = cent(presente(ps, juroSeu));
  const papel = ps.reduce((s, p) => s + cent(p.valor), 0);
  const diferenca = manter - cent(quitarHoje);
  return {
    quitarHoje: arred(quitarHoje),
    manterHoje: reais(manter),
    manterPapel: reais(papel),
    diferenca: reais(diferenca),
    resposta: resposta(diferenca, "quitar", "manter"),
    desconto: cent(quitarHoje) < papel,
    juroQuitar: taxaQueIguala(quitarHoje, ps),
    juroSeu,
  };
};

// ---- Quanto vai render ----

export type ResultadoRender = {
  meses: number;
  final: number;
  seu: number;
  rendimento: number;
  /** Um ponto por ano; o ano 0 é hoje. */
  porAno: { ano: number; valor: number; posto: number }[];
  meta: { situacao: "ja" | "noPrazo" | "depois" | "nunca"; mes: number | null } | null;
  marcos: { anos: number; valor: number }[];
};

const LIMITE_DA_META = 100 * 12;

export const quantoVaiRender = (
  e: { hoje: number; porMes: number; anos: number; meta: number | null },
  anoPct: number,
): ResultadoRender | null => {
  if (!Number.isInteger(e.anos) || e.anos < 1 || e.anos > 50) return null;
  if (!(e.hoje >= 0) || !(e.porMes >= 0)) return null;
  const r = taxaMensal(anoPct);
  const meses = e.anos * 12;
  const meta = e.meta !== null && e.meta > 0 ? e.meta : null;

  let valor = e.hoje;
  let mesDaMeta: number | null = meta !== null && e.hoje >= meta ? 0 : null;
  const porAno = [{ ano: 0, valor: arred(e.hoje), posto: arred(e.hoje) }];
  for (let t = 1; t <= Math.max(meses, meta !== null && mesDaMeta === null ? LIMITE_DA_META : 0); t++) {
    valor = valor * (1 + r) + e.porMes;
    if (meta !== null && mesDaMeta === null && valor >= meta) mesDaMeta = t;
    if (t <= meses && t % 12 === 0) porAno.push({ ano: t / 12, valor: arred(valor), posto: arred(e.hoje + e.porMes * t) });
    if (t >= meses && (meta === null || mesDaMeta !== null)) break;
  }

  const final = porAno[e.anos].valor;
  const seu = porAno[e.anos].posto;
  const anosDosMarcos = [...new Set([1, Math.round(e.anos / 2), e.anos])];
  return {
    meses,
    final,
    seu,
    rendimento: reais(cent(final) - cent(seu)),
    porAno,
    meta:
      meta === null
        ? null
        : mesDaMeta === null
          ? { situacao: "nunca", mes: null }
          : { situacao: mesDaMeta === 0 ? "ja" : mesDaMeta <= meses ? "noPrazo" : "depois", mes: mesDaMeta },
    marcos: anosDosMarcos.map((anos) => ({ anos, valor: porAno[anos].valor })),
  };
};
