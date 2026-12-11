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
    this.on = { mode() {}, step() {}, pick() {}, progress() {}, hint() {} };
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
    if (this.fly) {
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
