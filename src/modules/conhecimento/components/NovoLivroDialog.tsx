import { useState } from "react";
import { Search } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { useBuscaDeLivros } from "../hooks/useBuscaDeLivros";
import { useNovoLivro } from "../hooks/useNovoLivro";
import { livroRepetido, paginasNaTela } from "../lib/livros";
import { caminhoDaPagina, ESTANTE, statusLabel } from "../lib/nomes";
import { urlDaCapa, type LivroAchado } from "../lib/openLibrary";
import type { NovaPagina, Pagina, Status } from "../lib/tipos";
import { CapaDoLivro } from "./CapaDoLivro";

// Novo livro: busca pelo nome, escolhe um resultado ou preenche à mão. Desenho: "Novo livro".
// Fica sempre montada (só `aberto` muda), porque a trava contra o clique duplo vive aqui dentro.

type Props = {
  aberto: boolean;
  onFechar: () => void;
  paginas: Pagina[];
  criar: (n: NovaPagina) => Promise<Pagina | null>;
};

const ENTRA_EM: Status[] = ["quero", "em_andamento", "concluido"];
const AVISO = "px-2.5 py-3 text-sm text-muted-foreground";

/** O nome da seção da Estante onde o livro está. */
const secaoDe = (livro: Pagina) => ESTANTE.find((s) => s.status === (livro.status ?? "quero"))!.label;

/** A miniatura vem direto do site de fora. */
const daBusca = (src: string | null) => src ?? undefined;

export const NovoLivroDialog = ({ aberto, onFechar, paginas, criar }: Props) => {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [entraEm, setEntraEm] = useState<Status>("quero");
  const { estado, livros, tentarDeNovo } = useBuscaDeLivros(q);
  const { adicionar, aMao, ocupado } = useNovoLivro({ paginas, criar });

  const fechar = () => {
    setQ("");
    setEntraEm("quero");
    onFechar();
  };

  const abrirPagina = (livro: Pagina) => {
    fechar();
    navigate(caminhoDaPagina(livro));
  };

  const escolher = async (achado: LivroAchado) => {
    const antes = new Set(paginas.map((p) => p.id));
    const livro = await adicionar(achado, entraEm);
    // Falhou: o aviso já saiu, e a janela fica para tentar de novo.
    if (!livro) return;
    const action = { label: "Abrir", onClick: () => navigate(caminhoDaPagina(livro)) };
    fechar();
    // A lista pode ter mudado entre mostrar o resultado e o clique: aí não entrou nada.
    if (antes.has(livro.id)) toast.info(`«${livro.title}» já está em ${secaoDe(livro)}.`, { action });
    else toast.success(`«${livro.title}» entrou na estante.`, { action });
  };

  const preencherAMao = async () => {
    const livro = await aMao(q.trim(), entraEm);
    if (!livro) return;
    fechar();
    navigate(caminhoDaPagina(livro), { state: { focoNoTitulo: true } });
  };

  const travado = ocupado !== null;

  return (
    // Fechar no meio da gravação deixaria reabrir e pôr o mesmo livro duas vezes.
    <Dialog open={aberto} onOpenChange={(o) => !o && !travado && fechar()}>
      <DialogContent className="max-h-[90vh] max-w-xl gap-3 overflow-y-auto [&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle>Novo livro</DialogTitle>
          <DialogDescription>Capa, autor e páginas vêm de uma base pública de livros. A capa é copiada para o Flow.</DialogDescription>
        </DialogHeader>
        <label className="relative flex items-center">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 size-4 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Nome do livro ou autor"
            placeholder="Nome do livro ou autor"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            disabled={travado}
            className="h-11 rounded-lg border-white/14 bg-white/4 pl-10"
          />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Entra em</span>
          <SegmentedControl<Status>
            aria-label="Entra em"
            size="sm"
            value={entraEm}
            onChange={setEntraEm}
            disabled={travado}
            options={ENTRA_EM.map((s) => ({ value: s, label: statusLabel("livro", s) }))}
          />
        </div>

        <div role="status">
          {estado === "buscando" && <p className={AVISO}>Buscando…</p>}
          {estado === "erro" && <p className={AVISO}>A busca de livros não respondeu</p>}
          {estado === "pronto" && livros.length === 0 && <p className={AVISO}>Nada encontrado com esse nome.</p>}
        </div>
        {estado === "erro" && (
          <Button variant="secondary" size="sm" className="justify-self-start rounded-full" onClick={tentarDeNovo}>
            Tentar de novo
          </Button>
        )}
        {livros.length > 0 && (
          <ul className="flex flex-col gap-0.5">
            {livros.map((l) => {
              const repetido = livroRepetido(paginas, l);
              const adicionando = ocupado === l.chave;
              return (
                <li key={l.chave} className="flex flex-wrap items-center gap-3 rounded-lg p-2.5 hover:bg-white/4">
                  <CapaDoLivro
                    pagina={{ title: l.title, author: l.author, cover: l.capa ? urlDaCapa(l.capa, "M") : null }}
                    urlDe={daBusca}
                    className="w-11 shrink-0 rounded-sm"
                  />
                  <span className="flex min-w-40 flex-1 flex-col gap-0.5">
                    <span className="line-clamp-2 break-words text-sm font-medium text-foreground">{l.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {[l.author, l.ano, l.paginas && paginasNaTela(l.paginas)].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  {repetido && !adicionando ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="ml-auto rounded-full"
                      disabled={travado}
                      aria-label={`Já está em ${secaoDe(repetido)}: ${l.title}`}
                      onClick={() => abrirPagina(repetido)}
                    >
                      Já está em {secaoDe(repetido)}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      className="ml-auto rounded-full"
                      disabled={travado}
                      aria-label={adicionando ? undefined : `Escolher ${l.title}`}
                      onClick={() => void escolher(l)}
                    >
                      {adicionando ? "Adicionando…" : "Escolher"}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex justify-end border-t border-white/7 pt-3">
          <Button variant="outline" size="sm" className="rounded-full" disabled={travado} onClick={() => void preencherAMao()}>
            Preencher à mão
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
