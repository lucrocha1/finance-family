import { useState } from "react";

import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { CampoDinheiro } from "@/modules/financas/components/investimentos/campos";
import { digitosDe, mostrarDinheiro, valorDe } from "@/modules/financas/components/investimentos/dinheiro";
import { campo, dica, rotulo } from "@/modules/financas/components/transacoes/formulario";
import { aVistaOuParcelado } from "@/modules/financas/lib/ferramentas";

import { Barras } from "./Barras";
import { AVISO_DA_TAXA, brl, numeroTaxa, pct } from "./formato";
import { Decisao, Falta, Nota, Painel, Quadro } from "./Painel";

// À vista ou parcelado: o valor de hoje das parcelas (o dinheiro não gasto rende) contra o preço à vista.

export const AVistaOuParcelado = ({ anoPct }: { anoPct: number | null }) => {
  const [parcelas, setParcelas] = useState("");
  const [digitosParcela, setDigitosParcela] = useState("");
  const [digitosAVista, setDigitosAVista] = useState("");
  const [primeira, setPrimeira] = useState<"mes" | "hoje">("mes");

  const n = parcelas === "" ? null : Number(parcelas);
  const parcela = valorDe(digitosParcela);
  const aVista = valorDe(digitosAVista);
  const nValido = n !== null && Number.isInteger(n) && n >= 1 && n <= 120;
  const total = nValido && parcela > 0 ? Math.round(parcela * 100) * n : null;
  const desconto = total !== null && aVista > 0 ? (Math.round(aVista * 100) < total ? 1 - Math.round(aVista * 100) / total : null) : undefined;
  const r = anoPct === null ? null : aVistaOuParcelado({ parcelas: n ?? 0, valorParcela: parcela, aVista, primeira }, anoPct);

  const entradas = (
    <>
      <div className="space-y-1.75">
        <p className={rotulo}>Parcelado</p>
        <div className="flex items-center gap-2">
          <Input
            aria-label="Quantas parcelas"
            inputMode="numeric"
            value={parcelas}
            onChange={(e) => setParcelas(e.target.value.replace(/\D/g, "").slice(0, 3))}
            placeholder="10"
            className={cn(campo, "w-[70px] text-center tabular-nums")}
          />
          <span className="text-muted-foreground">×</span>
          <Input
            aria-label="Valor da parcela"
            inputMode="numeric"
            value={mostrarDinheiro(digitosParcela)}
            onChange={(e) => setDigitosParcela(digitosDe(e.target.value))}
            placeholder="R$ 0,00"
            className={cn(campo, "flex-1 tabular-nums")}
          />
        </div>
        {total !== null && <p className={dica}>{`${brl(total / 100)} no total`}</p>}
      </div>
      <div className="space-y-1.75">
        <CampoDinheiro id="ferramentas-a-vista" rotulo="À vista" digitos={digitosAVista} onChange={setDigitosAVista} placeholder="R$ 0,00" />
        {desconto !== undefined && <p className={dica}>{desconto === null ? "sem desconto" : `${pct(desconto)} de desconto`}</p>}
      </div>
      <div className="space-y-1.75">
        <p className={rotulo}>A primeira parcela vence</p>
        <SegmentedControl
          size="sm"
          aria-label="Primeira parcela"
          value={primeira}
          onChange={setPrimeira}
          options={[
            { value: "mes", label: "Daqui a 1 mês" },
            { value: "hoje", label: "Hoje" },
          ]}
        />
        <p className={dica}>No cartão, a primeira vem na próxima fatura.</p>
      </div>
    </>
  );

  let resposta;
  if (anoPct === null) resposta = <Falta>{AVISO_DA_TAXA}</Falta>;
  else if (n !== null && !nValido) resposta = <Falta>Use de 1 a 120 parcelas.</Falta>;
  else if (!r) resposta = <Falta>Preencha as parcelas, o valor de cada uma e o preço à vista.</Falta>;
  else
    resposta = (
      <>
        {r.resposta === "empate" ? (
          <Decisao rotulo="A resposta" texto="Dá no mesmo" apagada>
            {`A diferença é de ${brl(Math.abs(r.diferenca))}.`}
          </Decisao>
        ) : (
          <Decisao rotulo="Sai mais barato" texto={r.resposta === "avista" ? "Pagar à vista" : "Parcelar"}>
            {"Você economiza "}
            <span className="tabular-nums text-success">{brl(Math.abs(r.diferenca))}</span>
            {r.resposta === "parcelar" ? " deixando o dinheiro rendendo" : ""}
          </Decisao>
        )}
        <Barras
          rotulo="Comparação"
          linhas={[
            { rotulo: "À vista", valor: aVista, classeBarra: "bg-data" },
            { rotulo: "Parcelado, em dinheiro de hoje", valor: r.valorHoje, classeBarra: "bg-data/45" },
            { rotulo: "Parcelado, no papel", valor: r.totalPapel, classeBarra: "bg-white/20", apagada: true },
          ]}
        />
        <Quadro>
          {"O desconto que empata é "}
          <span className="tabular-nums">{pct(r.descontoEmpata)}</span>
          {". Abaixo disso, parcelar e deixar o dinheiro rendendo sai mais barato."}
        </Quadro>
        <Nota>{`“Em dinheiro de hoje” é quanto você precisaria guardar agora, rendendo ${numeroTaxa(anoPct)}% ao ano, para pagar as ${n} parcelas.`}</Nota>
      </>
    );

  return <Painel rotulo="À vista ou parcelado" titulo="A compra" entradas={entradas} resposta={resposta} />;
};
