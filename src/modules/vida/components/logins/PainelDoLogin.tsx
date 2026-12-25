import { useState, type ReactNode } from "react";
import { format, parseISO } from "date-fns";
import { Copy, ExternalLink, Star, Trash2, X } from "lucide-react";

import { DetailPanel } from "@/components/base/DetailPanel";
import { Button, buttonVariants } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import { useAoEsconder } from "../../hooks/useAoEsconder";
import type { UseLogins } from "../../hooks/useLogins";
import type { ConteudoDoLogin } from "../../lib/cofre";
import { copiarComum, copiarSegredo } from "../../lib/copiar";
import { ENTRA_LABEL, siteCurto, type Aviso, type LoginNaTela } from "../../lib/logins";
import { Pergunta } from "./Janela";
import { Inicial } from "./ListaDeLogins";

const dia = (iso: string | null | undefined) => (iso ? format(parseISO(iso), "dd/MM/yyyy") : null);

const Copiar = ({ rotulo, onClick }: { rotulo: string; onClick: () => void }) => (
  <Button type="button" variant="ghost" size="icon" data-copiar="" aria-label={rotulo} onClick={onClick} className="shrink-0 text-muted-foreground">
    <Copy />
  </Button>
);

const Bloco = ({ rotulo, valor, acoes }: { rotulo: string; valor: ReactNode; acoes?: ReactNode }) => (
  <div className="glass-inner flex items-center gap-2 py-2.5 pl-3.5 pr-2">
    <div className="min-w-0 flex-1">
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <div className="break-words text-sm">{valor}</div>
    </div>
    {acoes}
  </div>
);

/** Uma senha: escondida até pedir. Escondida, ela não está no HTML. */
const Segredo = ({
  rotulo,
  nome,
  valor,
  vendo,
  onVer,
  onCopiar,
  mais,
}: {
  rotulo: string;
  /** "a senha", para os botões. */
  nome: string;
  valor: string;
  vendo: boolean;
  onVer: (sim: boolean) => void;
  onCopiar: () => void;
  mais?: ReactNode;
}) => (
  <Bloco
    rotulo={rotulo}
    valor={
      vendo ? (
        <span className="whitespace-pre-wrap break-all font-mono">{valor}</span>
      ) : (
        <span aria-label="Escondida" className="tracking-widest">
          ••••••••••••
        </span>
      )
    }
    acoes={
      <div className="flex shrink-0 items-center">
        <Button type="button" variant="outline" size="sm" aria-label={`${vendo ? "Esconder" : "Ver"} ${nome}`} onClick={() => onVer(!vendo)}>
          {vendo ? "Esconder" : "Ver"}
        </Button>
        <Copiar rotulo={`Copiar ${nome}`} onClick={onCopiar} />
        {mais}
      </div>
    }
  />
);

const Par = ({ nome, valor }: { nome: string; valor: ReactNode }) => (
  <div className="flex gap-3 text-sm">
    <dt className="w-28 shrink-0 text-muted-foreground">{nome}</dt>
    <dd className="min-w-0 flex-1 whitespace-pre-wrap break-words">{valor}</dd>
  </div>
);

type Props = {
  login: LoginNaTela;
  aviso: Aviso | undefined;
  largo: boolean;
  api: Pick<UseLogins, "salvar" | "favoritar" | "marcarCopia" | "excluir">;
  onEditar: () => void;
  onFechar: () => void;
};

