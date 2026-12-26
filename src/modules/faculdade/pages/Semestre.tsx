import { CloudOff, GraduationCap } from "lucide-react";
import { Link } from "react-router-dom";

import { EmptyState } from "@/components/base/EmptyState";
import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { Button } from "@/components/ui/button";
import { useSemestre } from "../hooks/useSemestre";
import { contar, diaPorExtenso } from "../lib/tela";

// Desenho: docs/superpowers/specs/2026-12-26-flow-fea-usp-design.md ("Semestre").
const SemestrePage = () => {
  const { carregando, erro, recarregar, semestre, materias } = useSemestre();

  if (carregando) return <PageSkeleton />;
  // Antes do vazio: sem conseguir ler, não dá para dizer que ele não tem semestre.
  if (erro) {
    return (
      <EmptyState
        icon={CloudOff}
        title="Não deu para abrir o semestre."
        action={
          <Button type="button" variant="outline" className="h-11" onClick={() => void recarregar()}>
            Tentar de novo
          </Button>
        }
      />
    );
  }
  if (!semestre) {
    return (
      <EmptyState
        icon={GraduationCap}
        title="Seu 1º semestre começa em 1º de março de 2027"
        description="Confirme as matérias e as turmas em que foi matriculado."
        action={
          <Button asChild className="h-11">
            <Link to="/fea/montar">Montar o semestre</Link>
          </Button>
        }
      />
    );
  }

  const cursadas = materias.filter((m) => m.result !== "trancada");
  const creditos = cursadas.reduce((soma, m) => soma + m.class_credits, 0);
  return (
    <PageHeader
      title={semestre.name}
      description={`Aulas de ${diaPorExtenso(semestre.starts_on)} a ${diaPorExtenso(semestre.ends_on)} · ${contar(cursadas.length, "matéria", "matérias")} · ${contar(creditos, "crédito-aula", "créditos-aula")}`}
    />
  );
};

export default SemestrePage;
