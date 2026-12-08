// Protótipo: o molde plano do Vestido Stefani (DXF do molde.me) e o vestido pronto em 3D.
// Desenho com Three.js (WebGL): luz por pixel, sombras, cetim com brilho de tecido,
// manequim e mesa de corte. A mesa e a linha do tempo vêm de molde.js; o vestido, de vestido.js.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU, CHAO, CORTE, TOTAL, lerp, clamp, eio, fase, cyl, rCorpo, instancias, posicao, camera, definirCorpo } from './molde.js';
import { construirVestido } from './vestido.js';

const FUNDO = new THREE.Color('#ebe5d6');
const PAPEL = new THREE.Color('#f4f1e8');
const CETIM = new THREE.Color('#a9c3d6');
const BORDO = new THREE.Color('#651600');
const BORDO_CLARO = new THREE.Color('#8a2a14');

// ---------- Renderizador, cena e luz ----------
const canvas = document.getElementById('cena');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const cena = new THREE.Scene();
cena.background = FUNDO;
cena.fog = new THREE.Fog(FUNDO, 900, 2400);
const pmrem = new THREE.PMREMGenerator(renderer);
cena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
cena.environmentIntensity = 0.7;

const sol = new THREE.DirectionalLight(0xfff6ea, 1.9);
sol.position.set(-90, 220, 170);
sol.target.position.set(0, -40, 0);
sol.castShadow = true;
sol.shadow.mapSize.set(4096, 4096);
Object.assign(sol.shadow.camera, { left: -420, right: 420, top: 420, bottom: -420, near: 20, far: 1200 });
sol.shadow.bias = -0.0004;
sol.shadow.normalBias = 0.6;
sol.shadow.radius = 4;
cena.add(sol, sol.target);
const preenchimento = new THREE.DirectionalLight(0xdfe8ff, 0.5);
preenchimento.position.set(160, 60, -120);
cena.add(preenchimento);

const cam = new THREE.PerspectiveCamera(30, 1, 20, 6000); // near alto: mais precisão de profundidade para as camadas do molde

