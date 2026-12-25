import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { useCofre } from "../../hooks/useCofre";
import type { UseLogins } from "../../hooks/useLogins";
import { useSenhaNova } from "../../hooks/useSenhaNova";
import { mensagemDoErro, trocarSenha, type CamposDaSenha, type RegistroDoCofre } from "../../lib/cofre";
import { avisarMudanca } from "./avisoDoCofre";
import { CampoDaSenhaDoCofre, UsuarioDoCofre } from "./CampoDaSenhaDoCofre";
import { CamposDaSenhaNova } from "./CamposDaSenhaNova";
import { Janela } from "./Janela";

export const JanelaTrocarSenha = ({
  onFechar,
  cofre,
  mudarCofre,
}: {
  onFechar: () => void;
  cofre: RegistroDoCofre;
  mudarCofre: UseLogins["mudarCofre"];
}) => {
  const { trancarOutras } = useCofre();
  const nova = useSenhaNova();
  const [atual, setAtual] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const trocar = async (e: FormEvent) => {
    e.preventDefault();
    const senha = ocupado ? null : nova.conferir();
    if (!senha) return;
    setOcupado(true);
    try {
      let campos: CamposDaSenha;
      try {
        campos = await trocarSenha(atual, senha, cofre);
      } catch (x) {
        return setErro(mensagemDoErro(x));
      }
      const r = await mudarCofre(cofre, campos);
      if (!avisarMudanca(r)) return;
      if (r === "ok") {
        trancarOutras();
        toast.success("Senha do cofre trocada. O código de recuperação continua valendo.");
      }
      onFechar();
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Janela titulo="Trocar a senha do cofre" descricao="Os logins não mudam, e o código de recuperação continua valendo." onFechar={onFechar}>
      <form onSubmit={(e) => void trocar(e)} className="grid grid-cols-1 gap-4">
        <UsuarioDoCofre />
        <CampoDaSenhaDoCofre
          rotulo="Senha atual do cofre"
          tipo="atual"
          valor={atual}
          onChange={(v) => {
            setAtual(v);
            setErro(null);
          }}
          autoFocus
          erro={erro}
        />
        <CamposDaSenhaNova rotulo="Senha nova do cofre" nova={nova} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={ocupado}>
            {ocupado ? "Trocando…" : "Trocar a senha"}
          </Button>
        </div>
      </form>
    </Janela>
  );
};
