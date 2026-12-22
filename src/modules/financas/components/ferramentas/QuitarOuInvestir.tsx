import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { CampoDinheiro } from "@/modules/financas/components/investimentos/campos";
import { digitosDoValor, valorDe } from "@/modules/financas/components/investimentos/dinheiro";
import { campo, dica, rotulo } from "@/modules/financas/components/transacoes/formulario";
import { restante, type Divida } from "@/modules/financas/lib/dividas";
import {
  dividasParaQuitar,
  juroDaDivida,
  juroDigitado,
  lerTaxa,
  pagamentosDaDivida,
  pagamentosDigitados,
  quitarOuInvestir,
  valorPresente,
} from "@/modules/financas/lib/ferramentas";

import { Barras } from "./Barras";
import { AVISO_DA_TAXA, brl, dataCompleta, numeroTaxa, pct } from "./formato";
import { CampoNumero, Decisao, Falta, Nota, Painel, Quadro } from "./Painel";

// Quitar ou investir: o valor para quitar hoje contra manter as parcelas e deixar o dinheiro rendendo.

const OUTRA = "outra";

type QuitarOuInvestirProps = {
  anoPct: number | null;
  dividas: Divida[];
  hojeIso: string;
  /** As dívidas não puderam ser lidas: não dá para dizer que não há nenhuma. */
  semLeitura?: boolean;
};

const textoDoJuro = (juro: number | null) => (juro === null ? "não informados" : juro === 0 ? "sem juros" : `${pct(juro, 2)} ao mês`);

const Fato = ({ rotulo: r, children }: { rotulo: string; children: ReactNode }) => (
  <li className="flex items-center justify-between gap-3 border-b border-white/6 px-3.5 py-2.5 text-[13px] last:border-b-0">
    <span className="text-muted-foreground">{r}</span>
    <span className="text-right tabular-nums text-foreground">{children}</span>
  </li>
);

