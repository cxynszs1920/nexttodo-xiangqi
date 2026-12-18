/**
 * 纯 Web Audio 合成音效，不加载任何外部资源（插件页面不能从网络加载脚本/图片）。
 * 音效：落子、吃子、将军、胜负、按钮。用户可在设置里关闭。
 */

let ctx: AudioContext | null = null;
let enabled = true;

export function setSound(on: boolean): void {
  enabled = on;
}

function audio(): AudioContext | null {
  if (!enabled) return null;
  try {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** 木头敲击：短促的带通噪声 + 低频正弦，模拟棋子落在木盘上的声音。 */
function knock(freq: number, duration: number, gainValue: number, noise: boolean): void {
  const c = audio();
  if (!c) return;
  const now = c.currentTime;

  const osc = c.createOscillator();
  const oscGain = c.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.5), now + duration);
  oscGain.gain.setValueAtTime(gainValue, now);
  oscGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(oscGain).connect(c.destination);
  osc.start(now);
  osc.stop(now + duration);

  if (noise) {
    const len = Math.floor(c.sampleRate * duration);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = freq * 2;
    bp.Q.value = 0.8;
    const nGain = c.createGain();
    nGain.gain.value = gainValue * 0.5;
    src.connect(bp).connect(nGain).connect(c.destination);
    src.start(now);
  }
}

/** 一串上行/下行音，用于将军与胜负。 */
function toneSeq(notes: number[], step: number, duration: number, gainValue: number): void {
  const c = audio();
  if (!c) return;
  const start = c.currentTime;
  notes.forEach((freq, i) => {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = "triangle";
    osc.frequency.value = freq;
    const t = start + i * step;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gainValue, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g).connect(c.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  });
}

export type SoundName = "move" | "capture" | "check" | "win" | "lose" | "select";

export function play(name: SoundName): void {
  switch (name) {
    case "move":
      knock(420, 0.09, 0.35, true);
      break;
    case "capture":
      knock(300, 0.13, 0.5, true);
      break;
    case "select":
      knock(620, 0.05, 0.18, false);
      break;
    case "check":
      toneSeq([660, 880, 660], 0.09, 0.18, 0.22);
      break;
    case "win":
      toneSeq([523, 659, 784, 1047], 0.13, 0.3, 0.24);
      break;
    case "lose":
      toneSeq([440, 370, 294], 0.16, 0.32, 0.2);
      break;
  }
}
