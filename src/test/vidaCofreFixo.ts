import type { ConteudoDoLogin, RegistroDoCofre } from "@/modules/vida/lib/cofre";

// Um cofre inventado, gravado em 25/12/2026 com a primeira versão do formato (flow-cofre/v1). Não regerar:
// ele prova que o que foi guardado antes continua abrindo.
export const SENHA_FIXA = "sabiá canta no quintal 7";
export const CODIGO_FIXO = "QS8K7DYYVJLJEWAWU8SZ8WDZR4GL4XDH";
export const REGISTRO_FIXO: RegistroDoCofre = {
  id: "0ebff127-a128-4b5a-8487-ad1756c71193",
  kdf_iterations: 600000,
  password_salt: "SwQUG/zFdfj/nx6O9x8AMQ==",
  password_wrapped_key: "8y5CGZQz83lYOfL+tZhDr7MerfgCX3FFdsGjj9aIABhlLjN6mmdVI+OtxyesQQCx",
  password_iv: "32ttVgjqQxzqbrTE",
  recovery_salt: "zF73sgXsfP/9jESpNAVSaA==",
  recovery_wrapped_key: "oJ0drwqIHJc0WIPsmLu+qO8eaGzIdTLL0CXZRWzu3VqwzakaMFKbJ9Q7FSoqGMK8",
  recovery_iv: "iTUz9LeEdfYgTQlX",
  version: 1
};
export const CONTEUDO_FIXO: ConteudoDoLogin = {
  nome: "Exemplo",
  site: "https://exemplo.com",
  conta: "voce@exemplo.com",
  entra: "senha",
  senha: "  açúcar-Mel-31 🔑 ",
  senhaTrocadaEm: "2026-12-25",
  senhaAnterior: "antiga",
  duasEtapas: "SMS",
  deQuem: "",
  notas: "linha 1\nlinha 2",
  semAviso: false
};
export const LOGIN_FIXO = {
  id: "20000000-0000-4000-8000-000000000042",
  version: 3,
  content: "2KuSgMExf2Bw006Nzzux1ivuh846N3/ZcmWc+XmPVOtckXBYV5FSA8DkQ0FEmUbtqIVgbN0oUOEDk+OsoIL7F4/ud4CNM4B2H8Ee7BZ3BpJJXjcO9bbLpuL8ivVxBY9Skaj3DDNe+he7AlOuR3T46r7ga2FFK/A7ZlkG1DybW882ziCNTeFFyilByMaA+pfTi7hFLb165HkDU8h+hfQMySE4miW151cepJF5R5PWaRslp0dkFmTdpF5OlrxGmGQ/ofe3r257QpbIo/XrAXWYqdx59COv+Wq3StRs70d0OOnTkSpxo5jF8J+geVfFA+ng3tOY4jcKfAm1qtBQ/lpmSDuT0RULC543QRzphrKTVX009JAK8vfCy2ZbaaCrkhL0J3aOeD5z7bqudKy08QrA0LhNeIN5063eUKkDQwZYjG4YAvjwCf7GP9efX0z/veUQ",
  content_iv: "s6pLI1GnUvoOmH6T"
};
