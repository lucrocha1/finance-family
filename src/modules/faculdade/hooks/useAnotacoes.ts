import { useMemo, useRef } from "react";
import { format } from "date-fns";

import { toast } from "@/components/ui/sonner";
import { useToday } from "@/hooks/useToday";
import * as banco from "../lib/faculdadeBanco";
import { falhou, type Falha, type PaginaDaFea } from "../lib/faculdadeBanco";
import type { Materia } from "../lib/tipos";
import { ERRO, useDadosDoBanco } from "./useDadosDoBanco";

export type Anotacao = { id: string; kind: "nota" | "conteudo"; title: string; dia: string; ligaPara: string[] };
export type LivroDaMateria = { id: string; title: string; author: string | null };
export type LivroParaEscolher = LivroDaMateria & { emOutra: string | null }; // o nome curto da outra matéria

type Dados = banco.PaginasLidas & { courseId: string | null };
const VAZIO: Dados = { courseId: null, paginas: [], links: [], materias: [] };

const porTitulo = (a: { title: string }, b: { title: string }) => a.title.localeCompare(b.title, "pt-BR");
const ehAnotacao = (p: PaginaDaFea): p is PaginaDaFea & { kind: "nota" | "conteudo" } => p.kind === "nota" || p.kind === "conteudo";
const diaDe = (p: PaginaDaFea) => p.class_day ?? format(new Date(p.created_at), "yyyy-MM-dd");

/** "Contabilidade 14/04/2027". O título de uma página não aceita [ ] | # ^ nem quebra de linha. */
function tituloDaAnotacao(curto: string, dia: string): string {
  const limpo = curto.replace(/[[\]|#^\s]+/g, " ").trim();
  return `${limpo} ${dia.split("-").reverse().join("/")}`.trim();
}

// As páginas do Conhecimento que são de uma matéria: as anotações das aulas e os livros.
export function useAnotacoes(materia: Pick<Materia, "id" | "short_name"> | null) {
  const courseId = materia?.id ?? null;
  const hoje = format(useToday(), "yyyy-MM-dd");

  const buscar = async (): Promise<Dados | Falha> => {
    if (!courseId) return VAZIO;
    const lido = await banco.lerPaginas(courseId);
    return falhou(lido) ? lido : { ...lido, courseId };
  };
  const { dados, naoLeu, recarregar, gravar, salvar, acao } = useDadosDoBanco(VAZIO, buscar, `${courseId}`);

  const pronto = dados.courseId === courseId;
  const erro = !!naoLeu && !naoLeu.tentando && !pronto;

  const daTela = useMemo(() => {
    if (!courseId || dados.courseId !== courseId) return { anotacoes: [], livros: [], livrosParaEscolher: [] };
    const titulos = new Map(dados.paginas.map((p) => [p.title.toLowerCase(), p.title]));
    const ligaPara = (id: string) =>
      dados.links.flatMap((l) => (l.from_note_id === id && titulos.has(l.to_title) ? [titulos.get(l.to_title)!] : []));
    const anotacoes = dados.paginas
      .filter(ehAnotacao)
      .filter((p) => p.college_course_id === courseId)
      .sort((a, b) => diaDe(b).localeCompare(diaDe(a)) || b.created_at.localeCompare(a.created_at))
      .map((p): Anotacao => ({ id: p.id, kind: p.kind, title: p.title, dia: diaDe(p), ligaPara: ligaPara(p.id) }));

    const curtos = new Map(dados.materias.map((m) => [m.id, m.short_name]));
    const livros = dados.paginas.filter((p) => p.kind === "livro").sort(porTitulo);
    const livro = ({ id, title, author }: PaginaDaFea): LivroDaMateria => ({ id, title, author });
    return {
      anotacoes,
      livros: livros.filter((l) => l.college_course_id === courseId).map(livro),
      livrosParaEscolher: livros
        .filter((l) => l.college_course_id !== courseId)
        .map((l): LivroParaEscolher => ({ ...livro(l), emOutra: curtos.get(l.college_course_id ?? "") ?? null })),
    };
  }, [dados, courseId]);

  // O id da página que não deu para criar: ela pode ter nascido sem a resposta chegar.
  const naoCriadas = useRef(new Map<string, string>());
  /** Com o dia, abre a página daquela aula, se já houver; sem ele, sempre cria. */
  const anotar = (dia: string | null) =>
    acao<{ id: string; nova: boolean } | null>("anotar", [courseId, dia], null, async () => {
      if (!materia) return null;
      const titulo = tituloDaAnotacao(materia.short_name, dia ?? hoje);
      const chave = JSON.stringify([courseId, dia, titulo]);
      const id = naoCriadas.current.get(chave) ?? crypto.randomUUID();
      naoCriadas.current.set(chave, id);
      let nova = false;
      let pagina: PaginaDaFea | null = null;
      const r = await gravar(
        async () => {
          // No banco, e não na lista da tela: ela pode ter nascido em outro aparelho.
          const jaTem = dia ? await banco.acharAnotacao(materia.id, dia) : null;
          if (falhou(jaTem)) return jaTem;
          nova = !jaTem || jaTem.id === id;
          const achada = jaTem ?? (await banco.criarAnotacao(id, materia.id, titulo, dia));
          if (!falhou(achada)) pagina = achada;
          return achada;
        },
        { novas: () => (pagina ? [["paginas", pagina]] : []) },
      );
      if (falhou(r)) {
        toast.error(ERRO);
        return null;
      }
      naoCriadas.current.delete(chave);
      return { id: r.id, nova };
    });

  const marcarLivro = (id: string, college_course_id: string | null) =>
    acao("marcarLivro", [id, college_course_id], false, () =>
      salvar(
        () => banco.atualizar("notes", id, { college_course_id }),
        (d) => d.paginas.some((p) => p.id === id && p.college_course_id === college_course_id),
        { mudanca: (d) => ({ ...d, paginas: d.paginas.map((p) => (p.id === id ? { ...p, college_course_id } : p)) }) },
      ),
    );
  const escolherLivro = (id: string): Promise<boolean> => (courseId ? marcarLivro(id, courseId) : Promise.resolve(false));
  const tirarLivro = (id: string): Promise<boolean> => marcarLivro(id, null);

  return { carregando: !pronto && !erro, erro, recarregar, ...daTela, anotar, escolherLivro, tirarLivro };
}
