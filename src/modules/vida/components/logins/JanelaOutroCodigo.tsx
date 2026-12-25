import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import type { UseLogins } from "../../hooks/useLogins";
import { gerarOutroCodigo, mensagemDoErro, type RegistroDoCofre } from "../../lib/cofre";
import { avisarMudanca } from "./avisoDoCofre";
import { CampoDaSenhaDoCofre, UsuarioDoCofre } from "./CampoDaSenhaDoCofre";
import { JanelaDoCodigo } from "./CodigoDeRecuperacao";
import { Janela } from "./Janela";

// Pede a senha mesmo com o cofre aberto: a chave em memória não pode ser copiada para outro embrulho.
export const JanelaOutroCodigo = ({
  onFechar,
  cofre,
  mudarCofre,
}: {
  onFechar: () => void;
  cofre: RegistroDoCofre;
  mudarCofre: UseLogins["mudarCofre"];
}) => {
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [feito, setFeito] = useState<(Awaited<ReturnType<typeof gerarOutroCodigo>> & { base: RegistroDoCofre }) | null>(null);

  const gerar = async (e: FormEvent) => {
    e.preventDefault();
    if (ocupado) return;
    setOcupado(true);
    try {
      setFeito({ ...(await gerarOutroCodigo(senha, cofre)), base: cofre });
    } catch (x) {
      setErro(mensagemDoErro(x));
    } finally {
      setOcupado(false);
    }
  };

  const gravar = async () => {
    if (!feito) return;
    setOcupado(true);
    const r = await mudarCofre(feito.base, feito.campos);
    setOcupado(false);
    if (!avisarMudanca(r)) return;
    if (r === "ok") toast.success("Código trocado. O antigo não vale mais.");
    onFechar();
  };

  if (feito) {
    return (
      <JanelaDoCodigo
        codigo={feito.codigo}
        gravando={ocupado}
        sair="Sair sem trocar"
        aviso="O código ainda não foi trocado. Se sair, continua valendo o antigo."
        descricao="Este é o código novo. O antigo deixa de valer quando você confirmar."
        onConfirmado={() => void gravar()}
        onFechar={onFechar}
      />
    );
  }
  return (
    <Janela titulo="Gerar outro código" descricao="Para quando o papel sumiu ou alguém viu. A senha do cofre não muda." onFechar={onFechar}>
      <form onSubmit={(e) => void gerar(e)} className="grid grid-cols-1 gap-4">
        <UsuarioDoCofre />
        <CampoDaSenhaDoCofre
          rotulo="Senha do cofre"
          tipo="atual"
          valor={senha}
          onChange={(v) => {
            setSenha(v);
            setErro(null);
          }}
          autoFocus
          erro={erro}
        />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={ocupado}>
            {ocupado ? "Gerando…" : "Gerar o código"}
          </Button>
        </div>
      </form>
    </Janela>
  );
};
