// Every sound in the game, synthesised on the fly with the Web Audio API: no audio files, no
// network. Mining is a dull thud, a break is a scatter of noise, a cinder chimes, the turn is a
// low wooden groan under a wash of dust, and the lantern's last gasps are a warning beep.
let ctx = null;
let master = null;
let noiseBuffer = null;

function ensure() {
  if (ctx) return ctx;
  const Ctor = window.AudioContext ?? window.webkitAudioContext;
  if (!Ctor) return null;
  ctx = new Ctor();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  return ctx;
}

/** One filtered noise burst: the body of most of the game's sounds. */
function noise(duration, frequency, gain, type = 'lowpass') {
  const c = ensure();
  if (!c) return;
  const source = c.createBufferSource();
  source.buffer = noiseBuffer;
  const filter = c.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  const amp = c.createGain();
  amp.gain.setValueAtTime(gain, c.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + duration);
  source.connect(filter).connect(amp).connect(master);
  source.start();
  source.stop(c.currentTime + duration);
}

/** One short tone, with an optional glide. */
function tone(freq, duration, gain, type = 'sine', glide = 0) {
  const c = ensure();
  if (!c) return;
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, c.currentTime);
  if (glide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * glide), c.currentTime + duration);
  const amp = c.createGain();
  amp.gain.setValueAtTime(0.0001, c.currentTime);
  amp.gain.exponentialRampToValueAtTime(gain, c.currentTime + 0.01);
  amp.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + duration);
  osc.connect(amp).connect(master);
  osc.start();
  osc.stop(c.currentTime + duration + 0.02);
}

export function createAudio() {
  return {
    /** Called from the first click or keypress, since browsers want a gesture. */
    unlock() {
      const c = ensure();
      if (c && c.state === 'suspended') c.resume();
    },
    dig(hardness) {
      noise(0.07, 900 - hardness * 300, 0.16);
    },
    breakBlock(hardness) {
      noise(0.22, 1600 - hardness * 500, 0.3);
      tone(150 - hardness * 30, 0.12, 0.1, 'triangle', 0.6);
    },
    place() {
      noise(0.09, 2400, 0.12, 'bandpass');
      tone(320, 0.06, 0.06, 'square');
    },
    cinder() {
      tone(660, 0.5, 0.16, 'sine', 1.5);
      tone(990, 0.7, 0.1, 'sine', 1.5);
      noise(0.5, 4200, 0.08, 'highpass');
    },
    turn() {
      tone(70, 1.6, 0.22, 'sine', 0.7);
      noise(1.4, 380, 0.22, 'lowpass');
    },
    warn() {
      tone(420, 0.12, 0.08, 'triangle');
      tone(320, 0.16, 0.07, 'triangle');
    },
    hurt() {
      noise(0.3, 500, 0.35);
      tone(110, 0.25, 0.16, 'sawtooth', 0.5);
    },
    win() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.6, 0.14, 'sine'), i * 130));
      noise(0.9, 5000, 0.06, 'highpass');
    },
    lose() {
      [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.7, 0.14, 'triangle', 0.8), i * 170));
    },
  };
}
