// Regras da Agenda de pagamentos (sem React e sem banco).
// Desenho: docs/superpowers/specs/2026-12-21-flow-financas-agenda-design.md ("Regras da tela").
// Junta o que vence: compromissos, transações pendentes sem cartão, parcelas de dívida (lib/dividas.ts) e faturas
// (lib/faturas.ts). Somas em centavos; datas em ISO (AAAA-MM-DD), no dia local.
import { proximaParcela, restante, somarMeses, vencimentoParcela, type Divida } from "@/modules/financas/lib/dividas";
import type { Fatura } from "@/modules/financas/lib/faturas";

export type Recorrencia = "once" | "weekly" | "monthly" | "yearly";

export type Compromisso = {
  id: string;
  description: string;
  amount: number;
  due_date: string;
  type: "payable" | "receivable";
  recurrence: Recorrencia;
  recurrence_day: number | null;
  category_id: string | null;
  is_paid: boolean;
  paid_at: string | null;
  paid_amount: number | null;
  transaction_id: string | null;
  /** Conta da transação do pagamento (lida à parte), para o "Desfazer". */
  conta_id: string | null;
};

export type TransacaoPendente = {
  id: string;
  description: string | null;
  amount: number;
  date: string;
  type: string;
  transfer_direction: string | null;
  investment_id: string | null;
  account_id: string | null;
  repasse_id: string | null;
};

export type CartaoAgenda = { id: string; name: string; faturas: Fatura[] };

export type DadosAgenda = {
  compromissos: Compromisso[];
  transacoes: TransacaoPendente[];
  dividas: Divida[];
  cartoes: CartaoAgenda[];
  contas: { id: string; name: string }[];
  categorias: { id: string; name: string; type: string | null }[];
};

export type Origem = "compromisso" | "transacao" | "aporte" | "parcela" | "fatura" | "fechamento";

export type Acao =
  | "pagar_compromisso"
  | "desfazer_compromisso"
  | "pagar_transacao"
  | "confirmar_aporte"
  | "pagar_parcela"
  | "ver_divida"
  | "pagar_fatura"
  | "ver_fatura"
  | null;

export type ItemAgenda = {
  chave: string;
  origem: Origem;
  nome: string;
  detalhe: string;
  valor: number;
  data: string;
  sentido: "pagar" | "receber";
  pago: boolean;
  acao: Acao;
  compromisso?: Compromisso;
  transacao?: TransacaoPendente;
  divida?: Divida;
  fatura?: Fatura;
  cartao?: { id: string; name: string };
};

export type Mes = { inicio: string; fim: string };

const cent = (v: number) => Math.round(v * 100);
const reais = (c: number) => c / 100;
const soma = (itens: ItemAgenda[]) => reais(itens.reduce((s, i) => s + cent(i.valor), 0));

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (a: number, m: number, d: number) => `${String(a).padStart(4, "0")}-${pad(m)}-${pad(d)}`;
const partes = (data: string) => {
  const [a, m, d] = data.slice(0, 10).split("-").map(Number);
  return { a, m, d };
};
const ultimoDia = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate();

export const somarDias = (data: string, n: number) => {
  const { a, m, d } = partes(data);
  const x = new Date(Date.UTC(a, m - 1, d + n));
  return iso(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate());
};

const diaDaSemana = (data: string) => {
  const { a, m, d } = partes(data);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
};

export const diasEntre = (de: string, ate: string) => {
  const x = partes(de);
  const y = partes(ate);
  return Math.round((Date.UTC(y.a, y.m - 1, y.d) - Date.UTC(x.a, x.m - 1, x.d)) / 86_400_000);
};

export const mesDe = (data: string): Mes => {
  const { a, m } = partes(data);
  return { inicio: iso(a, m, 1), fim: iso(a, m, ultimoDia(a, m)) };
};

const doFusoDeSaoPaulo = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });

/** O dia, em São Paulo, de um instante gravado (o `paid_at` é guardado ao meio-dia de lá). */
export const diaEmSaoPaulo = (instante: string) => doFusoDeSaoPaulo.format(new Date(instante));

/** Como a função `schedule_next_due` do banco: semana +7; mês/ano no dia da repetição, limitado ao fim do mês. */
export const proximoVencimento = (c: Pick<Compromisso, "due_date" | "recurrence" | "recurrence_day">): string | null => {
  if (c.recurrence === "weekly") return somarDias(c.due_date, 7);
  const meses = c.recurrence === "monthly" ? 1 : c.recurrence === "yearly" ? 12 : 0;
  if (meses === 0) return null;
  const { a, m } = partes(somarMeses(`${c.due_date.slice(0, 8)}01`, meses));
  return iso(a, m, Math.min(c.recurrence_day ?? partes(c.due_date).d, ultimoDia(a, m)));
};

export const ROTULO_RECORRENCIA: Record<Recorrencia, string> = {
  once: "uma vez",
  weekly: "toda semana",
  monthly: "todo mês",
  yearly: "todo ano",
};