// ---------- Mesa de corte (grade de 5 cm, linhas fortes a cada 25 cm) ----------
{
  const LADO = 1100, PX = 4096, c = document.createElement('canvas');
  c.width = c.height = PX;
  const g = c.getContext('2d');
  g.fillStyle = '#ebe5d6'; g.fillRect(0, 0, PX, PX);
  for (let cm = 0; cm <= LADO; cm += 5) {
    const p = (cm / LADO) * PX;
    g.strokeStyle = cm % 25 === 0 ? 'rgba(101,22,0,0.20)' : 'rgba(101,22,0,0.08)';
    g.lineWidth = cm % 25 === 0 ? 2 : 1;
    g.beginPath(); g.moveTo(p, 0); g.lineTo(p, PX); g.moveTo(0, p); g.lineTo(PX, p); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const mesa = new THREE.Mesh(new THREE.PlaneGeometry(LADO, LADO), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
  mesa.rotation.x = -Math.PI / 2;
  mesa.position.set(-120, CHAO - 0.05, 40); // cobre a mesa de corte (à esquerda) e o manequim
  mesa.receiveShadow = true;
  cena.add(mesa);
}

// ---------- Manequim: busto feminino de malha canelada, pescoço e suporte dourados ----------
const OURO = new THREE.MeshStandardMaterial({ color: '#c9a24e', metalness: 1, roughness: 0.28 });
const manequim = new THREE.Group();
{
  // textura canelada (bump) para a malha
  const c = document.createElement('canvas');
  c.width = 64; c.height = 8;
  const g = c.getContext('2d');
  for (let x = 0; x < 64; x++) { const v = Math.round(128 + 110 * Math.sin((x / 64) * TAU)); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 1, 8); }
  const canelado = new THREE.CanvasTexture(c);
  canelado.wrapS = canelado.wrapT = THREE.RepeatWrapping;
  canelado.repeat.set(72, 1);
  canelado.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const malha = new THREE.MeshPhysicalMaterial({ color: '#e4d9c3', roughness: 0.92, sheen: 1, sheenColor: '#fffaf0', sheenRoughness: 0.8, bumpMap: canelado, bumpScale: 0.35 });

  // corpo: superfície paramétrica a partir do perfil do molde.js
  const NA = 160, Y0 = -25, Y1 = 48, NY = 146;
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= NY; j++) {
    const y = lerp(Y0, Y1, j / NY);
    for (let i = 0; i <= NA; i++) {
      const a = (i / NA) * TAU;
      pos.push(...cyl(a, y, rCorpo(a, y)));
      uv.push(i / NA, j / NY);
    }
  }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NA; i++) {
    const k = j * (NA + 1) + i, k2 = k + NA + 1;
    idx.push(k, k2, k + 1, k + 1, k2, k2 + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // costura do início/fim da volta: média das normais, para não aparecer um vinco
  const n = geo.attributes.normal;
  for (let j = 0; j <= NY; j++) {
    const a = j * (NA + 1), b = a + NA;
    const m = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, m.x, m.y, m.z); n.setXYZ(b, m.x, m.y, m.z);
  }
  const corpo = new THREE.Mesh(geo, malha);
  corpo.castShadow = corpo.receiveShadow = true;
  manequim.add(corpo);

  const tampa = (y, material, sobe) => {
    const p = [0, y + sobe, 0], ix = [];
    for (let i = 0; i <= NA; i++) { const a = (i / NA) * TAU; p.push(...cyl(a, y, rCorpo(a, y))); }
    for (let i = 1; i <= NA; i++) ix.push(0, i, i + 1);
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g2.setIndex(ix); g2.computeVertexNormals();
    const m = new THREE.Mesh(g2, material);
    m.material.side = THREE.DoubleSide;
    m.castShadow = true;
    manequim.add(m);
  };
  tampa(Y1, OURO.clone(), 0.9);
  tampa(Y0, new THREE.MeshStandardMaterial({ color: '#ddd3c0', roughness: 0.9 }), -0.6);

  const peca = (geo2, x, y, z) => { const m = new THREE.Mesh(geo2, OURO); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; manequim.add(m); };
  peca(new THREE.CylinderGeometry(1.1, 1.1, Y0 - (CHAO + 12), 24), 0, (Y0 + CHAO + 12) / 2, 0);   // haste
  peca(new THREE.CylinderGeometry(1.8, 1.8, 3, 24), 0, -57, 0);                                   // anel de regulagem
  peca(new THREE.SphereGeometry(1.5, 20, 12), 0, Y0 - 0.8, 0);                                    // encaixe sob o busto
  peca(new THREE.BoxGeometry(30, 2.4, 2.4), 0, CHAO + 11.2, 0);                                   // travessa do H
  for (const x of [-14, 14]) {
    peca(new THREE.BoxGeometry(2.4, 12.4, 2.4), x, CHAO + 6.2, 0);                                // pés
    peca(new THREE.BoxGeometry(2.4, 2.2, 32), x, CHAO + 1.1, 0);                                  // sapatas
  }
  cena.add(manequim);
}
let manequimAtivo = manequim;

