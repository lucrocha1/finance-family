// O que o service worker nunca guarda: o cofre, os logins, os documentos e os arquivos deles (Vida). O conteúdo já
// vem cifrado, mas uma cópia no aparelho sobreviveria ao "Apagar o cofre".
const TABELAS = ["vaults", "logins", "documents", "document_trash"];
const ARQUIVOS = /^\/storage\/v1\/(?:[^/]+\/)*documentos(?:\/|$)/;

export const foraDoCache = (url: URL): boolean => TABELAS.some((t) => url.pathname === `/rest/v1/${t}`) || ARQUIVOS.test(url.pathname);
