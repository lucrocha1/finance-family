import { useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { avisarEFicar, useAvisoSeSumir } from "../../hooks/useAvisoSeSumir";
import { useCofre } from "../../hooks/useCofre";
import type { UseCofreDaTela } from "../../hooks/useLinhasDoCofre";
import { useSenhaNova } from "../../hooks/useSenhaNova";
import { mensagemDoErro, trocarSenha, type CamposDaSenha, type RegistroDoCofre } from "../../lib/cofre";
import { avisarMudanca } from "./avisoDoCofre";
import { CampoDaSenhaDoCofre, UsuarioDoCofre } from "./CampoDaSenhaDoCofre";
import { CamposDaSenhaNova } from "./CamposDaSenhaNova";
import { Janela } from "./Janela";

const DUVIDA = "A conexão caiu, e não dá para saber qual senha do cofre vale. Se a nova não abrir, use a antiga.";

export const JanelaTrocarSenha = ({
  onFechar,
  usarCofre,
  mudarCofre,
}: {
  onFechar: () => void;
  usarCofre: UseCofreDaTela["usarCofre"];
  mudarCofre: UseCofreDaTela["mudarCofre"];
}) => {
  const { trancarOutras } = useCofre();
  const nova = useSenhaNova();
  const [atual, setAtual] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const [incerto, setIncerto] = useState(false);
  // A troca que já foi mandada: se a resposta se perdeu, tentar de novo confere a mesma, em vez de fazer outra.
  const mandada = useRef<{ atual: string; senha: string; base: RegistroDoCofre; campos: CamposDaSenha } | null>(null);
  const saida = useAvisoSeSumir(incerto && !ocupado ? DUVIDA : null);

  const trocar = async (e: FormEvent) => {
    e.preventDefault();
    const senha = ocupado ? null : nova.conferir();
    if (!senha) return;
    setOcupado(true);
    try {
      let troca = mandada.current;
      if (troca?.atual !== atual || troca.senha !== senha) {
        try {
          troca = await usarCofre(async (base) => ({ atual, senha, base, campos: await trocarSenha(atual, senha, base) }));
        } catch (x) {
          return setErro(mensagemDoErro(x));
        }
        mandada.current = troca;
      }
      const r = await mudarCofre(troca.base, troca.campos);
      avisarMudanca(r);
      if (r === "ok") {
        trancarOutras();
        toast.success("Senha do cofre trocada. O código de recuperação continua valendo.");
      }
      if (saida.sumiu()) {
        if (r === "incerto") avisarEFicar(DUVIDA);
        return;
      }
      setIncerto(r === "incerto");
      if (r === "erro" || r === "incerto") return;
      saida.decidir();
      onFechar();
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Janela titulo="Trocar a senha do cofre" descricao="Os logins e os documentos não mudam, e o código de recuperação continua valendo." onFechar={() => !ocupado && onFechar()}>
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
        {incerto && (
          <p role="alert" className="text-sm text-warning">
            A conexão caiu, e não dá para saber qual senha vale, a nova ou a antiga. Tente de novo para conferir.
          </p>
        )}
        <div className="flex justify-end gap-2">
          {/* Trocando, cancelar não cancelaria: a mudança já está indo para o banco. */}
          <Button type="button" variant="ghost" disabled={ocupado} onClick={onFechar}>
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
