// A stand-in AudioContext for tests: silent, but it counts what is started and never let go.
interface Source { ends: number; connected: boolean }

export function fakeContext(): {
  ctx: AudioContext;
  advance: (dt: number) => void;
  /** Sources with no end in sight. */
  endless: () => number;
  /** Sources not yet disconnected. */
  connected: () => number;
  started: () => number;
  /** The most sources ever connected at once. */
  most: () => number;
} {
  const sources: Source[] = [];
  let time = 0;
  let most = 0;
  const live = (): Source[] => sources.filter((s) => s.connected);
  const param = (): object => {
    const p: Record<string, unknown> = { value: 0 };
    for (const k of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'setValueCurveAtTime', 'cancelScheduledValues']) {
      p[k] = () => p;
    }
    return p;
  };
  const node = (): Record<string, unknown> => {
    const n: Record<string, unknown> = { connect: (to: unknown) => to, disconnect: () => undefined };
    for (const k of ['gain', 'frequency', 'detune', 'Q', 'pan', 'threshold', 'knee', 'ratio', 'attack', 'release']) n[k] = param();
    return n;
  };
  const source = (): object => {
    const s: Source = { ends: Infinity, connected: false };
    return Object.assign(node(), {
      start: () => {
        s.connected = true;
        sources.push(s);
        most = Math.max(most, live().length);
      },
      stop: (t: number) => { s.ends = t; },
      disconnect: () => { s.connected = false; },
    });
  };
  const ctx = {
    state: 'running', sampleRate: 100, destination: node(),
    get currentTime() { return time; },
    createGain: node, createBiquadFilter: node, createStereoPanner: node, createConvolver: node,
    createWaveShaper: node, createDynamicsCompressor: node, createOscillator: source, createBufferSource: source,
    createBuffer: (channels: number, length: number, rate: number) => {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { duration: length / rate, getChannelData: (c: number) => data[c] };
    },
    resume: () => Promise.resolve(), suspend: () => Promise.resolve(),
  };
  return {
    ctx: ctx as unknown as AudioContext,
    advance: (dt) => { time += dt; },
    endless: () => live().filter((s) => s.ends === Infinity).length,
    connected: () => live().length,
    started: () => sources.length,
    most: () => most,
  };
}
