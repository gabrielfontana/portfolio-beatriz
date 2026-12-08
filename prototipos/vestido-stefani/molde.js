// O Vestido Stefani na mesa de corte: as peças do molde (DXF do molde.me) deitadas na mesa,
// as dobras da saia abrindo, a linha do tempo e a câmera. Depois do CORTE, a cena pula para o
// manequim com o vestido pronto (modelado em vestido.js).
// Puro (sem desenho): quem desenha é o app.js, com Three.js.
import { PECAS } from './pecas.js';

const TAU = Math.PI * 2;
const K = 0.2;          // unidades do DXF → cm
const CHAO = -110;      // altura da mesa/chão (cm); a cintura do manequim fica em y = 0
const SAIA_C = [986.2, 19.2];             // centro do quarto de círculo (canto das dobras)
const SAIA_R0 = 57.5, SAIA_R1 = 607.5;    // raio da cintura e da barra no DXF
// Linha do tempo: o molde se desenha (0–1,6 s), a saia abre (2,0–4,5 s) e, no CORTE, a cena
// pula para o vestido pronto, que dá uma volta inteira (frente, costas, frente).
const CORTE = 5.4;
const VOLTA_INI = 6.6, VOLTA_DUR = 9.0;
const TOTAL = 16.0;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const eio = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const fase = (T, ini, dur) => clamp((T - ini) / dur);

// ---------- Manequim de busto feminino (cm), usado se o modelo 3D não carregar ----------
// Seção elíptica por altura: [y, meia-largura, meia-profundidade]. Cintura em y = 0.
const SECAO = [
  [-25, 15.5, 11.5], [-17, 17, 12.4], [-8, 15, 11], [0, 12.4, 9.2], [6, 12.9, 9.6], [12, 14.3, 10.1],
  [19, 15.2, 10.2], [26, 15.6, 9.6], [31, 16.4, 8.6], [34.5, 16.1, 7.8], [37, 12.6, 6.8], [39, 7.6, 5.8],
  [40.5, 5.7, 5.3], [48, 5.3, 5.1],
];
function secao(y) {
  if (y <= SECAO[0][0]) return [SECAO[0][1], SECAO[0][2]];
  for (let i = 1; i < SECAO.length; i++) {
    const [y1, a1, b1] = SECAO[i];
    if (y <= y1) {
      const [y0, a0, b0] = SECAO[i - 1];
      const t = (1 - Math.cos((Math.PI * (y - y0)) / (y1 - y0))) / 2;
      return [lerp(a0, a1, t), lerp(b0, b1, t)];
    }
  }
  const u = SECAO[SECAO.length - 1];
  return [u[1], u[2]];
}
// Raio do corpo no ângulo th (0 = frente, para a câmera) e altura y: elipse + seios.
// O corpo pode ser trocado pelo de um modelo 3D (definirCorpo), medido com raios no app.js.
let medida = rCorpoDesenhado;
function rCorpo(th, y) { return medida(th, y); }
function definirCorpo(fn) { medida = fn; }
function rCorpoDesenhado(th, y) {
  const [a, b] = secao(y);
  const s = Math.sin(th), c = Math.cos(th);
  let r = (a * b) / Math.hypot(b * s, a * c);
  if (c > 0) {
    const d = (Math.abs(Math.atan2(s, c)) - 0.43) / 0.36;
    r += 3.4 * Math.exp(-(((y - 21) / 5.5) ** 2)) * Math.exp(-d * d) * c;
  }
  return r;
}
const cyl = (th, y, r) => [r * Math.sin(th), y, r * Math.cos(th)];

// ---------- Malha de cada peça ----------
const caixa = (pts) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x0, y0, x1, y1 };
};
function dentro(pol, x, y) {
  let d = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const [xi, yi] = pol[i], [xj, yj] = pol[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
}
function maisPerto(pol, x, y) {
  let melhor = null, dm = Infinity;
  for (let i = 0; i < pol.length; i++) {
    const a = pol[i], b = pol[(i + 1) % pol.length];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1));
    const px = a[0] + t * dx, py = a[1] + t * dy, d = (px - x) ** 2 + (py - y) ** 2;
    if (d < dm) { dm = d; melhor = [px, py]; }
  }
  return melhor;
}
// Grade sobre a peça; células dentro do contorno; vértices de fora são puxados para a borda.
function malha(pol, n) {
  const b = caixa(pol);
  const passo = Math.max(b.x1 - b.x0, b.y1 - b.y0) / n;
  const nx = Math.ceil((b.x1 - b.x0) / passo), ny = Math.ceil((b.y1 - b.y0) / passo);
  const idx = new Map(), verts = [], quads = [];
  const v = (i, j) => {
    const k = i * 10000 + j;
    if (!idx.has(k)) { idx.set(k, verts.length); verts.push([b.x0 + i * passo, b.y0 + j * passo]); }
    return idx.get(k);
  };
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const xs = [b.x0 + i * passo, b.x0 + (i + 1) * passo], ys = [b.y0 + j * passo, b.y0 + (j + 1) * passo];
    const cantos = [[xs[0], ys[0]], [xs[1], ys[0]], [xs[1], ys[1]], [xs[0], ys[1]]].filter(([x, y]) => dentro(pol, x, y)).length;
    if (dentro(pol, (xs[0] + xs[1]) / 2, (ys[0] + ys[1]) / 2) || cantos >= 2) quads.push([v(i, j), v(i + 1, j), v(i + 1, j + 1), v(i, j + 1)]);
  }
  for (const p of verts) if (!dentro(pol, p[0], p[1])) { const q = maisPerto(pol, p[0], p[1]); p[0] = q[0]; p[1] = q[1]; }
  return { verts, quads };
}
// A saia é um quarto de coroa circular: malha em raio × ângulo.
function espelhar(pol, ex, ey) {
  return pol.map(([x, y]) => [ex ? 2 * SAIA_C[0] - x : x, ey ? 2 * SAIA_C[1] - y : y]);
}
function malhaPolar(ex, ey, nr = 36, na = 56) {
  const a0 = Math.PI / 2, verts = [], quads = [];
  for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) {
    const s = lerp(SAIA_R0, SAIA_R1, i / nr), f = a0 + (j / na) * (Math.PI / 2);
    verts.push([SAIA_C[0] + s * Math.cos(f), SAIA_C[1] + s * Math.sin(f)]);
  }
  for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) {
    const k = i * (na + 1) + j;
    quads.push([k, k + 1, k + na + 2, k + na + 1]);
  }
  return { verts: espelhar(verts, ex, ey), quads };
}

