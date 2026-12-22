import { useCallback, useEffect, useRef, useState } from "react";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { requireUser } from "@/lib/authGuard";
import { caminhoDoArquivo, ehArquivo, erroNaImagem, LIMITE_DE_IMAGEM, srcDoArquivo } from "../lib/arquivos";
import { reduzirImagem } from "../lib/imagem";

const BUCKET = "conhecimento";
const VALIDADE_S = 3600;
const RENOVAR_ANTES_MS = 5 * 60 * 1000;
const EXTENSAO: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };

// Memória do módulo, a mesma para todas as telas: caminho -> URL assinada e quando vence.
const memoria = new Map<string, { url: string; vence: number }>();
const fila = new Set<string>();
const emVoo = new Set<string>();
const ouvintes = new Set<() => void>();
// Caminho que não voltou (erro, offline, objeto sumido): espera antes de pedir de novo.
const ESPERA_APOS_FALHA_MS = 30_000;
const falhou = new Map<string, number>();
let agendado = false;

async function pedir(caminhos: string[]) {
  caminhos.forEach((c) => emVoo.add(c));
  try {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(caminhos, VALIDADE_S);
    if (!error && data) {
      const vence = Date.now() + VALIDADE_S * 1000;
      for (const item of data) if (item.path && item.signedUrl) memoria.set(item.path, { url: item.signedUrl, vence });
    }
  } catch {
    // sem URL: a imagem fica sem aparecer
  } finally {
    let chegou = false;
    const agora = Date.now();
    for (const c of caminhos) {
      emVoo.delete(c);
      const guardada = memoria.get(c);
      if (guardada && guardada.vence - agora > RENOVAR_ANTES_MS) {
        chegou = true;
        falhou.delete(c);
      } else if (!guardada) falhou.set(c, agora);
      else falhou.set(c, agora);
    }
    if (chegou) ouvintes.forEach((f) => f());
  }
}

function agendar() {
  if (agendado) return;
  agendado = true;
  const rodar = () => {
    agendado = false;
    const lote = Array.from(fila);
    fila.clear();
    if (lote.length > 0) void pedir(lote);
  };
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(rodar);
  else setTimeout(rodar, 0);
}

function querer(caminho: string) {
  if (fila.has(caminho) || emVoo.has(caminho)) return;
  const quando = falhou.get(caminho);
  if (quando !== undefined && Date.now() - quando < ESPERA_APOS_FALHA_MS) return;
  fila.add(caminho);
  agendar();
}

export function useArquivos() {
  const { user } = useAuth();
  const [, setVersao] = useState(0);
  const usados = useRef(new Set<string>());

  useEffect(() => {
    const aviso = () => setVersao((v) => v + 1);
    ouvintes.add(aviso);
    const renovar = setInterval(() => {
      const agora = Date.now();
      for (const c of usados.current) {
        const guardada = memoria.get(c);
        if (guardada && guardada.vence - agora < RENOVAR_ANTES_MS) querer(c);
      }
    }, 60_000);
    return () => {
      ouvintes.delete(aviso);
      clearInterval(renovar);
    };
  }, []);

  const urlDe = useCallback((src: string | null | undefined): string | undefined => {
    if (!src) return undefined;
    if (!ehArquivo(src)) return src;
    const caminho = caminhoDoArquivo(src);
    usados.current.add(caminho);
    const guardada = memoria.get(caminho);
    if (!guardada) querer(caminho);
    return guardada?.url;
  }, []);

  /** `avisar: false`: quem chama tem o que pôr no lugar da imagem, e a falha não interessa à pessoa. */
  const enviar = useCallback(async (f: File, { avisar = true }: { avisar?: boolean } = {}): Promise<string | null> => {
    const falhar = (mensagem: string) => {
      if (avisar) toast.error(mensagem);
      return null;
    };
    const erro = erroNaImagem(f);
    if (erro) return falhar(erro);
    if (!avisar && !user?.id) return null;
    const dono = requireUser(user?.id);
    if (!dono) return null;
    const blob = await reduzirImagem(f);
    if (blob.size > LIMITE_DE_IMAGEM) return falhar("A imagem passa de 5 MB.");
    const caminho = `${dono.userId}/${crypto.randomUUID()}.${EXTENSAO[blob.type] ?? "webp"}`;
    const { error } = await supabase.storage.from(BUCKET).upload(caminho, blob, { contentType: blob.type });
    if (error) return falhar("Não deu para enviar a imagem. Tente de novo.");
    return srcDoArquivo(caminho);
  }, [user?.id]);

  const apagar = useCallback(async (src: string): Promise<void> => {
    if (!ehArquivo(src)) return;
    const caminho = caminhoDoArquivo(src);
    const { error } = await supabase.storage.from(BUCKET).remove([caminho]);
    if (error) {
      toast.error("Não deu para apagar a imagem.");
      return;
    }
    memoria.delete(caminho);
  }, []);

  return { urlDe, enviar, apagar };
}
