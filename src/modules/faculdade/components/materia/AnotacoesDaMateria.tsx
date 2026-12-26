import { useEffect, useRef } from "react";
import { CloudOff, NotebookPen, Plus } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import { EmptyState } from "@/components/base/EmptyState";
import { Button } from "@/components/ui/button";
import type { useAnotacoes } from "../../hooks/useAnotacoes";
import { useEnvioUnico } from "../../hooks/useEnvioUnico";
import { diaEMes, enderecoDaPagina } from "../../lib/tela";

type Props = {
  paginas: ReturnType<typeof useAnotacoes>;
  /** O dia de hoje, quando é dia de aula desta matéria: a anotação nasce com ele. */
  aulaDeHoje: string | null;
};

export const AnotacoesDaMateria = ({ paginas, aulaDeHoje }: Props) => {
  const navigate = useNavigate();
  const { enviando, enviar } = useEnvioUnico();
  // Se ele saiu da tela enquanto a página era criada, não é puxado de volta.
  const naTela = useRef(true);
  useEffect(() => {
    naTela.current = true;
    return () => {
      naTela.current = false;
    };
  }, []);

  const anotar = () =>
    enviar(async () => {
      const r = await paginas.anotar(aulaDeHoje);
      if (!r || !naTela.current) return false;
      const kind = paginas.anotacoes.find((a) => a.id === r.id)?.kind ?? "nota";
      navigate(enderecoDaPagina({ id: r.id, kind }), r.nova ? { state: { focoNoTitulo: true } } : undefined);
      return true;
    });

  const lista = () => {
    if (paginas.erro) {
      return (
        <EmptyState
          compact
          icon={CloudOff}
          title="Não deu para carregar as anotações."
          action={
            <Button type="button" variant="outline" className="h-11" onClick={() => void paginas.recarregar()}>
              Tentar de novo
            </Button>
          }
        />
      );
    }
    if (paginas.carregando) return <p className="text-sm text-muted-foreground">Carregando as anotações...</p>;
    if (paginas.anotacoes.length === 0) return <EmptyState compact icon={NotebookPen} title="Nenhuma anotação ainda." />;
    return (
      <ul>
        {paginas.anotacoes.map((a) => (
          <li key={a.id} className="border-t border-white/6">
            <Link to={enderecoDaPagina(a)} className="flex min-h-11 items-start gap-4 py-2">
              <span className="w-11 shrink-0 pt-0.5 text-xs tabular-nums text-muted-foreground">{diaEMes(a.dia)}</span>
              <span className="min-w-0 space-y-0.5 [overflow-wrap:anywhere]">
                <span className="block text-sm font-medium text-foreground">{a.title}</span>
                {a.ligaPara.length > 0 && <span className="block text-xs text-muted-foreground">Liga a {a.ligaPara.join(", ")}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    );
  };

  return (
    <section aria-label="Anotações" className="glass min-w-0 space-y-3 rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold text-foreground">Anotações</h3>
        {!paginas.erro && !paginas.carregando && (
          <Button type="button" variant="outline" className="h-11 rounded-full" disabled={enviando} onClick={() => void anotar()}>
            <Plus aria-hidden="true" />
            {aulaDeHoje ? "Anotar a aula de hoje" : "Nova anotação"}
          </Button>
        )}
      </div>
      {lista()}
    </section>
  );
};
