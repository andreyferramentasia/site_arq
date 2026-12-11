import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat, scaleUV, extrudeUp } from './builder.js';
import { R } from '../rand.js';

const PI = Math.PI;
function oval(rx, rz, n = 56, p = 2.4) {
  const s = new THREE.Shape();
  for (let i = 0; i <= n; i++) { const a = i / n * PI * 2, c = Math.cos(a), si = Math.sin(a);
    const x = rx * Math.sign(c) * Math.abs(c) ** (2 / p), y = rz * Math.sign(si) * Math.abs(si) ** (2 / p); i ? s.lineTo(x, y) : s.moveTo(x, y); }
  return s;
}
function arc(R1, R0, a0, a1, n = 44) {
  const s = new THREE.Shape();
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; i ? s.lineTo(Math.cos(a) * R1, Math.sin(a) * R1) : s.moveTo(Math.cos(a) * R1, Math.sin(a) * R1); }
  for (let i = n; i >= 0; i--) { const a = a0 + (a1 - a0) * i / n; s.lineTo(Math.cos(a) * R0, Math.sin(a) * R0); }
  return s;
}

/** Pedestais iluminados + maquetes de cada projeto. Retorna as malhas de clique. */
export function buildModels({ scene, B, M, F, projects, OBST, BLOBS }) {
  const halos = [];
  const slab = (x, y, z, w, d, h = .04, ry = 0) => B.add('white', new THREE.BoxGeometry(w, h, d), mat(x, y, z, 0, ry, 0));
  const winBox = (x, y, z, w, h, d, ry = 0) => B.add('win', scaleUV(new THREE.BoxGeometry(w, h, d), Math.max(w, d) * 2.2, h * 2.6), mat(x, y + h / 2, z, 0, ry, 0));
  const tower = (x, y, z, w, d, h, ry = 0) => { winBox(x, y, z, w * .92, h, d * .92, ry); const n = Math.round(h / .16); for (let i = 0; i <= n; i++) slab(x, y + i * h / n, z, w, d, .035, ry); };

  const MODELS = {
    era(x, y, z) {   // torre de lajes orgânicas com varandas verdes
      const N = 16, fh = .19;
      for (let i = 0; i < N; i++) {
        const k = Math.sin(i * .55) * .15, rx = 1.65 + k, rz = 1.08 - k * .5, yy = y + i * fh, ry = i * .045;
        B.add('white', extrudeUp(oval(rx, rz), .065), mat(x, yy + fh - .065, z, 0, ry, 0));
        B.add('win', scaleUV(extrudeUp(oval(rx * .76, rz * .74), fh - .065), 1.4, 4), mat(x, yy, z, 0, ry, 0));
        for (let j = 0; j < 6; j++) { const a = R(0, PI * 2); F.mini.push([mat(x + Math.cos(a) * rx * .93, yy + fh + .01, z + Math.sin(a) * rz * .93, 0, 0, 0, .07, .05, .07), new THREE.Color().setHSL(R(.22, .3), R(.4, .6), R(.22, .34))]); }
      }
      B.add('white', extrudeUp(oval(1.25, .85), .08), mat(x, y, z));
      return y + N * fh;
    },
    house(x, y, z) {
      winBox(x - .2, y, z, 1.8, .38, .95); slab(x - .2, y + .4, z, 2.05, 1.2, .05);
      winBox(x + .3, y + .42, z - .15, 1.7, .36, .9, .5); slab(x + .3, y + .8, z - .15, 1.95, 1.1, .05, .5);
      B.add('lawn', new THREE.BoxGeometry(1.7, .03, .85), mat(x + .3, y + .83, z - .15, 0, .5, 0));
      return y + .9;
    },
    school(x, y, z) {
      tower(x - .75, y, z, .95, 1.9, .5); tower(x + .8, y, z - .3, 1.25, .95, .34); tower(x + .65, y, z + .8, 1.45, .62, .34);
      for (let i = 0; i < 5; i++) B.add('white', new THREE.CylinderGeometry(.04, .04, .6, 8), mat(x + .2, y + .3, z - .8 + i * .4));
      slab(x + .2, y + .6, z, .65, 1.95, .05);
      return y + .7;
    },
    condo(x, y, z) { tower(x - .75, y, z + .4, .72, .72, 2.3); tower(x + .65, y, z + .3, .68, .68, 1.9, .3); tower(x - .05, y, z - .8, .62, .85, 1.6, -.2); return y + 2.3; },
    hotel(x, y, z) {
      for (let i = 0; i < 6; i++) { const yy = y + i * .18;
        B.add('win', scaleUV(extrudeUp(arc(1.85, 1.38, -.2, 3.6), .14), .6, .6), mat(x, yy, z));
        B.add('white', extrudeUp(arc(1.96 - i * .03, 1.3, -.25, 3.65), .04), mat(x, yy + .14, z)); }
      return y + 1.1;
    },
    mall(x, y, z) {
      for (let i = 0; i < 2; i++) { B.add('win', scaleUV(extrudeUp(arc(2.3, 1.5, 0, PI * 2, 72), .26), .6, .6), mat(x, y + i * .3, z)); B.add('white', extrudeUp(arc(2.42, 1.44, 0, PI * 2, 72), .04), mat(x, y + i * .3 + .26, z)); }
      const d = new THREE.Mesh(new THREE.SphereGeometry(2, 36, 10, 0, PI * 2, 0, PI / 2), M.glass); d.position.set(x, y + .6, z); d.scale.y = .45; scene.add(d);
      for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; B.add('white', new THREE.CylinderGeometry(.05, .08, .6, 8), mat(x + Math.cos(a) * 1.95, y + .3, z + Math.sin(a) * 1.95)); }
      for (let i = 0; i < 9; i++) { const a = R(0, PI * 2), rr = R(0, .9); F.miniTree(x + Math.cos(a) * rr, y, z + Math.sin(a) * rr, R(1.5, 2.2)); }
      return y + 1.5;
    },
  };

  const picks = [];
  projects.forEach((p, idx) => {
    const r = p.r;
    const prof = [[r - .3, 0], [r - .32, .5], [r - .12, .72], [r + .04, .86], [r + .02, 1.0], [r - .12, 1.02]].map(([a, b]) => new THREE.Vector2(a, b));
    B.add('white', new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(16), 72), mat(p.x, 0, p.z));
    B.add('glow', new THREE.TorusGeometry(r - .27, .035, 5, 130).rotateX(PI / 2), mat(p.x, .62, p.z));
    B.add('lawn', new THREE.CircleGeometry(r - .1, 56).rotateX(-PI / 2), mat(p.x, 1.02, p.z));
    const Rh = (r + .15) / .8; halos.push(new THREE.RingGeometry(Rh * .62, Rh, 72, 1).rotateX(-PI / 2).translate(p.x, .012, p.z));
    OBST.push([p.x, p.z, r + .25]); BLOBS.push([p.x, p.z, r + 1.1, 1]);
    for (let i = 0; i < Math.round(r * 10); i++) { const a = R(0, PI * 2), rr = R(r - .75, r - .3); F.miniTree(p.x + Math.cos(a) * rr, 1.02, p.z + Math.sin(a) * rr, R(.8, 1.35)); }
    const topY = MODELS[p.model](p.x, 1.04, p.z, r);
    p.hotspotY = topY + .9;
    const pick = new THREE.Mesh(new THREE.CylinderGeometry(r, r, topY + .5, 12));
    pick.position.set(p.x, (topY + .5) / 2, p.z); pick.updateMatrixWorld(); pick.userData.i = idx; picks.push(pick);
  });
  scene.add(new THREE.Mesh(mergeGeometries(halos), M.halo));
  return picks;
}
