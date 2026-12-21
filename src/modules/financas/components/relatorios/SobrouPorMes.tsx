import { cn } from "@/lib/utils";
import type { MesRel } from "@/modules/financas/lib/relatorios";

import { inteiro, mesLongo, porcentoTexto } from "./formato";

const ALTURA = 100;

// O mês atual vai sempre riscado (no verde ou no vermelho): ainda não acabou.
const corDaBarra = (m: MesRel) => {
  if (m.atual) return m.sobrou < 0 ? "barra-incompleta-negativa" : "barra-incompleta";
  return m.sobrou < 0 ? "bg-destructive" : "bg-success";
};

const rotuloDoGrafico = (meses: MesRel[]) =>
  `Sobrou por mês: ${meses
    .map((m) => `${m.rotulo}${m.atual ? " até hoje" : ""} ${m.sobrou < 0 ? `faltou ${inteiro(-m.sobrou)}` : inteiro(m.sobrou)}`)
    .join(", ")}`;

// Quanto sobrou em cada mês: uma barra por mês (para cima verde, para baixo vermelha, a do mês atual riscada) e a
// tabela de entrou, saiu e guardou.
export const SobrouPorMes = ({ meses }: { meses: MesRel[] }) => {
  const maior = Math.max(1, ...meses.map((m) => Math.abs(m.sobrou)));
  const temNegativo = meses.some((m) => m.sobrou < 0);
  const atual = meses.find((m) => m.atual);
  const umAno = meses.length > 0 && meses[0].mes.slice(0, 4) === meses.at(-1)!.mes.slice(0, 4);
  const altura = (v: number) => `${Math.max(2, (Math.abs(v) / maior) * ALTURA)}px`;

  return (
    <section aria-label="Mês a mês" className="glass rounded-xl px-4 pb-3 pt-4 sm:px-5">
      <h2 className="text-[15px] font-medium text-foreground">Quanto sobrou em cada mês</h2>

      <div role="img" aria-label={rotuloDoGrafico(meses)} className="mt-4 flex gap-1.5 sm:pl-[110px]">
        {meses.map((m) => (
          <div key={m.mes} data-mes={m.mes} className="flex min-w-0 flex-1 flex-col items-center">
            <div className="flex w-full flex-col items-center justify-end" style={{ height: `${ALTURA + 18}px` }}>
              {m.sobrou >= 0 && (
                <>
                  {/* No celular as colunas são estreitas demais para o valor: ele fica na tabela. */}
                  <span className="mb-0.5 hidden text-[10.5px] tabular-nums text-muted-foreground sm:block">{inteiro(m.sobrou)}</span>
                  <span data-barra className={cn("w-[62%] rounded-t-md", corDaBarra(m))} style={{ height: altura(m.sobrou) }} />
                </>
              )}
            </div>
            <div className="flex w-full flex-col items-center border-t border-white/20" style={{ height: temNegativo ? `${ALTURA / 2 + 18}px` : "0px" }}>
              {m.sobrou < 0 && (
                <>
                  <span data-barra className={cn("w-[62%] rounded-b-md", corDaBarra(m))} style={{ height: altura(m.sobrou) }} />
                  <span className="mt-0.5 hidden text-[10.5px] tabular-nums text-destructive sm:block">{inteiro(m.sobrou)}</span>
                </>
              )}
            </div>
            <span data-rotulo className="mt-1 text-[10px] text-muted-foreground sm:hidden">
              {m.rotulo.split("/")[0]}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-2 overflow-x-auto">
        <table aria-label="Mês a mês" className="w-full min-w-[640px] border-collapse text-xs">
          <thead>
            <tr>
              <th scope="col" className="w-[104px] border-b border-white/6 px-1.5 py-2 text-left font-medium text-muted-foreground">
                {umAno ? meses[0]?.mes.slice(0, 4) : ""}
              </th>
              {meses.map((m) => (
                <th key={m.mes} scope="col" className="border-b border-white/6 px-1.5 py-2 text-right font-medium text-muted-foreground">
                  {m.atual ? `${m.rotulo}*` : m.rotulo}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(
              [
                ["Entrou", (m: MesRel) => inteiro(m.entrou), () => ""],
                ["Saiu", (m: MesRel) => inteiro(m.saiu), () => ""],
                ["Guardou", (m: MesRel) => (m.guardou === null ? "—" : porcentoTexto(m.guardou)), (m: MesRel) => (m.guardou !== null && m.guardou < 0 ? "text-destructive" : "")],
              ] as const
            ).map(([rotulo, valor, cor]) => (
              <tr key={rotulo}>
                <th scope="row" className="border-b border-white/4 px-1.5 py-2 text-left font-normal text-muted-foreground">
                  {rotulo}
                </th>
                {meses.map((m) => (
                  <td key={m.mes} className={cn("border-b border-white/4 px-1.5 py-2 text-right tabular-nums text-foreground/85", cor(m))}>
                    {valor(m)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {atual && (
        <p className="mt-2 text-xs text-muted-foreground">{`* ${mesLongo(`${atual.mes}-01`)} até hoje: o que ainda vai sair no mês não entrou na conta.`}</p>
      )}
    </section>
  );
};
