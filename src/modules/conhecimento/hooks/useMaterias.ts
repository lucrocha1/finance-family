import { useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { diaDeSaoPaulo } from "../lib/dia";
import type { MateriaResumo } from "../lib/tipos";

type Materia = { id: string; name: string; short_name: string; term_id: string };
type Semestre = { id: string; starts_on: string; ends_on: string };
// A mesma lista nos dois casos sem matéria: a tela que não tem faculdade não desenha de novo.
const NENHUMA: MateriaResumo[] = [];

// As matérias da faculdade, lidas pelo banco (o módulo dela não se importa daqui): as do semestre de hoje
// primeiro, depois do semestre mais novo para o mais antigo. São um extra: sem elas, a tela segue como sempre,
// sem aviso.
export function useMaterias(): { materias: MateriaResumo[] } {
  const [materias, setMaterias] = useState(NENHUMA);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const [cursos, semestres] = await Promise.all([
        supabase.from("college_courses").select("id, name, short_name, term_id"),
        supabase.from("college_terms").select("id, starts_on, ends_on"),
      ]);
      if (!vivo || cursos.error || semestres.error || !cursos.data?.length) return;
      const hoje = diaDeSaoPaulo();
      const porId = new Map((semestres.data as Semestre[]).map((s) => [s.id, s]));
      const lidas = (cursos.data as Materia[]).map(({ id, name, short_name, term_id }) => {
        const s = porId.get(term_id);
        return { id, name, short_name, inicio: s?.starts_on ?? "", atual: !!s && s.starts_on <= hoje && hoje <= s.ends_on };
      });
      lidas.sort(
        (a, b) => Number(b.atual) - Number(a.atual) || b.inicio.localeCompare(a.inicio) || a.short_name.localeCompare(b.short_name, "pt-BR"),
      );
      setMaterias(lidas.map(({ inicio: _inicio, ...m }) => m));
    })().catch(() => {});
    return () => {
      vivo = false;
    };
  }, []);

  return { materias };
}