const parcelada = (d: Divida) => d.has_installments && (d.total_installments ?? 0) > 0 && (d.installment_amount ?? 0) > 0;

const itensDeCompromisso = (c: Compromisso, dados: DadosAgenda): ItemAgenda => {
  const categoria = dados.categorias.find((x) => x.id === c.category_id)?.name ?? null;
  const repete = c.recurrence === "once" ? null : ROTULO_RECORRENCIA[c.recurrence];
  return {
    chave: `c:${c.id}`,
    origem: "compromisso",
    nome: c.description,
    detalhe: ["compromisso", repete, categoria].filter(Boolean).join(" · "),
    valor: c.is_paid ? (c.paid_amount ?? c.amount) : c.amount,
    data: c.due_date,
    sentido: c.type === "receivable" ? "receber" : "pagar",
    pago: c.is_paid,
    acao: c.is_paid ? "desfazer_compromisso" : "pagar_compromisso",
    compromisso: c,
  };
};

const itemDeTransacao = (t: TransacaoPendente, dados: DadosAgenda): ItemAgenda | null => {
  const conta = dados.contas.find((x) => x.id === t.account_id)?.name ?? null;
  if (t.type === "transfer") {
    // Só o aporte agendado: a transferência entre contas é neutra (como na projeção da Visão geral).
    if (!t.investment_id || t.transfer_direction !== "out") return null;
    return {
      chave: `t:${t.id}`,
      origem: "aporte",
      nome: t.description || "Aporte",
      detalhe: "aporte agendado",
      valor: t.amount,
      data: t.date,
      sentido: "pagar",
      pago: false,
      acao: "confirmar_aporte",
      transacao: t,
    };
  }
  if (t.type !== "income" && t.type !== "expense") return null;
  const entra = t.type === "income";
  return {
    chave: `t:${t.id}`,
    origem: "transacao",
    nome: t.description || (entra ? "Receita" : "Despesa"),
    detalhe: ["transação", entra ? "a receber" : null, conta].filter(Boolean).join(" · "),
    valor: t.amount,
    data: t.date,
    sentido: entra ? "receber" : "pagar",
    pago: false,
    acao: "pagar_transacao",
    transacao: t,
  };
};

const itensDeDivida = (d: Divida): ItemAgenda[] => {
  if (d.status !== "active") return [];
  const sentido = d.direction === "they_owe" ? "receber" : "pagar";
  const proxima = proximaParcela(d);
  const itens: ItemAgenda[] = [];
  if (parcelada(d)) {
    const n = d.total_installments ?? 0;
    const pagas = d.installments_paid ?? 0;
    for (let k = 1; k <= n; k++) {
      const paga = k <= pagas;
      const eProxima = proxima?.numero === k;
      itens.push({
        chave: `p:${d.id}:${k}`,
        origem: "parcela",
        nome: d.name,
        detalhe: `parcela ${k}/${n}`,
        valor: eProxima ? proxima.valor : (d.installment_amount ?? 0),
        data: vencimentoParcela(d, k),
        sentido,
        pago: paga,
        acao: paga ? null : eProxima ? "pagar_parcela" : "ver_divida",
        divida: d,
      });
    }
  }
  if (proxima && proxima.numero === null && proxima.vence && restante(d) > 0) {
    itens.push({
      chave: `p:${d.id}:resto`,
      origem: "parcela",
      nome: d.name,
      detalhe: "dívida",
      valor: proxima.valor,
      data: proxima.vence,
      sentido,
      pago: false,
      acao: "pagar_parcela",
      divida: d,
    });
  }
  return itens;
};

const itensDeCartao = (c: CartaoAgenda): ItemAgenda[] => {
  const cartao = { id: c.id, name: c.name };
  const itens: ItemAgenda[] = [];
  for (const f of c.faturas) {
    const paga = f.situacao === "paga";
    const valor = paga ? f.total : f.pendente;
    if (valor > 0 || paga) {
      itens.push({
        chave: `f:${c.id}:${f.fechamento}`,
        origem: "fatura",
        nome: `Fatura do ${c.name}`,
        detalhe: paga ? "fatura paga" : f.situacao === "aberta" || f.situacao === "proxima" ? "fatura aberta" : "fatura fechada",
        valor,
        data: f.vencimento,
        sentido: "pagar",
        pago: paga,
        acao: paga ? null : f.situacao === "a_pagar" || f.situacao === "vencida" ? "pagar_fatura" : "ver_fatura",
        fatura: f,
        cartao,
      });
    }
    if ((f.situacao === "aberta" || f.situacao === "proxima") && f.total > 0) {
      itens.push({
        chave: `x:${c.id}:${f.fechamento}`,
        origem: "fechamento",
        nome: `Fecha a fatura do ${c.name}`,
        detalhe: "fechamento da fatura",
        valor: f.total,
        data: f.fechamento,
        sentido: "pagar",
        pago: false,
        acao: "ver_fatura",
        fatura: f,
        cartao,
      });
    }
  }
  return itens;
};