// ---------- Manequins de verdade (modelos 3D com licença CC BY 4.0) ----------
// Os GLB vêm em metros, com o pé do suporte em y = 0. Aqui viram centímetros, com a
// frente para a câmera (+z) e a cintura em y = 0. Escolha pela URL: ?manequim=patrick
const MANEQUINS = {
  carniceer: {
    arquivo: 'modelos/female_mannequin.glb',
    escala: 135,            // o modelo é pequeno (cintura de 18 cm de largura); 1,35× dá proporções de gente
    cintura: 1.045,         // altura da cintura no arquivo (m)
    giro: 0,                // a frente já está no +z
    torso: (n) => n === 'Mannequin_Mannequin_0',
    suporte: (n) => n.startsWith('Mannequin_Mannequin_2'),
    credito: { titulo: 'Female Mannequin', autor: 'Carniceer', perfil: 'https://sketchfab.com/Carniceer', fonte: 'https://sketchfab.com/3d-models/female-mannequin-c7c0f5d374264899babaa6065452283e' },
  },
  patrick: {
    arquivo: 'modelos/manequim.glb',
    escala: 100,
    cintura: 1.10,
    giro: -Math.PI / 2,     // a frente está no +x
    torso: (n) => n.startsWith('mannequin'),
    suporte: (n) => n.startsWith('stand'),
    credito: { titulo: 'Mannequin Female Torso Stand', autor: 'Patrick Matthew', perfil: 'https://sketchfab.com/patrickmatthew', fonte: 'https://sketchfab.com/3d-models/mannequin-female-torso-stand-2c40edfc236141a3b320f46e08984a91' },
  },
};
const ESCOLHA = MANEQUINS[new URLSearchParams(location.search).get('manequim')] ?? MANEQUINS.carniceer;
{
  const c = ESCOLHA.credito, p = document.getElementById('credito');
  if (p) p.innerHTML = `Manequim 3D: <a href="${c.fonte}">“${c.titulo}”</a>, de <a href="${c.perfil}">${c.autor}</a>, sob licença <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Adaptado (escala e posição).`;
}

async function carregarManequim() {
  const M = ESCOLHA;
  const gltf = await new GLTFLoader().loadAsync(M.arquivo);
  const modelo = new THREE.Group();
  gltf.scene.scale.setScalar(M.escala);
  gltf.scene.rotation.y = M.giro;
  gltf.scene.position.y = -M.cintura * M.escala;
  modelo.add(gltf.scene);
  modelo.updateMatrixWorld(true);
  let torso = null, suporte = null;
  modelo.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    if (M.torso(o.name)) torso = o;
    if (M.suporte(o.name)) suporte = o;
  });
  // o pé do suporte vai para a mesa (a ponta de cima fica escondida dentro do torso)
  if (suporte) {
    const pe = new THREE.Box3().setFromObject(suporte).min.y;
    modelo.attach(suporte);
    suporte.position.y += CHAO - pe;
    modelo.updateMatrixWorld(true);
  }

  // Mede o corpo com raios: para cada altura e ângulo, a distância do eixo até a pele.
  const Y0 = -40, Y1 = 50, NA = 96, raio = new THREE.Raycaster(), tabela = [];
  const origem = new THREE.Vector3(), dir = new THREE.Vector3();
  for (let y = Y0; y <= Y1; y++) {
    const linha = [];
    for (let i = 0; i < NA; i++) {
      const a = (i / NA) * TAU;
      origem.set(...cyl(a, y, 80));
      dir.set(-Math.sin(a), 0, -Math.cos(a));
      raio.set(origem, dir);
      const h = raio.intersectObject(torso, false)[0];
      linha.push(h ? 80 - h.distance : null);
    }
    tabela.push(linha);
  }
  // alturas sem pele (acima do pescoço, abaixo do quadril): repete a última medida
  for (let j = 1; j < tabela.length; j++) for (let i = 0; i < NA; i++) if (tabela[j][i] == null) tabela[j][i] = tabela[j - 1][i];
  for (let j = tabela.length - 2; j >= 0; j--) for (let i = 0; i < NA; i++) if (tabela[j][i] == null) tabela[j][i] = tabela[j + 1][i];
  definirCorpo((th, y) => {
    const fy = clamp(y - Y0, 0, Y1 - Y0), j = Math.min(Math.floor(fy), Y1 - Y0 - 1), ty = fy - j;
    const fa = (((th / TAU) % 1) + 1) % 1 * NA, i = Math.floor(fa) % NA, i2 = (i + 1) % NA, ta = fa - Math.floor(fa);
    const r0 = lerp(tabela[j][i] ?? 12, tabela[j][i2] ?? 12, ta), r1 = lerp(tabela[j + 1][i] ?? 12, tabela[j + 1][i2] ?? 12, ta);
    return lerp(r0, r1, ty);
  });

  cena.remove(manequim);
  cena.add(modelo);
  manequimAtivo = modelo;
}