const Corpo = ({ login, aviso, largo, api, onExcluir }: Omit<Props, "onEditar" | "onFechar"> & { onExcluir: () => void }) => {
  const [vendo, setVendo] = useState<"senha" | "anterior" | null>(null);
  const [apagando, setApagando] = useState(false);
  const [gravando, setGravando] = useState(false);
  useAoEsconder(() => setVendo(null));
  const c = login.conteudo;

  // As mudanças de um toque só (sem abrir o formulário).
  const mudar = async (campos: Partial<ConteudoDoLogin>) => {
    if (!c || gravando) return;
    setGravando(true);
    const r = await api.salvar(login.id, login.version, { ...c, ...campos }, login.favorito);
    setGravando(false);
    if (r === "conflito") toast.error("Este login mudou em outro aparelho. Veja como está agora e tente de novo.");
  };
  const copiarSenha = () => {
    if (!c) return;
    void copiarSegredo(c.senha, "Senha copiada.").then((foi) => foi && api.marcarCopia(login.id));
  };
  const excluir = (
    <Button type="button" variant="ghost" className="-ml-4 text-destructive" onClick={onExcluir}>
      Excluir login
    </Button>
  );

  if (!c) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          {login.falhou ? "Este login não abriu: o que está guardado foi danificado ou trocado fora do Flow." : "Abrindo…"}
        </p>
        {login.falhou && excluir}
      </div>
    );
  }
  const trocada = dia(c.senhaTrocadaEm);
  const copiada = dia(login.ultimaCopia);
  return (
    <div className="space-y-3">
      {login.mexido && (
        <p className="text-sm text-warning">O nome ou o site deste login foi mudado fora do Flow. Vale o que está cifrado.</p>
      )}
      <Bloco
        rotulo="Conta"
        valor={c.conta || <span className="text-muted-foreground">Não anotada</span>}
        acoes={c.conta && <Copiar rotulo="Copiar a conta" onClick={() => void copiarComum(c.conta, "Conta copiada.")} />}
      />
      {c.entra === "senha" && (
        <Segredo
          rotulo="Senha"
          nome="a senha"
          valor={c.senha}
          vendo={vendo === "senha"}
          onVer={(sim) => setVendo(sim ? "senha" : null)}
          onCopiar={copiarSenha}
        />
      )}
      {!largo && c.entra === "senha" && (
        <div className="space-y-2">
          {login.site ? (
            // Um link comum: copia no toque e deixa o navegador abrir o site.
            <a
              href={login.site}
              target="_blank"
              rel="noopener noreferrer"
              data-copiar=""
              onClick={copiarSenha}
              className={cn(buttonVariants({ size: "lg" }), "w-full")}
            >
              Copiar a senha e abrir o site
            </a>
          ) : (
            <Button type="button" size="lg" data-copiar="" className="w-full" onClick={copiarSenha}>
              Copiar a senha
            </Button>
          )}
          <p className="text-xs text-muted-foreground">A senha copiada sai da área de transferência depois de 30 segundos, quando o aparelho deixa.</p>
        </div>
      )}
      {aviso && (
        <div className="space-y-1">
          <p className="text-sm text-warning">{aviso.texto}</p>
          <button
            type="button"
            disabled={gravando}
            onClick={() => void mudar({ semAviso: true })}
            className="text-xs text-muted-foreground underline-offset-4 hover:underline"
          >
            Não avisar mais
          </button>
        </div>
      )}
      <dl className="space-y-2.5 pt-1">
        <Par nome="Como entra" valor={ENTRA_LABEL[c.entra]} />
        <Par nome="Duas etapas" valor={c.duasEtapas || "Não tem"} />
        <Par nome="De quem é" valor={c.deQuem || "Minha"} />
        <Par nome="Notas secretas" valor={c.notas || "Nenhuma"} />
        {trocada && <Par nome="Senha trocada" valor={<span className="tabular-nums">{trocada}</span>} />}
        {copiada && <Par nome="Última cópia" valor={<span className="tabular-nums">{copiada}</span>} />}
      </dl>
      {c.senhaAnterior && (
        <Segredo
          rotulo="Senha anterior"
          nome="a senha anterior"
          valor={c.senhaAnterior}
          vendo={vendo === "anterior"}
          onVer={(sim) => setVendo(sim ? "anterior" : null)}
          onCopiar={() => void copiarSegredo(c.senhaAnterior, "Senha anterior copiada.")}
          mais={
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Apagar a senha anterior"
              onClick={() => setApagando(true)}
              className="shrink-0 text-muted-foreground"
            >
              <Trash2 />
            </Button>
          }
        />
      )}
      <div className="border-t border-border pt-2">{excluir}</div>
      {apagando && (
        <Pergunta
          titulo="Apagar a senha anterior?"
          texto="Ela serve para quando o site ainda pede a senha antiga. Não tem volta."
          acao="Apagar"
          grave
          onVoltar={() => setApagando(false)}
          onConfirmar={() => {
            setApagando(false);
            setVendo(null);
            void mudar({ senhaAnterior: "" });
          }}
        />
      )}
    </div>
  );
};

// O login aberto: uma coluna ao lado da lista na tela larga; no celular, a tela inteira.
export const PainelDoLogin = ({ login, aviso, largo, api, onEditar, onFechar }: Props) => {
  const [excluindo, setExcluindo] = useState(false);
  // Só o site conferido (o de dentro do texto cifrado): o do banco pode ter sido trocado por um falso.
  const site = login.conteudo && login.site && (
    <a
      href={login.site}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex max-w-full items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
    >
      <span className="truncate">{siteCurto(login.site)}</span>
      <ExternalLink aria-hidden="true" className="h-3 w-3 shrink-0" />
    </a>
  );
  const acoes = login.conteudo && (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Favorito"
        aria-pressed={login.favorito}
        onClick={() => void api.favoritar(login.id, !login.favorito)}
      >
        <Star className={login.favorito ? "fill-current" : "text-muted-foreground"} />
      </Button>
      <Button type="button" variant="outline" size="sm" onClick={onEditar}>
        Editar
      </Button>
    </>
  );
  const corpo = <Corpo key={login.id} login={login} aviso={aviso} largo={largo} api={api} onExcluir={() => setExcluindo(true)} />;
  const pergunta = excluindo && (
    <Pergunta
      titulo={`Excluir ${login.nome}?`}
      texto="A conta, a senha e as notas deste login somem. Não tem volta."
      acao="Excluir"
      grave
      onVoltar={() => setExcluindo(false)}
      onConfirmar={() => {
        setExcluindo(false);
        // Excluiu: a tela vê que o login não existe mais e fecha o painel.
        void api.excluir(login.id).then((foi) => foi && toast.success("Login excluído."));
      }}
    />
  );

  if (!largo) {
    return (
      <>
        <DetailPanel open onOpenChange={(o) => !o && onFechar()} title={login.nome}>
          <div className="mb-3 flex min-h-10 items-center gap-1">
            <div className="min-w-0 flex-1">{site}</div>
            {acoes}
          </div>
          {corpo}
        </DetailPanel>
        {pergunta}
      </>
    );
  }
  return (
    <aside aria-label={login.nome} className="glass-card space-y-4 rounded-xl p-5">
      <div className="flex items-center gap-1">
        <Inicial nome={login.nome} />
        <div className="ml-2 min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold">{login.nome}</h2>
          {site}
        </div>
        {acoes}
        <Button type="button" variant="ghost" size="icon" aria-label="Fechar" onClick={onFechar} className="-mr-2 text-muted-foreground">
          <X />
        </Button>
      </div>
      {corpo}
      {pergunta}
    </aside>
  );
};
