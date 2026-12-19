import { useState, type ReactNode } from "react";
import { CreditCard, Gift, Pencil, Plane, ShieldCheck, Star, Trash2, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  contagemSalaVip,
  lerAnuidade,
  lerPontos,
  lerSalaVip,
  progressoAnuidade,
  ROTULO_BENEFICIO,
  type Beneficio,
  type TipoBeneficio,
  type UsoSalaVip,
} from "@/modules/financas/lib/beneficios";

import { brl, dataCompleta, diaMes, plural } from "./cartao";

type BeneficioBlocoProps = {
  beneficio: Beneficio;
  /** Usos da sala VIP no ano (todos os do cartão; o bloco filtra os dele). */
  usos: UsoSalaVip[];
  /** Total da fatura aberta (pagas e pendentes), para a isenção da anuidade. */
  totalFaturaAberta: number;
  ano: number;
  onEditar: () => void;
  onUsei: () => void;
  onExcluirUso: (id: string) => void;
};

const ICONE: Record<TipoBeneficio, LucideIcon> = { sala_vip: Plane, anuidade: CreditCard, pontos: Star, seguros: ShieldCheck, outros: Gift };

const Linha = ({ nome, children, primeira = false }: { nome: string; children: ReactNode; primeira?: boolean }) => (
  <div className={cn("flex justify-between gap-3 py-2 text-[13px]", !primeira && "border-t border-white/6")}>
    <span className="text-muted-foreground">{nome}</span>
    <span className="text-right text-foreground">{children}</span>
  </div>
);

