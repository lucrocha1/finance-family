import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { prepararSino } from "@/modules/habitos/lib/sino";

const ordem: string[] = [];

class AudioFalso {
  state = "running";
  currentTime = 0;
  destination = {};
  constructor() {
    ordem.push("contexto");
  }
  resume() {
    ordem.push("resume");
    return Promise.resolve();
  }
  createOscillator() {
    return { connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
  }
  createGain() {
    return { gain: { value: 1 }, connect: vi.fn() };
  }
}

describe("prepararSino", () => {
  beforeEach(() => {
    ordem.length = 0;
    vi.stubGlobal("AudioContext", AudioFalso);
    Object.defineProperty(window, "AudioContext", { value: AudioFalso, configurable: true });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    Object.defineProperty(navigator, "audioSession", { value: undefined, configurable: true });
  });

  it("põe a sessão de áudio em playback quando a API existe, antes de criar o contexto", () => {
    const sessao = {
      _tipo: "auto",
      get type() {
        return this._tipo;
      },
      set type(v: string) {
        ordem.push("tipo");
        this._tipo = v;
      },
    };
    Object.defineProperty(navigator, "audioSession", { value: sessao, configurable: true });
    prepararSino();
    expect(sessao.type).toBe("playback");
    expect(ordem[0]).toBe("tipo");
  });

  it("não quebra onde navigator.audioSession não existe", () => {
    Object.defineProperty(navigator, "audioSession", { value: undefined, configurable: true });
    expect(() => prepararSino()).not.toThrow();
  });
});
