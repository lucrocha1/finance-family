import type { SenhaNova } from "../../hooks/useSenhaNova";
import { problemaDaSenha } from "../../lib/cofre";
import { CampoDaSenhaDoCofre } from "./CampoDaSenhaDoCofre";

const Contagem = ({ senha }: { senha: string }) => {
  const n = [...senha.normalize("NFC")].length;
  const boa = problemaDaSenha(senha) === null;
  return (
    <>
      {n > 0 && <span className={boa ? "text-success" : undefined}>{n === 1 ? "1 caractere." : `${n} caracteres.`} </span>}O mínimo é 16: quatro ou
      cinco palavras são fáceis de lembrar.
    </>
  );
};

export const CamposDaSenhaNova = ({ rotulo, nova, autoFocus }: { rotulo: string; nova: SenhaNova; autoFocus?: boolean }) => (
  <>
    <CampoDaSenhaDoCofre
      rotulo={rotulo}
      tipo="nova"
      valor={nova.senha}
      onChange={(v) => nova.mudar("senha", v)}
      autoFocus={autoFocus}
      erro={nova.erros.senha}
      dica={<Contagem senha={nova.senha} />}
    />
    <CampoDaSenhaDoCofre
      rotulo="Repita a senha"
      tipo="nova"
      valor={nova.repetida}
      onChange={(v) => nova.mudar("repetida", v)}
      erro={nova.erros.repetida}
    />
  </>
);
