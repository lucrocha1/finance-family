type ContextoDeAudio = typeof AudioContext;

// Um contexto só, criado no toque em Começar: Safari/iOS (e o Chrome sem interação) o deixam
// "suspended" se nascer sem um gesto do usuário, e o sino sairia mudo.
let contexto: AudioContext | null = null;

function obterContexto(): AudioContext | null {
  if (contexto && contexto.state !== "closed") return contexto;
  const Contexto: ContextoDeAudio | undefined =
    typeof window === "undefined"
      ? undefined
      : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: ContextoDeAudio }).webkitAudioContext);
  if (!Contexto) return null;
  contexto = new Contexto();
  return contexto;
}

/** Chamar dentro de um toque do usuário (Começar): cria o contexto e o destrava, com um ruído de ganho zero. */
export function prepararSino(): void {
  // No iPhone o Web Audio segue a chave de silenciar; "playback" faz o sino sair mesmo com ela ligada
  // (Safari 17+; onde a API não existe, nada acontece).
  try {
    const sessao = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (sessao) sessao.type = "playback";
  } catch {
    // Sem audioSession.
  }
  try {
    const ctx = obterContexto();
    if (!ctx) return;
    void ctx.resume?.()?.catch?.(() => {});
    const osc = ctx.createOscillator();
    const ganho = ctx.createGain();
    ganho.gain.value = 0;
    osc.connect(ganho);
    ganho.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.01);
  } catch {
    // Sem Web Audio: nada a preparar.
  }
}

// Tom curto e suave pelo Web Audio (sem arquivo de som). Sem Web Audio, não faz nada.
export function tocarSino(): void {
  try {
    const ctx = obterContexto();
    if (!ctx) return;
    void ctx.resume?.()?.catch?.(() => {});
    const osc = ctx.createOscillator();
    const ganho = ctx.createGain();
    const t = ctx.currentTime;
    osc.type = "sine";
    osc.frequency.value = 784;
    ganho.gain.setValueAtTime(0.0001, t);
    ganho.gain.exponentialRampToValueAtTime(0.25, t + 0.05);
    ganho.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    osc.connect(ganho);
    ganho.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 1.9);
  } catch {
    // Sem som: o aviso na tela basta.
  }
}

export function vibrar(): void {
  try {
    navigator.vibrate?.([200, 100, 200]);
  } catch {
    // Sem vibração neste aparelho.
  }
}
