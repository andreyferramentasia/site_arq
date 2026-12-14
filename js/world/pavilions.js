// Pavilhões de vidro em volta de alguns projetos (marcados com pavilion: true em data.js), com contorno ORGÂNICO:
// o raio ondula em volta da maquete e é limitado pela folga até colunas, jardineiras, lago e bancos (OBST),
// depois suavizado. Parede de vidro com montantes, soleira com LED, cobertura branca envernizada de borda
// arredondada com LED e anéis de luz por baixo, jardim com guarda-corpo de vidro em cima e folhagem dentro.
import * as THREE from 'three';
import { mat, extrudeUp } from './builder.js';
import { R } from '../rand.js';

const PI2 = Math.PI * 2, N = 160;

/** altura da cobertura do pavilhão (acima da maquete) — usada também pela luz interna (showlights.js) */
export const pavilionRoofY = p => Math.max(3.4, (p.topY || 2) + 1.1);

/** raio do contorno em N ângulos: forma orgânica desejada, limitada pela folga até os obstáculos, suavizada */
function outline(p, OBST, seed) {
  const want = a => p.r + 1.15 + 1.35 * Math.pow(.5 + .5 * Math.sin(2 * a + seed), 1.4) + .3 * Math.sin(3 * a + seed * 1.7);
  const rr = [];
  for (let k = 0; k < N; k++) {
    const a = k / N * PI2, dx = Math.cos(a), dz = Math.sin(a);
    let clear = 1e9;
    for (const [ox, oz, or] of OBST) {
      const fx = ox - p.x, fz = oz - p.z; if (Math.hypot(fx, fz) < p.r + .6) continue;   // o próprio pedestal
      const t = fx * dx + fz * dz, d2 = fx * fx + fz * fz - t * t;                       // raio × círculo
      if (t > 0 && d2 < or * or) clear = Math.min(clear, t - Math.sqrt(or * or - d2) - .55);
    }
    rr.push(Math.max(p.r + .8, Math.min(want(a), clear)));
  }
  for (let pass = 0; pass < 3; pass++) {   // suaviza (sem quinas onde a folga cortou)
    const c = rr.slice();
    for (let k = 0; k < N; k++) rr[k] = Math.max(p.r + .8, (c[(k + N - 2) % N] + 2 * c[(k + N - 1) % N] + 3 * c[k] + 2 * c[(k + 1) % N] + c[(k + 2) % N]) / 9);
  }
  return rr;
}

