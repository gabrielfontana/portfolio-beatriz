// O Vestido Stefani pronto, no manequim, como na prova (fotos de frente e de costas):
// - frente: decote em V largo e profundo, com dois bojos que se encontram no pé do V,
//   sobre a faixa, e a ponta de cada bojo na lateral do busto, de onde a alça sobe quase
//   reta; a faixa vai do pé dos bojos até a cintura;
// - costas: decote baixo em U, subindo até um bico de cada lado, onde a alça se prende;
//   sob o braço, o bojo desce e as costas sobem: um V liga a frente às costas;
// - saia godê inteira, até o chão, presa na cintura;
// - alças finas da ponta de cada bojo, por cima do ombro, até o bico das costas;
// - laço grande no meio das costas, na cintura, com duas pontas caídas sobre a saia.
// Corpete e saia são UMA malha só (o tecido continua na cintura). Medidas em cm, cintura
// em y = 0, ângulo th = 0 na frente (para a câmera), como em molde.js.
// Puro (sem desenho): devolve posições e índices; quem desenha é o app.js.
import { TAU, lerp, clamp, eio, cyl, rCorpo } from './molde.js';

const FOLGA = 0.45;                         // tecido a esta distância do corpo
const passo = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------- Recorte de cima: decote em V, cavas e costas ----------
const APICE_TH = 1.0, APICE_Y = 27;        // ponta do bojo, na lateral do busto (onde nasce a alça)
const CAVA_TH = 1.5, CAVA_Y = 18;          // sob o braço: o fundo do V entre o bojo e as costas
const PICO_TH = 2.14, PICO_Y = 26;         // bico das costas (onde a alça desce e se prende)
const COSTAS_Y = 13;                       // decote das costas, no meio (em U)
const pe = (a) => 10.5 + 2.5 * Math.pow(clamp(a / CAVA_TH), 2); // pé dos bojos (emenda com a faixa)
function topo(th) {
  const a = Math.abs(th);
  // o V: de frente, cada borda é quase uma reta do pé do V até a ponta do bojo
  if (a <= APICE_TH) return lerp(pe(0), APICE_Y, Math.sin(a) / Math.sin(APICE_TH));
  if (a <= CAVA_TH) return lerp(APICE_Y, CAVA_Y, passo(APICE_TH, CAVA_TH, a));  // bojo desce até sob o braço
  if (a <= PICO_TH) return lerp(CAVA_Y, PICO_Y, passo(CAVA_TH, PICO_TH, a));    // as costas sobem até o bico
  const t = (a - PICO_TH) / (Math.PI - PICO_TH);
  return COSTAS_Y + (PICO_Y - COSTAS_Y) * (1 - t) * (1 - t);                    // e descem em U até o meio
}

// ---------- Corpete ----------
// O tecido não entra no vão entre os seios: usa o maior entre o corpo e a média dos vizinhos.
const rLiso = (th, y) => Math.max(rCorpo(th, y), (rCorpo(th - 0.14, y) + rCorpo(th + 0.14, y)) / 2);
// Volume dos bojos (o tecido arma um pouco sobre o busto) e vincos das costuras.
function raioCorpete(th, y) {
  const a = Math.abs(th);
  let r = rLiso(th, y) + FOLGA;
  if (a < CAVA_TH) {
    const base = pe(a), w = (y - base) / Math.max(1, topo(th) - base);
    if (w > 0) r += 0.6 * Math.pow(Math.sin(Math.PI * Math.min(w, 1)), 1.2) * Math.sin(Math.PI * Math.min(1, (a + 0.08) / CAVA_TH));
    r -= 0.14 * Math.exp(-(((y - base) / 0.55) ** 2)) * (1 - passo(CAVA_TH - 0.25, CAVA_TH, a)); // costura sob o busto
  }
  return r - vincoCintura(y);
}
const vincoCintura = (y) => 0.16 * Math.exp(-((y / 0.6) ** 2));

