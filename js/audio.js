// Som ambiente gerado na hora (água + pássaros), sem baixar arquivo. Só liga com clique do usuário.
let A = null;
export function toggleSound() {
  if (!A) {
    const ac = new AudioContext(), len = ac.sampleRate * 4, buf = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); let last = 0; for (let i = 0; i < len; i++) { last = (last + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.2; } }
    const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    const g = ac.createGain(); g.gain.value = 0; src.connect(lp).connect(g).connect(ac.destination); src.start();
    const chirp = () => {
      if (!A?.on) return;
      const o = ac.createOscillator(), gg = ac.createGain(), t = ac.currentTime, r = (a, b) => a + Math.random() * (b - a);
      o.type = 'sine'; o.frequency.setValueAtTime(r(2600, 3600), t); o.frequency.exponentialRampToValueAtTime(r(1800, 4200), t + .12);
      gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(.025, t + .02); gg.gain.exponentialRampToValueAtTime(.0001, t + .16);
      o.connect(gg).connect(ac.destination); o.start(t); o.stop(t + .2); setTimeout(chirp, r(900, 4200));
    };
    A = { ac, g, on: false, chirp };
  }
  A.on = !A.on; A.ac.resume();
  A.g.gain.setTargetAtTime(A.on ? .35 : 0, A.ac.currentTime, .4);
  if (A.on) A.chirp();
  return A.on;
}