export function buildPavilions({ scene, B, M, P, projects, OBST }) {
  const list = projects.filter(p => p.pavilion);
  if (!list.length) return;
  const glass = new THREE.MeshStandardMaterial({ color: 0xe2f0f0, roughness: .03, metalness: .4, envMapIntensity: 1.7, transparent: true, opacity: .17, depthWrite: false, side: THREE.DoubleSide });
  const steel = new THREE.MeshStandardMaterial({ color: 0xd9dcdc, roughness: .22, metalness: .9 });
  list.forEach((p, n) => {
    const rr = outline(p, OBST, 1.3 + n * 2.4), y = pavilionRoofY(p);
    const at = (k, off = 0) => { const a = (k % N) / N * PI2, r = rr[k % N] + off; return new THREE.Vector3(p.x + Math.cos(a) * r, 0, p.z + Math.sin(a) * r); };
    const ring = (off, yy) => [...Array(N).keys()].map(k => at(k, off).setY(yy));
    const tube = (off, yy, rad) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ring(off, yy), true), 320, rad, 5, true);
    const ribbon = (off, y0, y1) => { const pos = [], idx = [];
      for (let k = 0; k <= N; k++) { const q = at(k, off); pos.push(q.x, y0, q.z, q.x, y1, q.z); }
      for (let k = 0; k < N; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    const toShape = pts => pts.map(q => new THREE.Vector2(q.x, -q.z));

    // parede de vidro curva + montantes a cada ~2,3 m (seguindo o contorno)
    const wall = new THREE.Mesh(ribbon(0, .1, y), glass); wall.renderOrder = 2; scene.add(wall);
    const pts = ring(0, 0), cum = [0]; for (let k = 1; k <= N; k++) cum.push(cum[k - 1] + pts[k % N].distanceTo(pts[k - 1]));
    const per = cum[N], nm = Math.round(per / 2.3), mul = new THREE.InstancedMesh(new THREE.BoxGeometry(.05, y - .1, .035), steel, nm);
    for (let i = 0, k = 0; i < nm; i++) { const s = i / nm * per; while (cum[k + 1] < s) k++;
      const a = pts[k], b = pts[(k + 1) % N], t = (s - cum[k]) / (cum[k + 1] - cum[k]), q = a.clone().lerp(b, t), ang = Math.atan2(b.x - a.x, b.z - a.z);
      mul.setMatrixAt(i, mat(q.x, .1 + (y - .1) / 2, q.z, 0, ang, 0)); }
    mul.castShadow = true; scene.add(mul);

    // soleira branca + LED rente ao piso
    const sill = new THREE.Shape(toShape(ring(.18, 0))); sill.holes.push(new THREE.Path(toShape(ring(-.03, 0)).reverse()));
    B.add('ceiling', extrudeUp(sill, .12, 2));
    B.add('glow', tube(.2, .02, .025));

    // cobertura: "travesseiro" com borda arredondada, varrido ao longo do contorno
    const NP = 31, pos = [], idx = [];
    for (let k = 0; k <= N; k++) {
      const a = (k % N) / N * PI2, r = rr[k % N], ca = Math.cos(a), sa = Math.sin(a);
      const prof = new THREE.SplineCurve([[0, 0], [r - .1, 0], [r + .32, .06], [r + .46, .24], [r + .38, .44], [r + .12, .52], [0, .52]]
        .map(([u, v]) => new THREE.Vector2(u, v))).getPoints(NP - 1);
      for (const q of prof) pos.push(p.x + ca * q.x, y + q.y, p.z + sa * q.x);
    }
    for (let k = 0; k < N; k++) for (let j = 0; j < NP - 1; j++) { const a = k * NP + j, b = (k + 1) * NP + j; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const roof = new THREE.BufferGeometry(); roof.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); roof.setIndex(idx); roof.computeVertexNormals();
    B.add('ceiling', roof);
    B.add('glow', tube(.3, y + .04, .03));
    // anéis de luz por baixo: o mesmo contorno, reduzido
    for (const f of [.62, .34]) B.add('glow', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...Array(N).keys()].map(k => { const a = k / N * PI2, r = rr[k] * f;
      return new THREE.Vector3(p.x + Math.cos(a) * r, y - .01, p.z + Math.sin(a) * r); }), true), 240, .028, 5, true));

    // jardim na cobertura com guarda-corpo de vidro
    const rail = new THREE.Mesh(ribbon(.05, y + .52, y + 1.42), glass); rail.renderOrder = 2; scene.add(rail);
    scene.add(new THREE.Mesh(tube(.05, y + 1.43, .025), steel));
    const soil = new THREE.Shape(toShape(ring(0, 0))); soil.holes.push(new THREE.Path(toShape(ring(-1.1, 0)).reverse()));
    B.add('soil', new THREE.ShapeGeometry(soil).rotateX(-Math.PI / 2), mat(0, y + .53, 0));
    const pn = Math.round(per / 2.2);   // metade da vegetação de antes
    for (let i = 0; i < pn; i++) { const k = Math.round(i / pn * N) % N, q = at(k, -R(.3, .8));
      if (i % 4 === 0) P.add('anthurium', q.x, y + .53, q.z, R(2.4, 2.9)); else if (i % 2) P.add('fern', q.x, y + .53, q.z, R(3, 3.6)); else P.add('calathea', q.x, y + .53, q.z, R(2.6, 3.2)); }

    // folhagem dentro, nos bolsões mais largos do contorno (deixa a maquete livre)
    const wide = [...Array(N).keys()].filter(k => k % 16 === 0 && rr[k] > p.r + 1.6);   // metade de antes
    wide.forEach((k, i) => { const q = at(k, -.5);
      if (i % 3 === 0) P.addH('palm', q.x, .1, q.z, Math.min(R(2.4, 3), y - .4)); else P.add(i % 2 ? 'calathea' : 'fern', q.x, .1, q.z, R(2.6, 3.2)); });

    // bloqueio de caminhada: pontos ao longo do contorno
    for (let k = 0; k < N; k += 4) { const q = at(k, 0); OBST.push([q.x, q.z, .45]); }
    OBST.push([p.x, p.z, Math.min(...rr) + .2]);
  });
}
