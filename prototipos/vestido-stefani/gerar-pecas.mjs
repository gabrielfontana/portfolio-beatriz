// Lê o DXF exportado do molde.me e grava pecas.js com o contorno (linha de corte)
// e a linha de costura de cada peça, em coordenadas do DXF (y para cima).
// Uso: node prototipos/vestido-stefani/gerar-pecas.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const pasta = dirname(fileURLToPath(import.meta.url));
const linhas = readFileSync(join(pasta, 'molde.dxf'), 'utf8').split(/\r?\n/);
const polis = [];
let atual = null, vert = null;
for (let i = 0; i + 1 < linhas.length; i += 2) {
  const c = linhas[i].trim(), v = linhas[i + 1].trim();
  if (c === '0') {
    if (vert) { atual.pts.push(vert); vert = null; }
    if (v === 'POLYLINE') { atual = { pts: [] }; polis.push(atual); }
    else if (v === 'VERTEX' && atual) vert = [0, 0];
    else if (v === 'SEQEND') atual = null;
    continue;
  }
  if (vert) { if (c === '10') vert[0] = +v; if (c === '20') vert[1] = +v; }
}

// Índices das polilinhas no DXF (ordem em que o molde.me grava): corte, costura.
const mapa = {
  forro: [0, 3],
  busto: [4, 7],
  faixa: [8, 11],
  costa: [12, 15],
  saia: [16, 17],
  alca: [20, null],
  laco: [23, null],
  no: [26, null],
};

// Simplifica: mantém pontos a pelo menos `d` unidades do anterior.
const enxugar = (pts, d = 3) => {
  const r = [pts[0]];
  for (const p of pts) {
    const q = r[r.length - 1];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= d) r.push(p);
  }
  return r.map(([x, y]) => [+x.toFixed(1), +y.toFixed(1)]);
};

const pecas = {};
for (const [nome, [corte, costura]] of Object.entries(mapa)) {
  pecas[nome] = {
    corte: enxugar(polis[corte].pts),
    costura: costura == null ? null : enxugar(polis[costura].pts),
  };
}
writeFileSync(join(pasta, 'pecas.js'), `// Gerado por gerar-pecas.mjs a partir de molde.dxf. Não edite à mão.\nexport const PECAS = ${JSON.stringify(pecas)};\n`);
for (const [n, p] of Object.entries(pecas)) console.log(n, p.corte.length, p.costura?.length ?? '-');