// ---------- Saia godê ----------
// h: 0 na cintura, 1 na barra. Godê: ondas largas (10 por volta) e outras menores (17).
function saia(th, h) {
  const g = Math.cos(10 * th + 0.6), g2 = Math.cos(17 * th + 1.3);
  const altura = -h * 104 + h * h * 2.4 * g;
  const livre = rCorpo(th, 0) + FOLGA + h * 36 + Math.pow(h, 1.15) * (10.5 * g + 3 * g2);
  // apoia no quadril sem entrar no corpo (máximo suave); na cintura, encosta no corpete
  const pele = rCorpo(th, altura) + 1.2, d = livre - pele;
  const apoio = (livre + pele + Math.sqrt(d * d + 4)) / 2;
  return { y: altura, r: lerp(livre, apoio, eio(clamp(h / 0.06))) - vincoCintura(altura) };
}
// raio da saia no ângulo th e na altura y (para o laço deitar sobre ela)
function raioSaia(th, y) {
  let a = 0, b = 1;
  for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (saia(th, m).y > y) a = m; else b = m; }
  return saia(th, (a + b) / 2).r;
}

// ---------- Malhas ----------
function grade(nu, nv, ponto) {
  const posicoes = new Float32Array((nu + 1) * (nv + 1) * 3), indices = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) posicoes.set(ponto(i / nu, j / nv), (j * (nu + 1) + i) * 3);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const k = j * (nu + 1) + i, k2 = k + nu + 1;
    indices.push(k, k2, k + 1, k + 1, k2, k2 + 1);
  }
  return { posicoes, indices: new Uint32Array(indices) };
}

// Corpo do vestido: colunas na volta (th de -π a π; a coluna do meio é o fundo do V) e linhas
// de baixo para cima: bainha (virada para dentro), saia, corpete e a borda de cima (virada).
function corpo() {
  const NA = 360, NS = 96, NB = 72;
  const linhas = [];
  linhas.push((th) => { const s = saia(th, 1); return cyl(th, s.y + 1.2, s.r - 0.7); }); // bainha por dentro
  for (let i = NS; i >= 0; i--) {
    const h = Math.pow(i / NS, 1.25); // mais linhas perto da cintura
    linhas.push((th) => { const s = saia(th, h); return cyl(th, s.y, s.r); });
  }
  for (let k = 1; k <= NB; k++) {
    const t = Math.pow(k / NB, 0.9);
    linhas.push((th) => { const y = t * topo(th); return cyl(th, y, raioCorpete(th, y)); });
  }
  linhas.push((th) => { const y = topo(th) - 0.35; return cyl(th, y, raioCorpete(th, y) - 0.45); }); // borda virada
  return grade(NA, linhas.length - 1, (u, v) => linhas[Math.round(v * (linhas.length - 1))](-Math.PI + u * TAU));
}

// Fita (alça, laço): caminho C(s), direção da largura L(s) e largura W(s).
function fita(ns, nu, caminho, lado, largura) {
  return grade(nu, ns, (u, s) => {
    const p = caminho(s), l = lado(s), w = largura(s) * (u - 0.5);
    return [p[0] + l[0] * w, p[1] + l[1] * w, p[2] + l[2] * w];
  });
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((c) => c / l); };