// ---------- Peças do molde na mesa: papel + contorno (corte) + pesponto (costura) ----------
const papel = new THREE.MeshPhysicalMaterial({
  color: PAPEL, roughness: 0.95, side: THREE.DoubleSide,
  polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, // os traços ficam por cima
});
const matCorte = new LineMaterial({ color: BORDO, linewidth: 1.6, transparent: true, opacity: 0.95, worldUnits: false });
const matCostura = new LineMaterial({ color: BORDO_CLARO, linewidth: 1.1, transparent: true, opacity: 0.85, dashed: true, dashSize: 1.2, gapSize: 0.9, worldUnits: false });

function criarLinha(pol, fechado, material) {
  const pts = fechado ? [...pol, pol[0]] : pol;
  const geo = new LineGeometry();
  geo.setPositions(new Float32Array(pts.length * 3));
  const linha = new Line2(geo, material);
  linha.frustumCulled = false;
  linha.renderOrder = 2;
  cena.add(linha);
  return { linha, pts };
}
function atualizarLinha(l, inst, T, fracao) {
  const arr = l.linha.geometry.attributes.instanceStart.data.array; // pares de pontos por segmento
  let ant = posicao(inst, l.pts[0][0], l.pts[0][1], T);
  for (let i = 1; i < l.pts.length; i++) {
    const p = posicao(inst, l.pts[i][0], l.pts[i][1], T), o = (i - 1) * 6;
    arr[o] = ant[0]; arr[o + 1] = ant[1] + 0.05; arr[o + 2] = ant[2];
    arr[o + 3] = p[0]; arr[o + 4] = p[1] + 0.05; arr[o + 5] = p[2];
    ant = p;
  }
  l.linha.geometry.attributes.instanceStart.data.needsUpdate = true;
  l.linha.geometry.instanceCount = Math.max(1, Math.round((l.pts.length - 1) * fracao));
  if (l.linha.material.dashed) l.linha.computeLineDistances();
}

const pecas3d = instancias.map((inst) => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(inst.verts.length * 3), 3));
  const ix = [], ixInv = [];
  for (const [a, b, c, d] of inst.quads) { ix.push(a, b, c, a, c, d); ixInv.push(a, c, b, a, d, c); }
  const idx = new THREE.BufferAttribute(new Uint32Array(ix), 1), idxInv = new THREE.BufferAttribute(new Uint32Array(ixInv), 1);
  geo.setIndex(idx);
  const malha = new THREE.Mesh(geo, papel);
  malha.frustumCulled = false;
  malha.castShadow = malha.receiveShadow = true;
  cena.add(malha);
  return {
    inst, malha, idx, idxInv, virado: false,
    corte: criarLinha(inst.corte, true, matCorte),
    costura: inst.costura ? criarLinha(inst.costura, false, matCostura) : null,
  };
});
function posicionar(p, T) {
  const arr = p.malha.geometry.attributes.position.array;
  p.inst.verts.forEach(([x, y], i) => { const q = posicao(p.inst, x, y, T); arr[i * 3] = q[0]; arr[i * 3 + 1] = q[1]; arr[i * 3 + 2] = q[2]; });
  p.malha.geometry.attributes.position.needsUpdate = true;
}
// Peças espelhadas (as dobras da saia) ficam com os triângulos ao contrário. Se o lado que a
// câmera vê é o avesso dos triângulos, a sombra é calculada pelo outro lado, cai na própria
// peça e ela fica cinza. Por isso cada peça vira o direito para a câmera.
function voltadaContraCamera(geo) {
  const pos = geo.attributes.position.array, n = geo.attributes.normal.array, c = cam.position;
  let soma = 0;
  for (let i = 0; i < pos.length; i += 3 * 5) soma += n[i] * (c.x - pos[i]) + n[i + 1] * (c.y - pos[i + 1]) + n[i + 2] * (c.z - pos[i + 2]);
  return soma < 0;
}

