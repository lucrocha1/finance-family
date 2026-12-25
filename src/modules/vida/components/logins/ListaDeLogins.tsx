import { Copy } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ENTRA_LABEL, siteCurto, type Aviso, type LoginNaTela } from "../../lib/logins";

export const Inicial = ({ nome }: { nome: string }) => (
  <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-white/6 text-sm font-semibold">
    {[...nome][0]}
  </span>
);

const Linha = ({
  login,
  aviso,
  aberto,
  selecionado,
  onAbrir,
  onCopiar,
}: {
  login: LoginNaTela;
  aviso: Aviso | undefined;
  /** O cofre está destravado. */
  aberto: boolean;
  selecionado: boolean;
  onAbrir: () => void;
  onCopiar: () => void;
}) => {
  const c = login.conteudo;
  const site = login.site ? siteCurto(login.site) : "";
  const outroJeito = c && c.entra !== "senha" ? ENTRA_LABEL[c.entra] : null;
  return (
    <li className={cn("flex items-center gap-3 rounded-md pr-2 transition-colors", selecionado ? "bg-white/8" : "hover:bg-white/4")}>
      <button
        type="button"
        onClick={onAbrir}
        aria-current={selecionado || undefined}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-md p-2.5 text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Inicial nome={login.nome} />
        <span className="min-w-0 flex-1">
          <strong className="block truncate text-sm font-semibold">{login.nome}</strong>
          {/* No celular não há a coluna da conta: ela entra embaixo do nome. */}
          <span className="block truncate text-xs text-muted-foreground sm:hidden">{outroJeito || c?.conta || site}</span>
          <span className="hidden truncate text-xs text-muted-foreground sm:block">{site}</span>
        </span>
        <span className="hidden min-w-0 flex-1 truncate text-sm text-muted-foreground sm:block">
          {c ? c.conta : !aberto && <span aria-hidden="true">••••••••</span>}
        </span>
      </button>
      {login.falhou && <Badge variant="destructive">Não abriu</Badge>}
      {aviso && <Badge variant="warning">{aviso.tipo}</Badge>}
      {outroJeito && <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{outroJeito}</span>}
      {c?.entra === "senha" && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-copiar=""
          aria-label={`Copiar senha de ${login.nome}`}
          onClick={onCopiar}
          className="max-sm:h-10 max-sm:w-10 max-sm:border-0 max-sm:bg-transparent max-sm:p-0"
        >
          <Copy className="sm:hidden" />
          <span className="hidden sm:inline">Copiar senha</span>
        </Button>
      )}
    </li>
  );
};

export const ListaDeLogins = ({
  logins,
  avisos,
  aberto,
  selecionado,
  onAbrir,
  onCopiar,
}: {
  logins: LoginNaTela[];
  avisos: Map<string, Aviso>;
  aberto: boolean;
  selecionado: string | null;
  onAbrir: (id: string) => void;
  onCopiar: (l: LoginNaTela) => void;
}) => (
  <ul aria-label="Logins" className="glass-card space-y-0.5 rounded-xl p-2">
    {logins.map((l) => (
      <Linha
        key={l.id}
        login={l}
        aviso={avisos.get(l.id)}
        aberto={aberto}
        selecionado={selecionado === l.id}
        onAbrir={() => onAbrir(l.id)}
        onCopiar={() => onCopiar(l)}
      />
    ))}
  </ul>
);
