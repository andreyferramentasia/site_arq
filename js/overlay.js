import * as THREE from 'three';
import { SKYLIGHTS, MZ_R } from './world/layout.js';

const ARROW = '<svg width="12" height="9" viewBox="0 0 20 14" fill="none" stroke="#fff" stroke-width="2"><path d="M1 7h17M12 1l6 6-6 6"/></svg>';

/** Marcadores HTML presos a pontos 3D (só mexem no DOM quando algo muda). */
export class Hotspots {
  constructor(wrap, items) {
    this.items = items.map(h => {
      const el = document.createElement('button'); el.className = 'hs';
      el.innerHTML = `<span class="dot"></span><span class="tag"><b>${h.name}</b><small>${h.sub} ${ARROW}</small></span>`;
      el.onclick = h.action; wrap.appendChild(el);
      return { ...h, el, pos: new THREE.Vector3(...h.pos), shown: null, o: null };
    });
    this._v = new THREE.Vector3();
  }
  update(camera) {
    const w = innerWidth, h = innerHeight, v = this._v;
    for (const s of this.items) {
      v.copy(s.pos); const dist = v.distanceTo(camera.position); v.project(camera);
      const vis = v.z < 1 && dist < 34 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05;
      if (!vis) { if (s.shown !== false) { s.el.style.opacity = 0; s.el.style.pointerEvents = 'none'; s.shown = false; s.o = null; } continue; }
      s.el.style.transform = `translate3d(${(v.x * .5 + .5) * w | 0}px,${(-v.y * .5 + .5) * h | 0}px,0)`;
      const o = Math.min(1, (34 - dist) / 8).toFixed(2);
      if (s.o !== o) { s.el.style.opacity = o; s.o = o; }
      if (s.shown !== true) { s.el.style.pointerEvents = 'auto'; s.shown = true; }
    }
  }
}

/** Minimapa SVG com a posição e a direção do visitante. */
export class Minimap {
  constructor(svg, { projects, poolCurve, onProject }) {
    this.svg = svg;
    const MX = this.MX = x => 100 + x * 2.05, MY = this.MY = z => 70 + z * 1.5;
    const blob = 'M38,22 C62,4 96,18 118,14 C150,8 192,28 190,66 C188,104 160,132 122,124 C98,119 86,136 56,132 C18,127 4,98 10,68 C14,46 24,32 38,22Z';
    let pool = ''; for (let i = 0; i <= 30; i++) { const p = poolCurve.getPointAt(i / 30); pool += (i ? 'L' : 'M') + MX(p.x).toFixed(1) + ',' + MY(p.z).toFixed(1); }
    svg.innerHTML = `<defs><clipPath id="mc"><path d="${blob}"/></clipPath></defs>
      <path d="${blob}" fill="rgba(108,128,84,.55)" stroke="#fff" stroke-width="2.2"/>
      <g clip-path="url(#mc)">
        <ellipse cx="100" cy="70" rx="${MZ_R * 2.05}" ry="${MZ_R * 1.5}" fill="none" stroke="rgba(255,255,255,.35)" stroke-dasharray="3 4"/>
        <path d="${pool}" stroke="rgba(190,205,195,.55)" stroke-width="8" fill="none" stroke-linecap="round"/>
        ${SKYLIGHTS.map(([x, z, r]) => `<circle cx="${MX(x)}" cy="${MY(z)}" r="${r * 1.7}" fill="rgba(255,255,255,.08)"/>`).join('')}</g>
      ${projects.map((p, i) => `<g class="mdot" data-p="${i}" style="cursor:pointer"><circle cx="${MX(p.x)}" cy="${MY(p.z)}" r="7.5" fill="none" stroke="#fff" stroke-width="2"/><circle cx="${MX(p.x)}" cy="${MY(p.z)}" r="3.6" fill="#fff"/></g>`).join('')}
      <g id="me"><path d="M0,-8 L6,6 L0,3 L-6,6Z" fill="#fff"/></g>`;
    this.me = svg.querySelector('#me');
    this.big = false;
    svg.addEventListener('click', e => { const d = e.target.closest('.mdot'); if (d) onProject(+d.dataset.p); else this.toggle(); });
    this.last = '';
  }
  toggle() { this.big = !this.big; this.svg.style.transform = this.big ? 'scale(1.9) translate(22%,-26%)' : ''; }
  update(pos, yaw) {
    const t = `translate(${this.MX(pos.x).toFixed(1)},${this.MY(pos.z).toFixed(1)}) rotate(${(-yaw * 57.2958).toFixed(0)})`;
    if (t !== this.last) { this.me.setAttribute('transform', t); this.last = t; }
  }
}