// ---------- O vestido pronto (vestido.js), em cetim, montado depois de medir o corpo ----------
const cetim = new THREE.MeshPhysicalMaterial({
  color: CETIM, roughness: 0.34, side: THREE.DoubleSide,
  sheen: 1, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.32, clearcoat: 0.18, clearcoatRoughness: 0.4,
});
const vestido = new THREE.Group();
cena.add(vestido);
function malhaDoVestido({ posicoes, indices }) {
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posicoes, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo = mergeVertices(geo, 1e-3); // a volta fechada (e o nó, as voltas do laço) sem vinco de luz
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, cetim);
  m.castShadow = m.receiveShadow = true;
  return m;
}
function montarVestido() {
  vestido.clear();
  const v = construirVestido();
  for (const parte of [v.corpo, ...v.alcas, ...v.laco]) vestido.add(malhaDoVestido(parte));
}

// ---------- Desenho de um instante T ----------
function medir() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  cam.aspect = w / h;
  // enquadra pela menor dimensão (no celular, em pé, cabe a largura)
  cam.fov = (2 * Math.atan(Math.tan(Math.PI / 12) * Math.max(1, 1 / cam.aspect)) * 180) / Math.PI;
  cam.updateProjectionMatrix();
  for (const m of [matCorte, matCostura]) m.resolution.set(w, h);
  pedirQuadro();
}
new ResizeObserver(medir).observe(canvas);

function desenhar(T, giroExtra) {
  const c = camera(T, giroExtra);
  if (lupa && T >= CORTE) { // depuração: câmera mais perto, mirando outra altura
    c.alvo[1] = lupa.y;
    c.olho = c.olho.map((o, i) => c.alvo[i] + (o - c.alvo[i]) * lupa.perto);
  }
  cam.position.set(...c.olho);
  cam.lookAt(...c.alvo);
  cena.fog.near = lerp(c.dist * 1.4, 700, c.ergue);
  cena.fog.far = lerp(c.dist * 3, 1700, c.ergue);

  // O corte: a tela esmaece no papel, a cena troca da mesa para o manequim e volta.
  const veu = Math.max(fase(T, CORTE - 0.4, 0.4) * (T < CORTE ? 1 : 0), T >= CORTE ? 1 - fase(T, CORTE, 0.5) : 0);
  canvas.style.opacity = String(1 - eio(veu));
  const naMesa = T < CORTE;
  manequimAtivo.visible = vestido.visible = !naMesa;

  for (const p of pecas3d) {
    const { inst, malha } = p;
    const desenha = eio(fase(T, 0.1, 1.3));        // o traço de todos os moldes aparece junto
    const escondida = !naMesa || (inst.nome === 'saia' && (inst.ex || inst.ey) && T < 2.0) || desenha <= 0;
    const enche = fase(T, 0.8, 0.8);
    malha.visible = !escondida && enche > 0;
    p.corte.linha.visible = !escondida;
    if (p.costura) p.costura.linha.visible = !escondida;
    if (escondida) continue;
    if (malha.visible) {
      if (!malha.geometry.index) malha.geometry.setIndex(p.virado ? p.idxInv : p.idx);
      posicionar(p, T);
      malha.geometry.computeVertexNormals();
      if (voltadaContraCamera(malha.geometry)) {
        p.virado = !p.virado;
        malha.geometry.setIndex(p.virado ? p.idxInv : p.idx);
        malha.geometry.computeVertexNormals();
      }
      // o papel aparece logo depois do traço
      malha.material.transparent = enche < 1;
      malha.material.opacity = enche;
    }
    const fracao = inst.nome === 'saia' && (inst.ex || inst.ey) ? 1 : desenha;
    atualizarLinha(p.corte, inst, T, fracao);
    if (p.costura) atualizarLinha(p.costura, inst, T, fracao);
  }
  renderer.render(cena, cam);
}

