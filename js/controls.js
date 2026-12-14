import * as THREE from 'three';
import { isTouch, reduceMotion } from './engine/quality.js';
import { RAD } from './world/layout.js';

const V3 = THREE.Vector3;
// Tour automático 01/02/03: cada passo é um "dolly" lento de a → b
export const STEPS = [
  { a: { pos: [0, 1.8, 34], look: [1, 6.5, 0] }, b: { pos: [.5, 1.8, 26.5], look: [1.5, 5, -6] }, dur: 12 },   // entrada: revela o pé-direito
  { a: { pos: [-4, 2.3, 20], look: [7, 3, 6] }, b: { pos: [-1, 2.0, 17], look: [7, 2.6, 6] }, dur: 10 },        // Torre ERA
  { a: { pos: [5, 2.1, 22.5], look: [21, 5, 6] }, b: { pos: [8, 2, 18], look: [21, 4.5, 5] }, dur: 10 },       // parede/logo
];
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const angles = (from, at) => { const d = at.clone().sub(from); return { yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) }; };

export class CameraRig {
  constructor({ camera, canvas, obstacles, picks, joyEl }) {
    Object.assign(this, { camera, canvas, OBST: obstacles, picks });
    camera.rotation.order = 'YXZ';
    this.C = { pos: new V3(...STEPS[0].a.pos), yaw: 0, pitch: 0 };
    this.mode = 'tour'; this.fly = null;
    this.tour = { step: 0, t: 0, dolly: true };
    this.keys = {}; this.vel = new V3(); this.joy = { x: 0, y: 0 };
    this.par = { x: 0, y: 0, tx: 0, ty: 0 };
    this.on = { mode() {}, step() {}, pick() {}, progress() {}, hint() {}, arrive() {} };
    this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2();
    const a = angles(this.C.pos, new V3(...STEPS[0].a.look)); this.C.yaw = a.yaw; this.C.pitch = a.pitch;
    this._input(joyEl);
  }
  /* ---------- modos ---------- */
  flyTo(pos, at, dur = 1.8, done, explore = false) {
    if (explore) this.enterExplore(true);
    const C = this.C, a = angles(pos, at); let dy = a.yaw - C.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.fly = { p0: C.pos.clone(), y0: C.yaw, q0: C.pitch, p1: pos.clone(), y1: C.yaw + dy, q1: a.pitch, t: 0, dur: reduceMotion ? .01 : dur, done };
  }
  startStep(i) {
    const s = STEPS[i]; this.tour = { step: i, t: 0, dolly: false };
    this.flyTo(new V3(...s.a.pos), new V3(...s.a.look), 2.4, () => { this.tour.dolly = true; });
    this.on.step(i);
  }
  enterExplore(silent) {
    if (this.mode === 'explore') return;
    this.mode = 'explore'; this.on.mode('explore');
    if (!silent) { this.flyTo(new V3(0, 1.7, 26), new V3(0, 3.2, 12), 1.6); this.on.hint(); }
  }
  exitExplore(silent) {
    if (this.mode !== 'explore') return;
    this.mode = 'tour'; this.vel.set(0, 0, 0); this.on.mode('tour');
    if (!silent) this.startStep(0);
  }
  goToProject(p) {
    const a = p.view, d = p.r + 5.2;
    this.flyTo(new V3(p.x + Math.sin(a) * d, 2.6, p.z + Math.cos(a) * d), new V3(p.x, 2, p.z), 1.9, null, true);
  }
  /* ---------- passeio automático (site parado): caminha por todos os projetos ---------- */
  startAuto(projects) {
    if (this.mode === 'auto' || reduceMotion || !projects.length) return;
    this.fly = null; this.vel.set(0, 0, 0);
    this.mode = 'auto'; this.on.mode('auto');
    // ordem: começa pelo projeto mais perto e segue no sentido do salão
    const C = this.C, near = projects.map((p, i) => [Math.hypot(p.x - C.pos.x, p.z - C.pos.z), i]).sort((a, b) => a[0] - b[0])[0][1];
    const ang = i => Math.atan2(projects[i].z, projects[i].x), order = projects.map((_, i) => i).sort((a, b) => ang(a) - ang(b));
    const k = order.indexOf(near);
    this.auto = { projects, order: [...order.slice(k), ...order.slice(0, k)], n: 0, leg: null, dwell: 0, y: C.pos.y };
    this._nextLeg();
  }
  stopAuto() {
    if (this.mode !== 'auto') return;
    this.auto = null; this.mode = 'explore'; this.on.mode('explore');
  }
  _view(p) { const a = p.view, d = p.r + 5.2; const v = new V3(p.x + Math.sin(a) * d, 1.7, p.z + Math.cos(a) * d); this._collide(v); return v; }
  _nextLeg() {
    const A = this.auto, i = A.order[A.n % A.order.length], p = A.projects[i];
    const pts = this._path(this.C.pos, this._view(p));
    const curve = new THREE.CatmullRomCurve3(pts.map(q => new V3(q.x, 1.7, q.z)), false, 'centripetal');
    A.leg = { i, p, curve, len: Math.max(curve.getLength(), .01), s: 0 };
  }
  _autoUpdate(dt) {
    const A = this.auto, C = this.C, L = A.leg, p = L.p, target = new V3(p.x, 2, p.z);
    if (A.dwell > 0) {   // parado no projeto: órbita lenta em volta da maquete
      A.dwell -= dt;
      const dx = C.pos.x - p.x, dz = C.pos.z - p.z, r = Math.hypot(dx, dz), a = Math.atan2(dx, dz) + dt * .035;
      const np = new V3(p.x + Math.sin(a) * r, C.pos.y, p.z + Math.cos(a) * r); this._collide(np); C.pos.copy(np);
      this._lookAt(target, dt, 2);
      if (A.dwell <= 0) { A.n++; this._nextLeg(); }
      return;
    }
    L.s = Math.min(L.len, L.s + dt * 1.5);   // passo de caminhada (~1,5 m/s)
    const u = L.s / L.len, pos = L.curve.getPointAt(u);
    A.y += (1.7 - A.y) * (1 - Math.exp(-dt * 2));   // desce/sobe suave até a altura dos olhos
    C.pos.copy(pos); C.pos.y = A.y + Math.sin(L.s * 3.6) * .025;   // leve balanço do passo
    const ahead = L.curve.getPointAt(Math.min(1, u + 3 / L.len)).setY(1.7), left = L.len - L.s;
    const look = left < 7 ? ahead.lerp(target, 1 - left / 7) : ahead;   // perto do fim, vira para a maquete
    if (left > .05 && look.distanceToSquared(C.pos) > .01) this._lookAt(look, dt, 2.2);
    if (L.s >= L.len) { A.dwell = 9; this.on.arrive(L.i); }
  }
  _lookAt(at, dt, k) {
    const C = this.C, a = angles(C.pos, at), s = 1 - Math.exp(-dt * k);
    C.yaw += Math.atan2(Math.sin(a.yaw - C.yaw), Math.cos(a.yaw - C.yaw)) * s; C.pitch += (a.pitch - C.pitch) * s;
  }
  /* caminho livre de obstáculos: A* numa grade + "puxar o fio" (só os pontos de virada) */
  _grid() {
    if (this.G) return this.G;
    const cs = .6, n = Math.ceil(RAD * 2 / cs), free = new Uint8Array(n * n), lim = RAD - 1.6;
    for (let gz = 0; gz < n; gz++) for (let gx = 0; gx < n; gx++) {
      const x = -RAD + (gx + .5) * cs, z = -RAD + (gz + .5) * cs; let ok = Math.hypot(x, z) < lim;
      if (ok) for (const [ox, oz, r] of this.OBST) { const m = r + .7; if ((x - ox) ** 2 + (z - oz) ** 2 < m * m) { ok = false; break; } }
      free[gz * n + gx] = ok;
    }
    return (this.G = { cs, n, free });
  }
  _path(from, to) {
    const { cs, n, free } = this._grid();
    const cell = v => [Math.min(n - 1, Math.max(0, Math.floor((v.x + RAD) / cs))), Math.min(n - 1, Math.max(0, Math.floor((v.z + RAD) / cs)))];
    const snap = ([x, z]) => {   // célula livre mais próxima
      if (free[z * n + x]) return z * n + x;
      for (let r = 1; r < 12; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        const X = x + dx, Z = z + dz; if (X >= 0 && Z >= 0 && X < n && Z < n && free[Z * n + X]) return Z * n + X; }
      return z * n + x;
    };
    const s = snap(cell(from)), g = snap(cell(to)), gx = g % n, gz = (g / n) | 0;
    const cost = new Float32Array(n * n).fill(Infinity), prev = new Int32Array(n * n).fill(-1), done = new Uint8Array(n * n);
    const h = c => Math.hypot(c % n - gx, ((c / n) | 0) - gz), open = [[h(s), s]]; cost[s] = 0;
    const push = e => { open.push(e); let i = open.length - 1; while (i) { const j = (i - 1) >> 1; if (open[j][0] <= open[i][0]) break; [open[i], open[j]] = [open[j], open[i]]; i = j; } };
    const pop = () => { const top = open[0], last = open.pop(); if (open.length) { open[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < open.length && open[l][0] < open[m][0]) m = l; if (r < open.length && open[r][0] < open[m][0]) m = r; if (m === i) break; [open[i], open[m]] = [open[m], open[i]]; i = m; } } return top; };
    while (open.length) {
      const [, c] = pop(); if (done[c]) continue; done[c] = 1; if (c === g) break;
      const cx = c % n, cz = (c / n) | 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue; const X = cx + dx, Z = cz + dz; if (X < 0 || Z < 0 || X >= n || Z >= n) continue;
        const q = Z * n + X; if (!free[q] || done[q]) continue;
        if (dx && dz && (!free[cz * n + X] || !free[Z * n + cx])) continue;   // não corta quina
        const nc = cost[c] + (dx && dz ? Math.SQRT2 : 1); if (nc < cost[q]) { cost[q] = nc; prev[q] = c; push([nc + h(q), q]); }
      }
    }
    const at = c => new V3(-RAD + (c % n + .5) * cs, 1.7, -RAD + (((c / n) | 0) + .5) * cs);
    if (prev[g] < 0 && g !== s) return [from.clone(), to.clone()];   // sem caminho: vai direto (a colisão ainda segura)
    const cells = []; for (let c = g; c >= 0; c = prev[c]) cells.push(c); cells.reverse();
    const clear = (a, b) => { const d = a.distanceTo(b), k = Math.ceil(d / (cs * .5));
      for (let i = 1; i < k; i++) { const v = a.clone().lerp(b, i / k), [x, z] = cell(v); if (!free[z * n + x]) return false; } return true; };
    const raw = [from.clone().setY(1.7), ...cells.map(at), to.clone()], out = [raw[0]];
    let i = 0; while (i < raw.length - 1) { let j = raw.length - 1; while (j > i + 1 && !clear(raw[i], raw[j])) j--; out.push(raw[j]); i = j; }
    // pontos intermediários nos trechos longos: a curva fica suave sem sair do corredor livre
    const res = [out[0]]; for (let k = 1; k < out.length; k++) { const a = out[k - 1], b = out[k], m = Math.floor(a.distanceTo(b) / 4); for (let t = 1; t <= m; t++) res.push(a.clone().lerp(b, t / (m + 1))); res.push(b); }
    return res;
  }
  /* ---------- entrada ---------- */
  _input(joyEl) {
    const { canvas } = this;
    addEventListener('keydown', e => {
      if (e.target.closest?.('input,textarea')) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
        this.keys[k] = true;
        if (this.mode !== 'explore' && k !== 'shift') { this.fly = null; this.enterExplore(true); }
        if (k.startsWith('arrow')) e.preventDefault();
      }
    });
    addEventListener('keyup', e => { this.keys[e.key.toLowerCase()] = false; });
    addEventListener('blur', () => { for (const k in this.keys) this.keys[k] = false; });
    let drag = null, hoverT = 0;
    canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); canvas.classList.add('grabbing'); });
    canvas.addEventListener('pointermove', e => {
      if (!isTouch) { this.par.tx = e.clientX / innerWidth - .5; this.par.ty = e.clientY / innerHeight - .5; }
      if (drag && drag.id === e.pointerId) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
        if (drag.moved > 8) {
          if (this.mode !== 'explore') { this.fly = null; this.enterExplore(true); }
          const k = isTouch ? .006 : .0032;
          this.C.yaw += dx * k; this.C.pitch = THREE.MathUtils.clamp(this.C.pitch + dy * k, -1.15, 1.15);
        }
      } else if (!isTouch) { const now = performance.now(); if (now - hoverT > 60) { hoverT = now; canvas.classList.toggle('point', this._hit(e) >= 0); } }
    });
    const end = e => { if (!drag) return; if (drag.moved < 8) { const i = this._hit(e); if (i >= 0) this.on.pick(i); } drag = null; canvas.classList.remove('grabbing'); };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', () => { drag = null; canvas.classList.remove('grabbing'); });
    // joystick de toque
    const knob = joyEl.querySelector('i');
    const move = e => { const r = joyEl.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.joy.x = x; this.joy.y = -y; knob.style.transform = `translate(${x * 35}px,${y * 35}px)`; };
    const stop = () => { this.joy.x = this.joy.y = 0; knob.style.transform = ''; };
    joyEl.addEventListener('pointerdown', e => { joyEl.setPointerCapture(e.pointerId); move(e); });
    joyEl.addEventListener('pointermove', e => { if (e.buttons || e.pressure) move(e); });
    joyEl.addEventListener('pointerup', stop); joyEl.addEventListener('pointercancel', stop);
  }
  _hit(e) {
    this.ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    const h = this.ray.intersectObjects(this.picks, false)[0];
    return h && h.distance < 45 ? h.object.userData.i : -1;
  }
  /* ---------- atualização por quadro ---------- */
  _collide(p) {
    for (const [x, z, r] of this.OBST) { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), m = r + .35; if (d < m && d > 1e-4) { p.x = x + dx / d * m; p.z = z + dz / d * m; } }
    const d = Math.hypot(p.x, p.z), lim = RAD - 1.2; if (d > lim) { p.x *= lim / d; p.z *= lim / d; }
  }
  update(dt) {
    const C = this.C, k = this.keys;
    if (this.mode === 'auto') {
      this._autoUpdate(dt);
    } else if (this.fly) {
      const f = this.fly; f.t += dt / f.dur; const e = ease(Math.min(f.t, 1));
      C.pos.lerpVectors(f.p0, f.p1, e); C.yaw = f.y0 + (f.y1 - f.y0) * e; C.pitch = f.q0 + (f.q1 - f.q0) * e;
      if (f.t >= 1) { this.fly = null; f.done?.(); }
    } else if (this.mode === 'tour' && this.tour.dolly) {
      const s = STEPS[this.tour.step]; this.tour.t += dt / s.dur; const e = ease(Math.min(this.tour.t, 1));
      const p = new V3(...s.a.pos).lerp(new V3(...s.b.pos), e), l = new V3(...s.a.look).lerp(new V3(...s.b.look), e), a = angles(p, l);
      C.pos.copy(p); C.yaw = a.yaw; C.pitch = a.pitch;
      if (this.tour.t >= 1 && !reduceMotion) this.startStep((this.tour.step + 1) % STEPS.length);
    } else if (this.mode === 'explore') {
      const f = (k.w || k.arrowup ? 1 : 0) - (k.s || k.arrowdown ? 1 : 0) + this.joy.y;
      const s = (k.d || k.arrowright ? 1 : 0) - (k.a || k.arrowleft ? 1 : 0) + this.joy.x;
      const fw = new V3(-Math.sin(C.yaw), 0, -Math.cos(C.yaw)), rt = new V3(Math.cos(C.yaw), 0, -Math.sin(C.yaw));
      const t = fw.multiplyScalar(f).addScaledVector(rt, s); if (t.lengthSq() > 1) t.normalize();
      t.multiplyScalar(k.shift ? 9 : 4.6);
      this.vel.lerp(t, 1 - Math.exp(-dt * 9));
      C.pos.addScaledVector(this.vel, dt); C.pos.y += (1.7 - C.pos.y) * (1 - Math.exp(-dt * 3));
      this._collide(C.pos);
    }
    const pk = this.mode === 'tour' ? 1 : 0, par = this.par, sm = 1 - Math.exp(-dt * 3);
    par.x += (par.tx * pk - par.x) * sm; par.y += (par.ty * pk - par.y) * sm;
    this.camera.position.copy(C.pos);
    this.camera.rotation.set(C.pitch - par.y * .06, C.yaw - par.x * .1, 0);
    this.camera.updateMatrixWorld();
    this.on.progress(this.mode === 'tour' && this.tour.dolly ? Math.min(this.tour.t, 1) : 0);
  }
}