const SalaVip = ({ beneficio, usos, ano, onUsei, onExcluirUso }: Pick<BeneficioBlocoProps, "beneficio" | "usos" | "ano" | "onUsei" | "onExcluirUso">) => {
  const [verUsos, setVerUsos] = useState(false);
  const dados = lerSalaVip(beneficio.dados);
  const meus = usos.filter((u) => u.benefit_id === beneficio.id);
  const c = contagemSalaVip(dados, meus, ano);
  const gastos = dados.acessosPorAno - c.restantes;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">{`Acessos grátis em ${ano}`}</p>
          <p className="mt-1.5 text-lg text-foreground">
            {c.acimaDoGratis > 0 ? `0 restantes · ${c.acimaDoGratis} acima do grátis` : `${c.restantes} de ${dados.acessosPorAno} restantes`}
          </p>
          {dados.acessosPorAno > 0 && dados.acessosPorAno <= 24 && (
            <div className="mt-2 flex flex-wrap gap-1" aria-hidden="true">
              {Array.from({ length: dados.acessosPorAno }, (_, i) => (
                <span key={i} className={cn("h-2 w-6 rounded-full", i < gastos ? "bg-data" : "bg-white/10")} />
              ))}
            </div>
          )}
        </div>
        <Button type="button" variant="outline" size="sm" className="h-9 rounded-full px-4" onClick={onUsei}>
          Usei um acesso
        </Button>
      </div>
      <div>
        {c.convidadosRestantes != null && (
          <Linha nome="Convidados grátis" primeira>{`${c.convidadosRestantes} de ${dados.convidadosPorAno} restantes`}</Linha>
        )}
        {dados.convidadoGastaAcesso && (
          <Linha nome="Convidado" primeira>
            gasta um acesso seu
          </Linha>
        )}
        <Linha nome="Renova em">{dataCompleta(c.renovaEm)}</Linha>
        {c.ultimoUso && <Linha nome="Último uso">{`${diaMes(c.ultimoUso.usado_em)}${c.ultimoUso.lugar ? ` · ${c.ultimoUso.lugar}` : ""}`}</Linha>}
      </div>
      {meus.length > 0 && (
        <div>
          <button type="button" className="text-[12.5px] font-medium text-muted-foreground hover:text-foreground" aria-expanded={verUsos} onClick={() => setVerUsos((v) => !v)}>
            {verUsos ? "Esconder usos do ano" : "Ver usos do ano"}
          </button>
          {verUsos && (
            <ul className="mt-2 space-y-1">
              {meus.map((u) => (
                <li key={u.id} className="flex items-center justify-between gap-2 rounded-md bg-white/3 px-2.5 py-1.5 text-[12.5px]">
                  <span className="text-foreground">
                    {[diaMes(u.usado_em), u.lugar, u.convidados > 0 ? plural(u.convidados, "convidado", "convidados") : null].filter(Boolean).join(" · ")}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-full text-muted-foreground hover:text-destructive"
                    aria-label={`Excluir uso de ${diaMes(u.usado_em)}`}
                    onClick={() => onExcluirUso(u.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
};

const Anuidade = ({ beneficio, totalFaturaAberta }: Pick<BeneficioBlocoProps, "beneficio" | "totalFaturaAberta">) => {
  const dados = lerAnuidade(beneficio.dados);
  const progresso = progressoAnuidade(dados.isencaoMinimo, totalFaturaAberta);
  return (
    <>
      <div>
        {dados.valor && (
          <Linha nome="Valor" primeira>
            {dados.valor}
          </Linha>
        )}
        {dados.isencaoMinimo ? (
          <Linha nome="Isenta quando" primeira={!dados.valor}>{`a fatura passa de ${brl(dados.isencaoMinimo)}`}</Linha>
        ) : null}
      </div>
      {progresso && dados.isencaoMinimo ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between gap-2 text-[12.5px]">
            <span className="text-muted-foreground">Fatura aberta</span>
            <span className="tabular-nums text-foreground">{`${brl(totalFaturaAberta)} de ${brl(dados.isencaoMinimo)}`}</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/7">
            <div className={cn("h-full rounded-full", progresso.isenta ? "bg-success" : "bg-data")} style={{ width: `${progresso.pct}%` }} />
          </div>
          {progresso.isenta ? (
            <p className="text-[12.5px] font-medium text-success">Isenta nesta fatura</p>
          ) : (
            <p className="text-[12.5px] text-muted-foreground">{`Faltam ${brl(progresso.falta)} para não pagar a anuidade deste mês.`}</p>
          )}
        </div>
      ) : null}
    </>
  );
};

const Pontos = ({ beneficio }: Pick<BeneficioBlocoProps, "beneficio">) => {
  const dados = lerPontos(beneficio.dados);
  const linhas: [string, ReactNode][] = [];
  if (dados.acumulo) linhas.push(["Acúmulo", dados.acumulo]);
  if (dados.validade) linhas.push(["Validade", dados.validade]);
  if (dados.saldo != null)
    linhas.push([
      "Saldo anotado",
      <>
        <span className="tabular-nums">{dados.saldo.toLocaleString("pt-BR")}</span>
        {dados.saldoEm && <span className="text-muted-foreground">{` em ${diaMes(dados.saldoEm)}`}</span>}
      </>,
    ]);
  if (linhas.length === 0) return null;
  return (
    <div>
      {linhas.map(([nome, valor], i) => (
        <Linha key={nome} nome={nome} primeira={i === 0}>
          {valor}
        </Linha>
      ))}
    </div>
  );
};

// Um bloco da aba Benefícios: o tipo, o que o app conta (sala VIP e anuidade), as linhas livres e a observação.
export const BeneficioBloco = ({ beneficio, usos, totalFaturaAberta, ano, onEditar, onUsei, onExcluirUso }: BeneficioBlocoProps) => {
  const Icone = ICONE[beneficio.tipo];
  const rotulo = ROTULO_BENEFICIO[beneficio.tipo];
  const programa = beneficio.tipo === "sala_vip" ? lerSalaVip(beneficio.dados).programa : beneficio.tipo === "pontos" ? lerPontos(beneficio.dados).programa : undefined;

  return (
    <section aria-label={rotulo} className="glass flex min-w-0 flex-[1_1_340px] flex-col gap-3 rounded-xl p-5">
      <div className="flex items-center gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-white/6 text-foreground/85" aria-hidden="true">
          <Icone className="h-4 w-4" />
        </span>
        <h3 className="min-w-0 flex-1 truncate text-[15px] font-semibold text-foreground">{rotulo}</h3>
        {programa && <span className="rounded-full bg-white/7 px-2.5 py-0.5 text-[11.5px] font-semibold text-muted-foreground">{programa}</span>}
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8 rounded-full text-muted-foreground" aria-label={`Editar ${rotulo}`} onClick={onEditar}>
          <Pencil className="h-3.5 w-3.5" />
        </Button>
      </div>

      {beneficio.tipo === "sala_vip" && <SalaVip beneficio={beneficio} usos={usos} ano={ano} onUsei={onUsei} onExcluirUso={onExcluirUso} />}
      {beneficio.tipo === "anuidade" && <Anuidade beneficio={beneficio} totalFaturaAberta={totalFaturaAberta} />}
      {beneficio.tipo === "pontos" && <Pontos beneficio={beneficio} />}

      {beneficio.linhas.length > 0 && (
        <div>
          {beneficio.linhas.map((linha, i) => (
            <Linha key={`${linha.nome}-${i}`} nome={linha.nome} primeira={i === 0}>
              {linha.detalhe}
            </Linha>
          ))}
        </div>
      )}
      {beneficio.observacao && <p className="text-[11.5px] leading-snug text-faint">{beneficio.observacao}</p>}
    </section>
  );
};
