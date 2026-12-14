// Dimensões e implantação do salão (metros). Mudou aqui, muda a cena inteira.
export const RAD = 42;        // raio do pavilhão
export const H = 15;          // pé-direito do átrio
export const MZ_Y = 6.5;      // nível do mezanino (2º andar)
export const MZ_R = 27;       // raio interno do mezanino (borda com guarda-corpo)
export const MZ_T = .45;      // espessura da laje

// colunas-árvore do átrio [x, z] — posições calculadas para que os topos (raio FLARE_R)
// nunca se toquem nem invadam claraboias, pedestais, lago, parede ou trajetos da câmera
export const FLARE_R = 4.6;
export const COLUMNS = [[13, 20], [19, -14], [-16, 17], [-19, -14], [5, -23], [-17, 1], [-2, 15]];   // removidas: [-2,-1] e [8,-8] (entre o Hotel e a SESI)
// claraboias [x, z, raio]
export const SKYLIGHTS = [[-3, -15, 5.0], [6, 7, 5.4], [-13, -24, 6.0], [23, 13, 6.0], [-24, 9, 5.0], [-8, 24, 5.0], [16, -24, 4.8], [24, -5, 4.7], [-11, -7, 4.4], [-10, 9, 4.4]];
// lago sinuoso (linha central) — passa pelas colunas [-16, 17] e [-17, 1], que ficam dentro d'água
export const POOL = [[-6, 35], [-9, 25], [-16, 17], [-20, 9], [-17, 1], [-21, -9], [-22, -19]];
export const POOL_W = 2.2;
// parede curva com logo e painel: centro, raio, ângulo inicial e abertura
export const WALL = { cx: -3, cz: 4, r: 24, t0: Math.PI / 2 - .6, tl: 1.2, h: 10 };
// jardineiras no térreo [x, z, raio, escala da planta, tipo]
export const PLANTERS = [
  [-5, 22, 1.6, 1.7, 'tropical'], [-12.5, -3, 1.5, 1.4, 'palm'], [16.3, -6, 1.4, 1.4, 'tree'], [-1, -31, 2, 1.6, 'tropical'],
  [12, 26, 1.5, 1.4, 'tree'], [22, -16, 1.4, 1.2, 'tree'], [-29, 6, 1.8, 1.4, 'palm'], [-19, -31, 1.6, 1.3, 'tropical'],
  [5, 31, 1.2, 1.3, 'tropical'], [22, 22, 1.3, 1.2, 'palm'], [-26, 22, 1.4, 1.3, 'tropical'], [24, -24, 1.3, 1.2, 'tropical'],
];
export const PODS = [[11, 17, .4], [13.5, 14.5, -.5]];

// cafeteria: mesas de bistrô [x, z, cadeiras, rotação]
export const CAFE = [
  { x: 3, z: 17.5, chairs: 3, rot: 0 }, { x: 6, z: 18.8, chairs: 2, rot: .8 }, { x: 4.6, z: 15, chairs: 3, rot: .3 },
];