// ---------- Peças na mesa ----------
// A saia é cortada 2x na dobra: 4 quartos. q0 é o desenhado; os outros são espelhos que
// começam dobrados por cima dele e abrem. As outras peças aparecem uma vez, como no DXF.
const instancias = [];
let camada = 0;
function nova(nome, ex = false, ey = false) {
  const p = PECAS[nome];
  const corte = nome === 'saia' ? espelhar(p.corte, ex, ey) : p.corte;
  const costura = p.costura && (nome === 'saia' ? espelhar(p.costura, ex, ey) : p.costura);
  const m = nome === 'saia' ? malhaPolar(ex, ey) : malha(corte, nome === 'alca' ? 40 : 36);
  instancias.push({ nome, camada: camada++, ex, ey, corte, costura, ...m });
}
nova('saia'); nova('saia', true); nova('saia', false, true); nova('saia', true, true);
for (const nome of ['forro', 'busto', 'faixa', 'costa', 'alca', 'laco', 'no']) nova(nome);

// A mesa de corte fica longe do manequim (que está na origem).
const MESA_X = -300, MESA_Z = 0;
const naMesa = (x, y) => [(x - 500) * K + MESA_X, CHAO, -(y - 500) * K + MESA_Z];
const SC = naMesa(SAIA_C[0], SAIA_C[1]);

// Dobras da saia: o quarto espelhado gira em torno da linha de dobra, como papel.
function dobrar(p, inst, T) {
  let [X, Y, Z] = p;
  if (inst.ex) { // dobra vertical: abre entre 2,0 e 3,2 s
    const a = (1 - eio(fase(T, 2.0, 1.2))) * Math.PI, dx = X - SC[0];
    X = SC[0] + dx * Math.cos(a); Y = CHAO + Math.abs(dx) * Math.sin(a);
  }
  if (inst.ey) { // dobra horizontal (a 2ª vez que se corta): abre entre 3,3 e 4,5 s
    const b = (1 - eio(fase(T, 3.3, 1.2))) * Math.PI, dz = Z - SC[2], y0 = Y - CHAO;
    Z = SC[2] + dz * Math.cos(b); Y = CHAO + y0 * Math.cos(b) + Math.abs(dz) * Math.sin(b);
  }
  return [X, Y, Z];
}
function posicao(inst, x, y, T) {
  const p = inst.nome === 'saia' ? dobrar(naMesa(x, y), inst, T) : naMesa(x, y);
  p[1] += inst.camada * 0.25; // cada peça um pouco acima da anterior (sem brigar pela profundidade)
  return p;
}

// ---------- Câmera: de cima, na mesa; depois do CORTE, de frente para o manequim ----------
function camera(T, giroExtra) {
  if (T < CORTE) {
    const abre = eio(fase(T, 2.0, 2.6));
    const alvo = [MESA_X + lerp(0, 59, abre), CHAO, MESA_Z + lerp(0, 59, abre)];
    const dist = lerp(112, 172, abre) / Math.tan(Math.PI / 12);
    const pitch = 89.5 * (Math.PI / 180), yaw = giroExtra;
    const olho = [alvo[0] + dist * Math.cos(pitch) * Math.sin(yaw), alvo[1] + dist * Math.sin(pitch), alvo[2] + dist * Math.cos(pitch) * Math.cos(yaw)];
    return { olho, alvo, ergue: 0, dist };
  }
  const alvo = [0, -30, 0], dist = 86 / Math.tan(Math.PI / 12), pitch = 7 * (Math.PI / 180);
  const yaw = TAU * eio(fase(T, VOLTA_INI, VOLTA_DUR)) + giroExtra;
  const olho = [alvo[0] + dist * Math.cos(pitch) * Math.sin(yaw), alvo[1] + dist * Math.sin(pitch), alvo[2] + dist * Math.cos(pitch) * Math.cos(yaw)];
  return { olho, alvo, ergue: 1, dist };
}

export { TAU, CHAO, CORTE, TOTAL, lerp, clamp, eio, fase, cyl, rCorpo, secao, instancias, posicao, camera, definirCorpo };
