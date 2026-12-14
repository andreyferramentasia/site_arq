// Iluminação própria de cada projeto: um spot pendurado no forro, com cabo, luminária,
// cone de luz visível (volumétrico falso) e cor/temperatura escolhida para o projeto.
//   alto:  spot com sombra (mapa estático, recalculado só quando a luz muda)
//   médio: spot sem sombra       baixo: só o cone e a luminária (custo ~zero)
import * as THREE from 'three';
import { mat } from './builder.js';
import { H, SKYLIGHTS, COLUMNS, FLARE_R, MZ_Y, MZ_R, MZ_T } from './layout.js';
import { pavilionRoofY } from './pavilions.js';

/** cor (temperatura) e força de cada projeto */
const LOOK = {
  era: [0xffd3a0, 1.15],      // 3000 K, quente
  house: [0xffc68c, 1.0],     // âmbar residencial
  school: [0xfff0dc, .95],    // neutro 4000 K
  condo: [0xffdbb0, 1.0],
  hotel: [0xffbf7a, 1.05],    // dourado
  mall: [0xf3f1ff, .95],      // branco frio
  sail: [0xffe2bd, 1.1],
  park: [0xffd9a8, 1.0],
  pier: [0xffc890, 1.1],      // pôr do sol
  blu: [0xfff0dc, 1.0],
};
const HANG_Y = 11.2, OFFSET = 4.6, LUX = 15;

function beamMaterial(color) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: .26 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vH;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vV = -mv.xyz; vN = normalMatrix * normal; vH = uv.y; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying vec3 vN; varying vec3 vV; varying float vH;
      void main(){
        float f = abs(dot(normalize(vN), normalize(vV)));
        float a = f * f * (.2 + .8 * vH) * smoothstep(1., .93, vH) * uOpacity;
        gl_FragColor = vec4(uColor * a, 1.);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  });
}

/** escolhe um ponto do forro perto do projeto, longe de claraboias e da copa das colunas */
function hangPoint(p) {
  let best = null, bestScore = -1e9;
  for (const off of [OFFSET, OFFSET * 1.35, OFFSET * 1.7]) for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2, x = p.x + Math.cos(a) * off, z = p.z + Math.sin(a) * off;
    let clear = 1e9;
    for (const [sx, sz, sr] of SKYLIGHTS) clear = Math.min(clear, Math.hypot(x - sx, z - sz) - sr - .8);
    for (const [cx, cz] of COLUMNS) clear = Math.min(clear, Math.hypot(x - cx, z - cz) - FLARE_R - .6);
    clear = Math.min(clear, MZ_R - .8 - Math.hypot(x, z));   // o cabo não pode atravessar o mezanino
    // prefere o lado de quem chega (entrada em 0,26), um pouco de lado (dá volume e sombra)
    const fx = -p.x, fz = 26 - p.z, fl = Math.hypot(fx, fz) || 1, face = (Math.cos(a) * fx + Math.sin(a) * fz) / fl;
    const score = clear > 0 ? 2 + Math.min(clear, 1.5) + face * 3 - Math.abs(face - .8) - (off - OFFSET) * .6 : clear - 10;
    if (score > bestScore) { bestScore = score; best = [x, z]; }
  }
  return best;
}

export function buildShowLights({ scene, B, projects, tier }) {
  const lights = [], beams = [];
  for (const p of projects) {
    const [color, k] = LOOK[p.model] || [0xffe2bd, 1];
    if (p.pavilion) {   // dentro do pavilhão de vidro: luz embutida na cobertura (o spot do forro bateria na cobertura)
      const y = pavilionRoofY(p) - .02;
      B.add('down', new THREE.CircleGeometry(.14, 24).rotateX(Math.PI / 2), mat(p.x, y, p.z));
      if (tier.name === 'low') continue;
      const s = new THREE.SpotLight(color, LUX * k * 5, 0, 1.05, .7, 2);
      s.position.set(p.x, y - .05, p.z); s.target.position.set(p.x, 1, p.z);
      scene.add(s, s.target); lights.push(s);
      continue;
    }
    if (Math.hypot(p.x, p.z) > MZ_R + .5) {   // embaixo do mezanino: spot embutido no forro (um pendurado atravessaria a laje)
      const sy = MZ_Y - MZ_T - .02, d = Math.hypot(p.x, p.z), ux = -p.x / d, uz = -p.z / d, off = Math.min(2.2, d - MZ_R + .6);
      const lx = p.x + ux * off, lz = p.z + uz * off;   // um pouco para o lado do salão (luz de frente, não só de cima)
      B.add('down', new THREE.CircleGeometry(.16, 24).rotateX(Math.PI / 2), mat(lx, sy - .005, lz));
      if (tier.name === 'low') continue;
      const s = new THREE.SpotLight(color, LUX * k * 6, 0, .75, .6, 2);
      s.position.set(lx, sy - .05, lz); s.target.position.set(p.x, 1.3, p.z);
      if (tier.name === 'high') { s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.camera.near = 1; s.shadow.camera.far = 9; s.shadow.bias = -.0003; s.shadow.normalBias = .02; s.shadow.radius = 3; }
      scene.add(s, s.target); lights.push(s);
      continue;
    }
    const [hx, hz] = hangPoint(p);
    const from = new THREE.Vector3(hx, HANG_Y, hz), to = new THREE.Vector3(p.x, 1.04 + (p.topY - 1.04) * .45, p.z);
    const dir = to.clone().sub(from), dist = dir.length(); dir.normalize();
    const angle = Math.min(.6, Math.atan((p.r + .2) / dist) * 1.05);

    // luminária: cabo + corpo cilíndrico apontado para a maquete + lente acesa
    B.add('dark', new THREE.CylinderGeometry(.008, .008, H - HANG_Y - .25, 4), mat(hx, (H + HANG_Y + .25) / 2, hz));
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
    const body = new THREE.Matrix4().compose(from, q, new THREE.Vector3(1, 1, 1));
    B.add('dark', new THREE.CylinderGeometry(.13, .11, .42, 20).translate(0, .1, 0), body);
    B.add('dark', new THREE.TorusGeometry(.13, .02, 6, 20).rotateX(Math.PI / 2).translate(0, .31, 0), body);
    B.add('down', new THREE.CircleGeometry(.095, 20).rotateX(Math.PI / 2).translate(0, -.112, 0), body);

    // cone de luz visível
    const len = dist * 1.02, rB = Math.tan(angle) * len * .8;
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(.09, rB, len, 40, 1, true), beamMaterial(color));
    cone.position.copy(from).addScaledVector(dir, len / 2);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().negate());
    cone.renderOrder = 2; cone.frustumCulled = true;
    scene.add(cone); beams.push(cone);

    if (tier.name === 'low') continue;
    const s = new THREE.SpotLight(color, LUX * k * dist * dist, 0, angle, .55, 2);
    s.position.copy(from); s.target.position.copy(to);
    if (tier.name === 'high') {
      s.castShadow = true;
      s.shadow.mapSize.set(1024, 1024);
      s.shadow.camera.near = Math.max(1, dist - p.r - 3); s.shadow.camera.far = dist + p.r + 4;
      s.shadow.bias = -.0003; s.shadow.normalBias = .02; s.shadow.radius = 3;
    }
    scene.add(s, s.target); lights.push(s);
  }
  return { lights, beams };
}