// ---------- Linha do tempo, controles e legenda ----------
const LEGENDAS = [
  [0, '<strong>O molde plano.</strong> As 8 peças do Vestido Stefani, como saem do molde.me: linha de corte e pesponto da costura.'],
  [2.0, '<strong>A saia é cortada na dobra.</strong> O quarto de círculo se abre e vira meio círculo…'],
  [3.3, '<strong>…e é cortada 2 vezes.</strong> As duas metades formam um círculo inteiro: saia godê.'],
  [CORTE, '<strong>O vestido pronto.</strong> Decote em V com bojos, faixa na cintura e saia godê até o chão, em cetim azul.'],
  [9.5, '<strong>As costas.</strong> Decote baixo, alças finas e o laço na cintura, com as pontas caídas sobre a saia.'],
  [13.5, '<strong>Pronto.</strong> Arraste para girar.'],
];
const legenda = document.getElementById('legenda');
const linhaTempo = document.getElementById('linha');
const botaoTocar = document.getElementById('tocar');
const tempo = document.getElementById('tempo');
const reduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let T = reduzido ? TOTAL : 0;
let tocando = !reduzido;
let lupa = null;
let giro = 0, ultimo = null, pedido = false, legendaAtual = -1, carregando = true;

function atualizarUI() {
  linhaTempo.value = String(T / TOTAL);
  tempo.textContent = `${T.toFixed(1).replace('.', ',')} s`;
  botaoTocar.textContent = tocando ? 'Pausar' : T >= TOTAL ? 'Tocar de novo' : 'Continuar';
  let i = 0; while (i + 1 < LEGENDAS.length && LEGENDAS[i + 1][0] <= T) i++;
  if (!carregando && i !== legendaAtual) { legendaAtual = i; legenda.innerHTML = LEGENDAS[i][1]; }
}
function quadro(agora) {
  pedido = false;
  if (tocando) {
    if (ultimo != null) T = Math.min(TOTAL, T + (agora - ultimo) / 1000);
    ultimo = agora;
    if (T >= TOTAL) { tocando = false; ultimo = null; }
  }
  desenhar(T, giro);
  atualizarUI();
  if (tocando) pedirQuadro();
}
function pedirQuadro() { if (!pedido) { pedido = true; requestAnimationFrame(quadro); } }

botaoTocar.addEventListener('click', () => {
  if (T >= TOTAL) { T = 0; giro = 0; }
  tocando = !tocando; ultimo = null; pedirQuadro();
});
document.getElementById('recomecar').addEventListener('click', () => { T = reduzido ? TOTAL : 0; giro = 0; tocando = !reduzido; ultimo = null; pedirQuadro(); });
linhaTempo.addEventListener('input', () => { T = Number(linhaTempo.value) * TOTAL; tocando = false; ultimo = null; pedirQuadro(); });

let arrasto = null;
canvas.addEventListener('pointerdown', (e) => { arrasto = { x: e.clientX, giro }; canvas.setPointerCapture(e.pointerId); canvas.classList.add('arrastando'); });
canvas.addEventListener('pointermove', (e) => { if (!arrasto) return; giro = arrasto.giro + (e.clientX - arrasto.x) * 0.012; pedirQuadro(); });
const soltar = () => { arrasto = null; canvas.classList.remove('arrastando'); };
canvas.addEventListener('pointerup', soltar); canvas.addEventListener('pointercancel', soltar);

// para os testes e para depurar no console
window.__prototipo = {
  medir: () => { const t = performance.now(); desenhar(T, giro); renderer.getContext().finish(); return performance.now() - t; },
  irPara: (t, g = giro) => { T = clamp(t, 0, TOTAL); giro = g; tocando = false; ultimo = null; pedirQuadro(); },
  TOTAL,
  lupa: (perto, y = 15) => { lupa = perto ? { perto, y } : null; pedirQuadro(); },
};
medir();
// a animação só começa com o manequim pronto (o vestido é ajustado ao corpo dele)
const queriaTocar = tocando;
tocando = false;
legenda.textContent = 'Carregando o manequim…';
carregarManequim()
  .catch((e) => console.warn('Manequim 3D não carregou; usando o desenhado.', e))
  .finally(() => { montarVestido(); carregando = false; legendaAtual = -1; tocando = queriaTocar; ultimo = null; pedirQuadro(); });
