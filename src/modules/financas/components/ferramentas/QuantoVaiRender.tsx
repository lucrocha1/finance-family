import { useState } from "react";

import { CampoDinheiro } from "@/modules/financas/components/investimentos/campos";
import { digitosDoValor, valorDe } from "@/modules/financas/components/investimentos/dinheiro";
import { dica } from "@/modules/financas/components/transacoes/formulario";
import { mesAnoCurto, somarMeses } from "@/modules/financas/lib/dividas";
import { quantoVaiRender } from "@/modules/financas/lib/ferramentas";

import { AVISO_DA_TAXA, brl } from "./formato";
import { CampoNumero, Falta, Nota, Painel, Quadro } from "./Painel";
import { ProjecaoGrafico } from "./ProjecaoGrafico";

// Quanto vai render: o valor de hoje mais um aporte por mês, mês a mês, pela taxa da pessoa.

type QuantoVaiRenderProps = { anoPct: number | null; valorCarteira: number; aporteMedio: number; hojeIso: string };

const reaisInteiros = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const anos = (n: number) => (n === 1 ? "1 ano" : `${n} anos`);
const meses = (n: number) => (n === 1 ? "1 mês" : `${n} meses`);
/** 97 → "8 anos e 1 mês". */
const tempo = (t: number) => {
  const a = Math.floor(t / 12);
  const m = t % 12;
  return a === 0 ? meses(m) : m === 0 ? anos(a) : `${anos(a)} e ${meses(m)}`;
};

export const QuantoVaiRender = ({ anoPct, valorCarteira, aporteMedio, hojeIso }: QuantoVaiRenderProps) => {
  const [digitosHoje, setDigitosHoje] = useState(valorCarteira > 0 ? digitosDoValor(valorCarteira) : "");
  const [digitosPorMes, setDigitosPorMes] = useState(aporteMedio > 0 ? digitosDoValor(aporteMedio) : "");
  const [prazo, setPrazo] = useState("10");
  const [digitosMeta, setDigitosMeta] = useState("");

  const n = prazo === "" ? 0 : Number(prazo);
  const meta = digitosMeta ? valorDe(digitosMeta) : null;
  const r = anoPct === null ? null : quantoVaiRender({ hoje: valorDe(digitosHoje), porMes: valorDe(digitosPorMes), anos: n, meta }, anoPct);
  const mesAno = (t: number) => mesAnoCurto(somarMeses(hojeIso, t));
  const anoDeHoje = Number(hojeIso.slice(0, 4));

  const entradas = (
    <>
      <div className="space-y-1.75">
        <CampoDinheiro id="ferramentas-hoje" rotulo="Hoje você tem" digitos={digitosHoje} onChange={setDigitosHoje} placeholder="R$ 0,00" />
        {valorCarteira > 0 && <p className={dica}>sua carteira hoje, em Investimentos</p>}
      </div>
      <div className="space-y-1.75">
        <CampoDinheiro id="ferramentas-por-mes" rotulo="Põe por mês" digitos={digitosPorMes} onChange={setDigitosPorMes} placeholder="R$ 0,00" />
        {aporteMedio > 0 && <p className={dica}>a média do que entrou na carteira nos últimos 6 meses</p>}
      </div>
      <CampoNumero id="ferramentas-prazo" rotulo="Por quanto tempo" valor={prazo} onChange={setPrazo} sufixo="anos" />
      <CampoDinheiro id="ferramentas-meta" rotulo="Meta (opcional)" digitos={digitosMeta} onChange={setDigitosMeta} placeholder="R$ 0,00" />
    </>
  );

  let resposta;
  if (anoPct === null) resposta = <Falta>{AVISO_DA_TAXA}</Falta>;
  else if (!r) resposta = <Falta>Digite por quanto tempo, de 1 a 50 anos.</Falta>;
  else if (r.seu === 0) resposta = <Falta>Digite quanto você tem hoje ou quanto põe por mês.</Falta>;
  else {
    const fim = mesAno(r.meses);
    const textoDaMeta =
      r.meta === null
        ? null
        : r.meta.situacao === "ja"
          ? "Você já tem a meta."
          : r.meta.situacao === "noPrazo"
            ? `Você chega a ${brl(meta ?? 0)} em ${mesAno(r.meta.mes ?? 0)}, daqui a ${tempo(r.meta.mes ?? 0)}.`
            : r.meta.situacao === "depois"
              ? `No prazo não chega: em ${anos(n)} você tem ${brl(r.final)}. Mantendo o plano, chega em ${mesAno(r.meta.mes ?? 0)}.`
              : "Mantendo o plano, não chega à meta.";
    resposta = (
      <>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">{`Em ${anos(n)} · ${fim}`}</p>
          <p className="mt-1.5 text-[26px] font-light tabular-nums tracking-[-0.01em] text-foreground">{brl(r.final)}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            <span className="tabular-nums text-foreground">{brl(r.seu)}</span>
            {" seus + "}
            <span className={r.rendimento > 0 ? "tabular-nums text-success" : "tabular-nums text-foreground"}>{brl(r.rendimento)}</span>
            {" de rendimento"}
          </p>
        </div>
        <ProjecaoGrafico
          pontos={r.porAno.map((p) => ({
            mes: p.ano * 12,
            rotulo: p.ano === 0 ? "hoje" : String(anoDeHoje + p.ano),
            quando: p.ano === 0 ? "Hoje" : mesAno(p.ano * 12),
            valor: p.valor,
            posto: p.posto,
          }))}
          meta={meta}
          mesDaMeta={r.meta?.situacao === "noPrazo" ? r.meta.mes : null}
          descricao={`Projeção ano a ano: em ${anos(n)}, ${brl(r.final)}, dos quais ${brl(r.seu)} são seus.`}
        />
        {textoDaMeta && <Quadro>{textoDaMeta}</Quadro>}
        <ul aria-label="Marcos" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {r.marcos.map((m) => (
            <li key={m.anos} className="rounded-lg border border-white/6 bg-white/3 px-3.5 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">{`Em ${anos(m.anos)}`}</p>
              <p className="mt-1 text-[15px] tabular-nums text-foreground">{reaisInteiros.format(m.valor)}</p>
            </li>
          ))}
        </ul>
        <Nota>Estes valores não descontam a inflação. Para ver em dinheiro de hoje, use a taxa acima da inflação (por exemplo, 6% em vez de 12%).</Nota>
      </>
    );
  }

  return <Painel rotulo="Quanto vai render" titulo="O plano" entradas={entradas} resposta={resposta} />;
};
