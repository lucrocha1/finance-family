// O que o service worker nunca guarda: o cofre e os logins (Vida). O texto já vem cifrado, mas uma cópia no
// aparelho sobreviveria ao "Apagar o cofre".
const TABELAS = ["vaults", "logins"];

export const foraDoCache = (url: URL): boolean => TABELAS.some((t) => url.pathname === `/rest/v1/${t}`);
