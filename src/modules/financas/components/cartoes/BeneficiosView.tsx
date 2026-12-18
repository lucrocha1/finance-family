import { useState } from "react";
import { Gift, Plus } from "lucide-react";

import { EmptyState } from "@/components/base/EmptyState";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { Button } from "@/components/ui/button";
import { ordenarBeneficios, tiposLivres, type Beneficio, type UsoSalaVip } from "@/modules/financas/lib/beneficios";

import { BeneficioBloco } from "./BeneficioBloco";
import { BeneficioDialog, type BeneficioSalvo } from "./BeneficioDialog";
import { UsoSalaVipDialog } from "./UsoSalaVipDialog";

type BeneficiosViewProps = {
  beneficios: Beneficio[];
  usos: UsoSalaVip[];
  erro: boolean;
  carregando: boolean;
  totalFaturaAberta: number;
  ano: number;
  hojeIso: string;
  onSalvar: (b: BeneficioSalvo) => Promise<boolean>;
  onExcluir: (id: string) => Promise<boolean>;
  onRegistrarUso: (benefitId: string, uso: { usado_em: string; lugar: string | null; convidados: number }) => Promise<boolean>;
  onExcluirUso: (id: string) => Promise<boolean>;
};

// Aba Benefícios da tela do cartão: um bloco por tipo, na ordem fixa, com "Novo benefício".
export const BeneficiosView = ({
  beneficios,
  usos,
  erro,
  carregando,
  totalFaturaAberta,
  ano,
  hojeIso,
  onSalvar,
  onExcluir,
  onRegistrarUso,
  onExcluirUso,
}: BeneficiosViewProps) => {
  const [editando, setEditando] = useState<Beneficio | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [usoDe, setUsoDe] = useState<string | null>(null);
  const livres = tiposLivres(beneficios);

  const novo = () => {
    setEditando(null);
    setFormOpen(true);
  };
  const botaoNovo = (
    <Button type="button" variant="outline" className="h-10 rounded-full px-4" onClick={novo} disabled={livres.length === 0}>
      <Plus className="mr-1.5 h-4 w-4" />
      Novo benefício
    </Button>
  );

  if (carregando) return <PageSkeleton rows={2} />;
  if (erro)
    return (
      <EmptyState
        icon={Gift}
        title="Não foi possível carregar os benefícios"
        description="Se a alteração do banco dos benefícios ainda não foi aplicada, aplique e recarregue a página."
      />
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-muted-foreground">O que este cartão dá, para lembrar na hora de usar.</p>
        {beneficios.length > 0 && botaoNovo}
      </div>

      {beneficios.length === 0 ? (
        <EmptyState
          icon={Gift}
          title="Nenhum benefício anotado"
          description="Sala VIP, anuidade, pontos, seguros: anote o que o cartão dá."
          action={botaoNovo}
        />
      ) : (
        <div className="flex flex-wrap items-start gap-4">
          {ordenarBeneficios(beneficios).map((beneficio) => (
            <BeneficioBloco
              key={beneficio.id}
              beneficio={beneficio}
              usos={usos}
              totalFaturaAberta={totalFaturaAberta}
              ano={ano}
              onEditar={() => {
                setEditando(beneficio);
                setFormOpen(true);
              }}
              onUsei={() => setUsoDe(beneficio.id)}
              onExcluirUso={(id) => void onExcluirUso(id)}
            />
          ))}
        </div>
      )}

      <BeneficioDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        beneficio={editando}
        tiposLivres={livres}
        hojeIso={hojeIso}
        onSalvar={onSalvar}
        onExcluir={onExcluir}
      />
      <UsoSalaVipDialog
        open={usoDe != null}
        onOpenChange={(open) => {
          if (!open) setUsoDe(null);
        }}
        hojeIso={hojeIso}
        onSalvar={(uso) => (usoDe ? onRegistrarUso(usoDe, uso) : Promise.resolve(false))}
      />
    </div>
  );
};
