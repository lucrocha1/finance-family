import { useCallback, useEffect, useRef, useState } from "react";

import type { ArquivoGuardado, Bytes } from "../lib/cofre";
import type { UseDocumentos } from "./useDocumentos";

type Aberto = { estado: "buscando" | "falhou" } | { estado: "pronto"; bytes: Bytes; url: string | null };

// Os arquivos decifrados do documento aberto. Vivem enquanto quem usa está na tela: fechou, trocou de documento ou
// trancou, os bytes e os endereços vão embora. As fotos vêm sozinhas; o PDF, só quando pedem.
export function useArquivosDoDocumento(documentoId: string, arquivos: ArquivoGuardado[], baixar: UseDocumentos["baixarArquivo"]) {
  const [abertos, setAbertos] = useState<ReadonlyMap<string, Aberto>>(new Map());
  const atuais = useRef(abertos);
  const lista = useRef(arquivos);
  lista.current = arquivos;
  const aCaminho = useRef(new Map<string, Promise<Bytes | null>>());
  const vivo = useRef(true);

  const por = useCallback((id: string, a: Aberto | null) => {
    const antes = atuais.current.get(id);
    if (antes?.estado === "pronto" && antes.url) URL.revokeObjectURL(antes.url);
    const novo = new Map(atuais.current);
    if (a) novo.set(id, a);
    else novo.delete(id);
    atuais.current = novo;
    setAbertos(novo);
  }, []);

  /** Os bytes, ou nulo se não veio ou se já não há quem use. */
  const buscar = useCallback(
    (id: string): Promise<Bytes | null> => {
      const ja = atuais.current.get(id);
      if (ja?.estado === "pronto") return Promise.resolve(ja.bytes);
      const indo = aCaminho.current.get(id);
      if (indo) return indo;
      const arquivo = lista.current.find((a) => a.id === id);
      if (!arquivo) return Promise.resolve(null);
      por(id, { estado: "buscando" });
      const pedido: Promise<Bytes | null> = baixar(documentoId, arquivo)
        .then(
          (bytes) => {
            if (!vivo.current) return null;
            const url = arquivo.tipo === "image/jpeg" ? URL.createObjectURL(new Blob([bytes], { type: arquivo.tipo })) : null;
            por(id, { estado: "pronto", bytes, url });
            return bytes;
          },
          () => {
            if (vivo.current) por(id, { estado: "falhou" });
            return null;
          },
        )
        .finally(() => aCaminho.current.delete(id));
      aCaminho.current.set(id, pedido);
      return pedido;
    },
    [documentoId, baixar, por],
  );

  useEffect(() => {
    vivo.current = true;
    const pedidos = aCaminho.current;
    return () => {
      vivo.current = false;
      for (const a of atuais.current.values()) if (a.estado === "pronto" && a.url) URL.revokeObjectURL(a.url);
      atuais.current = new Map();
      pedidos.clear();
    };
  }, []);

  const ids = arquivos.map((a) => a.id).join();
  useEffect(() => {
    for (const a of lista.current) if (a.tipo === "image/jpeg" && !atuais.current.has(a.id)) void buscar(a.id);
    // O que saiu do documento sai daqui também.
    for (const id of atuais.current.keys()) if (!lista.current.some((a) => a.id === id)) por(id, null);
  }, [ids, buscar, por]);

  const pronto = (id: string) => {
    const a = abertos.get(id);
    return a?.estado === "pronto" ? a : null;
  };
  return {
    estado: (id: string) => abertos.get(id)?.estado ?? "parado",
    /** Só foto tem. */
    url: (id: string) => pronto(id)?.url ?? null,
    bytes: (id: string) => pronto(id)?.bytes ?? null,
    buscar,
    /** Veio, mas o navegador não conseguiu mostrar. */
    naoAbriu: (id: string) => por(id, { estado: "falhou" }),
  };
}
export type ArquivosDoDocumento = ReturnType<typeof useArquivosDoDocumento>;
