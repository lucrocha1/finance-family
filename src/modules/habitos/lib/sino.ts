type ContextoDeAudio = typeof AudioContext;

// Tom curto e suave pelo Web Audio (sem arquivo de som). Sem Web Audio, não faz nada.
export function tocarSino(): void {
  try {
    const Contexto: ContextoDeAudio | undefined =
      typeof window === "undefined"
        ? undefined
        : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: ContextoDeAudio }).webkitAudioContext);
    if (!Contexto) return;
    const ctx = new Contexto();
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
    osc.onended = () => void ctx.close().catch(() => {});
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