const noMes = (data: string, mes: Mes) => data >= mes.inicio && data <= mes.fim;
const porData = (a: ItemAgenda, b: ItemAgenda) => a.data.localeCompare(b.data) || a.nome.localeCompare(b.nome, "pt-BR");

/** O que cai no mês visto (pago ou não), mais o não pago de antes de hoje e o dos próximos 7 dias, de qualquer mês. */
export const montarItens = (dados: DadosAgenda, hojeIso: string, mes: Mes): ItemAgenda[] => {
  const ate = somarDias(hojeIso, 7);
  const todos = [
    ...dados.compromissos.map((c) => itensDeCompromisso(c, dados)),
    ...dados.transacoes.map((t) => itemDeTransacao(t, dados)).filter((i): i is ItemAgenda => i !== null),
    ...dados.dividas.flatMap(itensDeDivida),
    ...dados.cartoes.flatMap(itensDeCartao),
  ];
  const vistos = new Set<string>();
  return todos
    .filter((i) => {
      if (vistos.has(i.chave)) return false;
      vistos.add(i.chave);
      if (noMes(i.data, mes)) return true;
      if (i.origem === "fechamento") return i.data >= hojeIso && i.data <= ate;
      return !i.pago && i.data <= ate;
    })
    .sort(porData);
};

export const atrasado = (item: ItemAgenda, hojeIso: string) => !item.pago && item.origem !== "fechamento" && item.data < hojeIso;

const contaNoResumo = (i: ItemAgenda) => i.origem !== "fechamento";

export const resumoDoMes = (itens: ItemAgenda[], hojeIso: string, mes: Mes) => {
  const doMes = itens.filter((i) => noMes(i.data, mes) && contaNoResumo(i));
  const aPagar = doMes.filter((i) => i.sentido === "pagar" && !i.pago);
  const aReceber = doMes.filter((i) => i.sentido === "receber" && !i.pago);
  const atrasados = itens.filter((i) => i.sentido === "pagar" && atrasado(i, hojeIso));
  const ate = somarDias(hojeIso, 7);
  const proximos = itens.filter((i) => i.sentido === "pagar" && !i.pago && contaNoResumo(i) && i.data >= hojeIso && i.data <= ate);
  const maisAntigo = atrasados.reduce<string | null>((min, i) => (min === null || i.data < min ? i.data : min), null);
  return {
    aPagar: soma(aPagar),
    aPagarQtd: aPagar.length,
    jaPago: soma(doMes.filter((i) => i.sentido === "pagar" && i.pago)),
    aReceber: soma(aReceber),
    aReceberQtd: aReceber.length,
    jaRecebido: soma(doMes.filter((i) => i.sentido === "receber" && i.pago)),
    atrasados: { valor: soma(atrasados), qtd: atrasados.length, diasMaisAntigo: maisAntigo ? diasEntre(maisAntigo, hojeIso) : 0 },
    proximos7: { valor: soma(proximos), qtd: proximos.length, ate },
  };
};

export type GruposDaLista = Record<"atrasados" | "hoje" | "proximos7" | "depois" | "pagos", ItemAgenda[]>;

/** Atrasados de todos os meses; Hoje, Próximos 7 dias, Depois e Pagos só do mês visto. */
export const gruposDaLista = (itens: ItemAgenda[], hojeIso: string, mes: Mes): GruposDaLista => {
  const ate = somarDias(hojeIso, 7);
  const grupos: GruposDaLista = { atrasados: [], hoje: [], proximos7: [], depois: [], pagos: [] };
  for (const i of itens) {
    if (atrasado(i, hojeIso)) grupos.atrasados.push(i);
    else if (!noMes(i.data, mes)) continue;
    else if (i.pago) grupos.pagos.push(i);
    else if (i.data === hojeIso) grupos.hoje.push(i);
    else if (i.data > hojeIso && i.data <= ate) grupos.proximos7.push(i);
    else if (i.data > ate) grupos.depois.push(i);
  }
  return grupos;
};

export const itensDoDia = (itens: ItemAgenda[], dia: string) => itens.filter((i) => i.data === dia);

/** As semanas do calendário, de domingo a sábado, cobrindo o mês inteiro. */
export const semanasDoMes = (mes: Mes): { dia: string; doMes: boolean }[][] => {
  const comeco = somarDias(mes.inicio, -diaDaSemana(mes.inicio));
  const fim = somarDias(mes.fim, 6 - diaDaSemana(mes.fim));
  const semanas: { dia: string; doMes: boolean }[][] = [];
  for (let dia = comeco; dia <= fim; dia = somarDias(dia, 1)) {
    if (semanas.length === 0 || semanas.at(-1)!.length === 7) semanas.push([]);
    semanas.at(-1)!.push({ dia, doMes: noMes(dia, mes) });
  }
  return semanas;
};
