import { useState } from "react";

import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { LivroParaEscolher } from "../../hooks/useAnotacoes";
import { useEnvioUnico } from "../../hooks/useEnvioUnico";
import { Janela } from "../Janela";

type Props = {
  aberta: boolean;
  livros: LivroParaEscolher[];
  onEscolher(id: string): Promise<boolean>;
  onFechar(): void;
};

const contem = (livro: LivroParaEscolher, busca: string) =>
  `${livro.title} ${livro.author ?? ""}`.toLocaleLowerCase("pt-BR").includes(busca.trim().toLocaleLowerCase("pt-BR"));

const Corpo = ({ livros, onEscolher, onFechar }: Omit<Props, "aberta">) => {
  const [busca, setBusca] = useState("");
  // Como estava ao tocar: o livro sai da lista antes de o banco responder.
  const [deOutra, setDeOutra] = useState<LivroParaEscolher | null>(null);
  const { enviando, enviar } = useEnvioUnico();

  const trazer = async (id: string) => {
    if (await enviar(() => onEscolher(id))) onFechar();
  };

  if (deOutra) {
    return (
      <div className="space-y-3">
        <p className="text-sm font-medium text-foreground [overflow-wrap:anywhere]">{deOutra.title}</p>
        <p className="text-sm text-muted-foreground">Este livro está em {deOutra.emOutra}. Trazer para cá?</p>
        <DialogFooter className="gap-2">
          <Button type="button" variant="ghost" className="h-11" onClick={() => setDeOutra(null)}>
            Cancelar
          </Button>
          <Button type="button" className="h-11" disabled={enviando} onClick={() => void trazer(deOutra.id)}>
            Trazer para cá
          </Button>
        </DialogFooter>
      </div>
    );
  }

  const achados = livros.filter((l) => contem(l, busca));
  return (
    <div className="space-y-3">
      <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
        Buscar livro
        <Input value={busca} onChange={(e) => setBusca(e.target.value)} className="h-11 text-sm text-foreground" />
      </label>
      {achados.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {livros.length === 0 ? "Nenhum livro para escolher. Cadastre em Conhecimento > Livros." : "Nenhum livro com esse nome."}
        </p>
      ) : (
        <ul className="max-h-72 space-y-1 overflow-y-auto">
          {achados.map((l) => (
            <li key={l.id}>
              <button
                type="button"
                disabled={enviando}
                onClick={() => (l.emOutra ? setDeOutra(l) : void trazer(l.id))}
                className="glass-inner block min-h-11 w-full rounded-lg px-3 py-2 text-left text-sm text-foreground [overflow-wrap:anywhere]"
              >
                {l.title}
                {(l.author || l.emOutra) && (
                  <span className="block text-xs text-muted-foreground">
                    {[l.author, l.emOutra && `em ${l.emOutra}`].filter(Boolean).join(" · ")}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const EscolherLivroDialog = ({ aberta, onFechar, ...props }: Props) => (
  <Janela aberta={aberta} titulo="Escolher em Livros" descricao="Busque um livro seu para ligar a esta matéria." onFechar={onFechar}>
    <Corpo {...props} onFechar={onFechar} />
  </Janela>
);
