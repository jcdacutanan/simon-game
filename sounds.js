// Every sound is made live with the Web Audio API, so there are no files to load.
const sfx = (() => {
  // D minor pentatonic: any order of these four sounds good together
  const notes = { green: 293.66, red: 349.23, yellow: 440, blue: 587.33 };
  let ctx, out, noise;

  // Browsers only allow sound after a click or key press
  function wake() {
    if (!ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      ctx = new Ctx();
      out = ctx.createDynamicsCompressor();
      out.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") ctx.resume();
    return true;
  }

  function envelope(start, length, volume) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    gain.connect(out);
    return gain;
  }

  // A tone that slides from one pitch to another
  function tone(type, from, to, delay, length, volume, slide = length) {
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + slide);
    osc.connect(envelope(start, length, volume));
    osc.start(start);
    osc.stop(start + length);
  }

  // Filtered noise: air, rope and impact sounds
  function air(from, to, delay, length, volume, q = 2) {
    const start = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    source.buffer = noise;
    filter.type = "bandpass";
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + length);
    source.connect(filter).connect(envelope(start, length, volume));
    source.start(start);
    source.stop(start + length);
  }

  function pad(hz) {
    air(1500, 6000, 0, 0.07, 0.18); // rope zip on the attack
    tone("triangle", hz * 0.7, hz, 0, 0.38, 0.55, 0.035);
    tone("square", hz * 0.7, hz, 0, 0.2, 0.08, 0.035);
    tone("sine", hz * 2, hz * 2, 0.02, 0.3, 0.11);
  }

  const library = {
    green: () => pad(notes.green),
    red: () => pad(notes.red),
    yellow: () => pad(notes.yellow),
    blue: () => pad(notes.blue),
    start() {
      air(300, 3500, 0, 0.35, 0.25);
      tone("triangle", 147, 294, 0, 0.32, 0.25);
    },
    round() {
      tone("triangle", 587, 587, 0.18, 0.12, 0.13);
      tone("triangle", 880, 880, 0.27, 0.25, 0.13);
    },
    wrong() {
      tone("sawtooth", 220, 92, 0, 0.6, 0.16);
      tone("sawtooth", 208, 87, 0, 0.6, 0.16);
      tone("sine", 130, 38, 0, 0.4, 0.5);
      air(900, 120, 0, 0.3, 0.3, 1);
    },
    cheer() {
      [294, 440, 587, 880].forEach((hz, i) => {
        tone("sawtooth", hz, hz, i * 0.12, i === 3 ? 0.7 : 0.16, 0.07);
        tone("triangle", hz, hz, i * 0.12, i === 3 ? 0.8 : 0.2, 0.2);
      });
    },
    // A voice-like slide up and back down: "w-ow!"
    wow() {
      for (const [type, volume] of [["triangle", 0.3], ["sawtooth", 0.05]]) {
        tone(type, 220, 620, 0.35, 0.24, volume);
        tone(type, 620, 260, 0.54, 0.42, volume);
      }
      air(300, 1800, 0, 0.5, 0.25, 1.2);
    },
    // Quiet background effects
    swing: () => air(250, 1100, 0, 0.6, 0.4, 1.2),
    zip() {
      air(1200, 7500, 0, 0.13, 0.35);
      tone("sine", 700, 2100, 0, 0.1, 0.05);
    },
    caught() {
      tone("sine", 190, 60, 0, 0.18, 0.14);
      air(2500, 500, 0, 0.1, 0.06);
    },
  };

  return {
    wake,
    play(name) {
      if (wake()) library[name]();
    },
    // For the scenery: never the first sound, so it can't wake the audio by itself
    playSoft(name) {
      if (ctx && ctx.state === "running") library[name]();
    },
  };
})();
