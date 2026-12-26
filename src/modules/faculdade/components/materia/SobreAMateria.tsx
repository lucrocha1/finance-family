import { useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import type { useAnotacoes } from "../../hooks/useAnotacoes";
import { useEnvioUnico } from "../../hooks/useEnvioUnico";
import { enderecoDaPagina, linkSeguro } from "../../lib/tela";
import type { Materia } from "../../lib/tipos";
import { EscolherLivroDialog } from "./EscolherLivroDialog";

type Props = { materia: Materia; paginas: ReturnType<typeof useAnotacoes> };

const Linha = ({ rotulo, children }: { rotulo: string; children: ReactNode }) => (
  <div className="flex items-baseline justify-between gap-4 text-sm">
    <span className="shrink-0 text-xs text-muted-foreground">{rotulo}</span>
    <div className="min-w-0 text-right text-foreground [overflow-wrap:anywhere]">{children}</div>
  </div>
);
const vazio = <span className="text-muted-foreground">—</span>;

export const SobreAMateria = ({ materia, paginas }: Props) => {
  const [escolhendo, setEscolhendo] = useState(false);
  // Um só para a lista: tirado um livro, o botão do seguinte sobe para o mesmo lugar.
  const tirando = useEnvioUnico();
  // O banco só aceita http e https; aqui de novo, porque o endereço vira um toque.
  const links = materia.links.filter((l) => linkSeguro(l.url));

  const livros = () => {
    if (paginas.erro) {
      return (
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">Não deu para carregar os livros.</p>
          <Button type="button" variant="ghost" className="h-11" onClick={() => void paginas.recarregar()}>
            Carregar os livros
          </Button>
        </div>
      );
    }
    if (paginas.carregando) return <p className="text-sm text-muted-foreground">Carregando os livros...</p>;
    return (
      <>
        {paginas.livros.length > 0 && (
          <ul>
            {paginas.livros.map((l) => (
              <li key={l.id} className="flex items-center gap-2">
                <Link
                  to={enderecoDaPagina({ id: l.id, kind: "livro" })}
                  className="flex min-h-11 min-w-0 flex-1 items-center text-sm text-foreground [overflow-wrap:anywhere]"
                >
                  {l.title}
                </Link>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-11 w-11 shrink-0"
                  aria-label={`Tirar o livro "${l.title}"`}
                  disabled={tirando.enviando}
                  onClick={() => void tirando.enviar(() => paginas.tirarLivro(l.id))}
                >
                  <X aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <Button type="button" variant="outline" className="h-11 rounded-full" onClick={() => setEscolhendo(true)}>
          Escolher em Livros
        </Button>
      </>
    );
  };

  return (
    <section aria-label="Sobre a matéria" className="glass min-w-0 space-y-3 rounded-2xl p-5">
      <h3 className="text-[15px] font-semibold text-foreground">Sobre a matéria</h3>
      <Linha rotulo="Professor">{materia.professor ?? vazio}</Linha>
      <Linha rotulo="Sala">{materia.room ?? vazio}</Linha>
      <Linha rotulo="Links">
        {links.length === 0
          ? vazio
          : links.map((l, i) => (
              <a key={i} href={l.url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center justify-end underline">
                {l.label}
              </a>
            ))}
      </Linha>
      <div className="space-y-2 border-t border-white/6 pt-3">
        <p className="text-xs text-muted-foreground">Livros</p>
        {livros()}
      </div>

      <EscolherLivroDialog
        aberta={escolhendo}
        livros={paginas.livrosParaEscolher}
        onEscolher={paginas.escolherLivro}
        onFechar={() => setEscolhendo(false)}
      />
    </section>
  );
};