export const QuitarOuInvestir = ({ anoPct, dividas, hojeIso, semLeitura = false }: QuitarOuInvestirProps) => {
  const lista = useMemo(() => dividasParaQuitar(dividas, hojeIso), [dividas, hojeIso]);
  const [escolhida, setEscolha] = useState<string>(() => lista[0]?.id ?? OUTRA);
  // Uma dívida que sumiu da lista (quitada em outra tela) volta para a primeira.
  const escolha = escolhida === OUTRA || lista.some((d) => d.id === escolhida) ? escolhida : (lista[0]?.id ?? OUTRA);
  const [digitosQuitar, setDigitosQuitar] = useState("");
  const [editado, setEditado] = useState(false);
  const [digitosParcela, setDigitosParcela] = useState("");
  const [faltam, setFaltam] = useState("");
  const [juros, setJuros] = useState("");

  const divida = lista.find((d) => d.id === escolha) ?? null;
  const pagamentos = divida ? pagamentosDaDivida(divida, hojeIso) : pagamentosDigitados(valorDe(digitosParcela), faltam === "" ? 0 : Number(faltam));
  const jurosDigitados = lerTaxa(juros);
  const juro = divida ? juroDaDivida(divida) : jurosDigitados === null ? null : jurosDigitados / 100;
  // No pagamento único o app cobra juros simples: a taxa da conta (composta) sai diferente da que está na dívida.
  const digitadoNaDivida = divida ? juroDigitado(divida) : null;
  const simples = divida && !divida.has_installments && juro !== null && digitadoNaDivida !== null && pct(digitadoNaDivida, 2) !== pct(juro, 2);
  const estimativa = juro !== null && pagamentos.length > 0 ? valorPresente(pagamentos, juro) : null;
  const quitar = editado ? valorDe(digitosQuitar) : (estimativa ?? 0);

  const trocar = (id: string) => {
    setEscolha(id);
    setEditado(false);
    setDigitosQuitar("");
  };

  const entradas = (
    <>
      <div className="space-y-1.75">
        <label htmlFor="ferramentas-divida" className={rotulo}>
          Qual
        </label>
        <Select value={escolha} onValueChange={trocar}>
          <SelectTrigger id="ferramentas-divida" aria-label="Qual dívida" className={campo}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {lista.map((d) => (
              <SelectItem key={d.id} value={d.id}>
                {d.name}
              </SelectItem>
            ))}
            <SelectItem value={OUTRA}>Outra (digitar os números)</SelectItem>
          </SelectContent>
        </Select>
        <p className={dica}>
          {lista.length > 0
            ? "das suas dívidas em aberto, ou “Outra” para digitar os números"
            : semLeitura
              ? "Digite os números da dívida."
              : "Você não tem dívidas em aberto com parcelas ou vencimento. Digite os números de uma."}
        </p>
      </div>

      {divida ? (
        <div className="space-y-1.75">
          <ul aria-label="A dívida" className="rounded-lg border border-white/6 bg-white/3">
            {divida.has_installments && (divida.total_installments ?? 0) > 0 ? (
              <>
                <Fato rotulo="Parcela">{brl(divida.installment_amount ?? 0)}</Fato>
                <Fato rotulo="Faltam">{`${pagamentos.length} de ${divida.total_installments ?? pagamentos.length} · ${brl(restante(divida))}`}</Fato>
              </>
            ) : (
              <Fato rotulo="Pagamento único">{`${brl(restante(divida))}${divida.due_date ? ` · vence ${dataCompleta(divida.due_date)}` : ""}`}</Fato>
            )}
            <Fato rotulo="Juros da dívida">{textoDoJuro(juro)}</Fato>
          </ul>
          {simples && (
            <p className={dica}>
              {`São os ${numeroTaxa(divida.interest_rate ?? 0)}% ao ${divida.interest_type === "yearly" ? "ano" : "mês"} da dívida, que são juros simples, na taxa composta que dá o mesmo total.`}
            </p>
          )}
        </div>
      ) : (
        <>
          <CampoDinheiro id="ferramentas-outra-parcela" rotulo="Parcela" digitos={digitosParcela} onChange={setDigitosParcela} placeholder="R$ 0,00" />
          <CampoNumero id="ferramentas-outra-faltam" rotulo="Quantas faltam" valor={faltam} onChange={setFaltam} ajuda="a primeira daqui a 1 mês, as outras mês a mês" />
          <CampoNumero
            id="ferramentas-outra-juros"
            rotulo="Juros ao mês"
            valor={juros}
            onChange={(v) => {
              setJuros(v);
              // O valor que o credor passou fica; só o campo apagado volta a acompanhar a estimativa.
              if (digitosQuitar === "") setEditado(false);
            }}
            decimal
            sufixo="%"
            ajuda="opcional"
          />
        </>
      )}

      <div className="space-y-1.75">
        <CampoDinheiro
          id="ferramentas-quitar"
          rotulo="Para quitar hoje"
          digitos={editado ? digitosQuitar : estimativa !== null ? digitosDoValor(estimativa) : ""}
          onChange={(d) => {
            setDigitosQuitar(d);
            setEditado(true);
          }}
          placeholder="R$ 0,00"
        />
        {editado && estimativa !== null ? (
          <button type="button" onClick={() => setEditado(false)} className={cn(dica, "underline-offset-2 hover:text-foreground hover:underline")}>
            {`Voltar à estimativa (${brl(estimativa)})`}
          </button>
        ) : (
          !editado && (
            <p className={dica}>
              {estimativa !== null && juro === 0
                ? "Sem juros, quitar hoje custa o que falta. Se o credor der desconto, troque aqui."
                : estimativa !== null
                  ? "Estimado pelos juros da dívida. Peça ao credor o valor exato e troque aqui."
                  : divida
                    ? "Pergunte ao credor quanto fica para quitar hoje e digite aqui."
                    : "Com os juros, a tela estima; ou digite o valor que o credor passar."}
            </p>
          )
        )}
      </div>

      {divida && (
        <Link to={`/debts/${divida.id}`} className="text-[12.5px] text-muted-foreground hover:text-foreground">
          Ver a dívida →
        </Link>
      )}
    </>
  );

  const r = anoPct === null ? null : quitarOuInvestir(pagamentos, quitar, anoPct);
  let resposta;
  if (anoPct === null) resposta = <Falta>{AVISO_DA_TAXA}</Falta>;
  else if (pagamentos.length === 0) resposta = <Falta>Preencha a parcela e quantas faltam (de 1 a 360).</Falta>;
  else if (!r)
    resposta = <Falta>{divida ? "Digite o valor para quitar hoje." : "Digite os juros da dívida ou o valor para quitar hoje."}</Falta>;
  else {
    const n = pagamentos.length;
    resposta = (
      <>
        {r.resposta === "empate" ? (
          <Decisao rotulo="A resposta" texto="Dá no mesmo" apagada>
            {`A diferença é de ${brl(Math.abs(r.diferenca))} em dinheiro de hoje.`}
          </Decisao>
        ) : (
          <Decisao rotulo="Sai mais barato" texto={r.resposta === "quitar" ? "Quitar agora" : "Manter as parcelas"}>
            {r.resposta === "quitar" ? "Você economiza " : "Você ganha "}
            <span className="tabular-nums text-success">{brl(Math.abs(r.diferenca))}</span>
            {r.resposta === "quitar" ? " em dinheiro de hoje" : " deixando o dinheiro rendendo"}
          </Decisao>
        )}
        {!r.desconto ? (
          <Quadro>Quitar hoje não dá desconto: o valor para quitar não é menor que o que falta pagar.</Quadro>
        ) : r.juroQuitar === null ? (
          <Quadro>{`Quitar hoje dá ${brl(r.manterPapel - r.quitarHoje)} de desconto sobre o que falta pagar.`}</Quadro>
        ) : (
          <Barras
            rotulo="Taxas"
            linhas={[
              { rotulo: "A dívida cobra", valor: r.juroQuitar, classeBarra: "bg-destructive", textoValor: `${pct(r.juroQuitar, 2)} ao mês` },
              { rotulo: "Seu dinheiro rende", valor: r.juroSeu, classeBarra: "bg-data", textoValor: `${pct(r.juroSeu, 2)} ao mês` },
            ]}
          />
        )}
        <div className="h-px bg-white/6" />
        <Barras
          rotulo="Comparação"
          linhas={[
            { rotulo: "Quitar hoje", valor: r.quitarHoje, classeBarra: "bg-data" },
            { rotulo: "Manter as parcelas, em dinheiro de hoje", valor: r.manterHoje, classeBarra: "bg-data/45" },
            { rotulo: "Manter as parcelas, no papel", valor: r.manterPapel, classeBarra: "bg-white/20", apagada: true },
          ]}
        />
        <Nota>
          {`Enquanto a dívida cobrar mais do que o seu dinheiro rende, quitar sai mais barato. “Em dinheiro de hoje” é quanto você precisaria guardar agora, rendendo ${numeroTaxa(anoPct)}% ao ano, para pagar ${n === 1 ? "o que falta" : `as ${n} parcelas`}.`}
        </Nota>
      </>
    );
  }

  return <Painel rotulo="Quitar ou investir" titulo="A dívida" entradas={entradas} resposta={resposta} />;
};