// Alça: da ponta do bojo, por cima do ombro, até o bico das costas, deitada no corpo o
// caminho todo. O caminho fica num plano quase vertical (de frente para trás): de um centro
// dentro do peito, saem raios em leque (da frente, por cima, até as costas), e em cada raio
// a alça fica logo acima de onde ele sai do corpo. Assim ela contorna o ombro como fita.
function alca(l) {
  const naPele = (th, y, dr) => cyl(th, y, rLiso(th, y) + dr);
  const A = naPele(l * APICE_TH, APICE_Y - 0.8, FOLGA);           // um pouco abaixo da ponta: costurada no bojo
  const thB = l * PICO_TH, B = naPele(thB, topo(thB) - 0.8, FOLGA);
  const YC = 22;                                                   // centro do leque (dentro do tórax)
  const dentro = (x, y, z) => Math.hypot(x, z) < rLiso(Math.atan2(x, z), y);
  const fA = Math.atan2(A[1] - YC, A[2]), fB = Math.atan2(B[1] - YC, B[2]);
  const xOmbro = l * 11.5; // no meio do ombro, quase na direção da ponta do bojo
  // a alça sobe quase reta da ponta do bojo até o ombro e desce até o bico das costas
  const xDe = (f) => (f < Math.PI / 2 ? lerp(A[0], xOmbro, clamp((f - fA) / (Math.PI / 2 - fA))) : lerp(xOmbro, B[0], clamp((f - Math.PI / 2) / (fB - Math.PI / 2))));
  const N = 120, pts = [];
  for (let k = 0; k <= N; k++) {
    const f = lerp(fA, fB, k / N), x = xDe(f), dy = Math.sin(f), dz = Math.cos(f);
    let a = 0, b = 45; // em a, dentro do corpo; em b, fora
    for (let i = 0; i < 32; i++) { const m = (a + b) / 2; if (dentro(x, YC + dy * m, dz * m)) a = m; else b = m; }
    const t = b + FOLGA;
    pts.push([x, YC + dy * t, dz * t]);
  }
  // suaviza (as medidas do corpo vêm de uma tabela) sem mexer nas pontas
  for (let passada = 0; passada < 6; passada++)
    for (let k = 1; k < N; k++) pts[k] = pts[k].map((c, i) => (pts[k - 1][i] + 2 * c + pts[k + 1][i]) / 4);
  const caminho = (s) => {
    const f = clamp(s) * N, k = Math.min(N - 1, Math.floor(f)), t = f - k;
    return pts[k].map((c, i) => lerp(c, pts[k + 1][i], t));
  };
  const lado = (s) => {
    const e = 1 / N, t = sub(caminho(Math.min(1, s + e)), caminho(Math.max(0, s - e)));
    const p = caminho(s), fora = norm([0, p[1] - YC, p[2]]); // para fora, no plano do leque
    return norm(cross(t, fora));
  };
  return fita(N, 2, caminho, lado, () => 0.9);
}

// Laço nas costas, na cintura: duas voltas, o nó e duas pontas caídas sobre a saia.
const LACO_Y = 1.5;
function laco() {
  const zb = -(rCorpo(Math.PI, LACO_Y) + FOLGA);
  const pecas = [];
  for (const l of [-1, 1]) {
    // volta: f de 0 a 2π (0 = no nó); a fita alarga para fora; a largura fica na vertical
    pecas.push(grade(8, 80, (u, v) => {
      const f = v * TAU, fora = (1 - Math.cos(f)) / 2;
      return [
        l * 15.5 * Math.pow(fora, 0.8),
        LACO_Y + (u - 0.5) * (6 + 11 * fora) - 3 * Math.pow(fora, 1.3),     // a volta cai um pouco
        zb - 2.8 - 3.2 * Math.sin(f) * (0.35 + fora) - 1.0 * fora + 0.6 * Math.sin(Math.PI * u) * fora, // e é fofa
      ];
    }));
    // ponta caída: deitada sobre a saia, abrindo para o lado, com o fim cortado na diagonal
    const raioDaPonta = new Map(); // por linha: o maior raio da saia sob a largura da ponta
    pecas.push(grade(8, 60, (u, s) => {
      const y = LACO_Y - 2.5 - 38 * s, w = 7 + 3.5 * s, thc = Math.PI - l * (0.1 + 0.3 * s);
      if (!raioDaPonta.has(s)) {
        let m = 0;
        for (let k = 0; k <= 8; k++) m = Math.max(m, raioSaia(thc + (k / 8 - 0.5) * (w / 18), y));
        raioDaPonta.set(s, m);
      }
      const R = raioDaPonta.get(s) + 0.7 + 0.6 * Math.sin(Math.PI * s);
      const th = thc + (u - 0.5) * (w / R);
      return cyl(th, y + Math.pow(s, 6) * (u - 0.5) * 4 * l, R);
    }));
  }
  // nó: uma fita enrolada no meio
  pecas.push(grade(6, 40, (u, v) => {
    const f = v * TAU;
    return [(u - 0.5) * 4.8, LACO_Y - 0.5 + 3.8 * Math.sin(f), zb - 2.9 + 3.1 * Math.cos(f)];
  }));
  return pecas;
}

function construirVestido() {
  return { corpo: corpo(), alcas: [alca(1), alca(-1)], laco: laco() };
}

export { construirVestido };
