import type { ConteudoDoDocumento } from "@/modules/vida/lib/cofre";

// Um documento e um arquivo inventados, gravados em 26/12/2026 no cofre fixo (vidaCofreFixo.ts) por uma conta
// à parte, feita só com o que está no desenho. Não regerar: eles provam que o que foi guardado antes continua abrindo.
export const CONTEUDO_DO_DOCUMENTO_FIXO: ConteudoDoDocumento = {
  numero: "00.000.000-0",
  emissao: "2020-02-29",
  notas: "linha 1\nção 🪪",
  arquivos: [{ id: "30000000-0000-4000-8000-000000000044", nome: "Frente", tipo: "image/jpeg", tamanho: 12 }],
};
export const DOCUMENTO_FIXO = {
  id: "20000000-0000-4000-8000-000000000043",
  version: 2,
  content: "JWAfXaOnx+MlI6M3im7jKAeWoWyG3gpjHpaTIpv89ZuO8k492FTabEw6mAP51u47KYNsai2L1G0Zm4Z6f8o7GiT0Hf0tOGeMJNvLpmT+BD5kiqsUH66dGOOHwUSfiuFzYAzOnFU6n473dZd/oIrtHs+wsBsXHqpeoirzuIDxxdSq2pjtlhwnCEHQPqjI78yiD7+HJpSqIAvKWu0FTJ2wLyiM2mPX+R0ixh/Ft7zoee8ena6g9tsAsnUSrQ87cTzuqDPsal42Si1U/VEUEIZedA==",
  content_iv: "bKRDISCFYyEXhney",
};
/** O que está no armazenamento, em base64, e o que tem dentro. */
export const ARQUIVO_FIXO = "AZctr3GVgLFSU5Nud5m6nWeMjxmcBxE4/PIiioR1Rgde3zyYYB8tDlE=";
export const BYTES_DO_ARQUIVO_FIXO = [255, 216, 255, 224, 1, 2, 3, 4, 0, 128, 255, 217];
