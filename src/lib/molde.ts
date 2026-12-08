// Sem imports: também é importado direto pelo Node (testes e scripts).
// Lê o DXF (AAMA) exportado do molde.me e devolve as peças do molde prontas para desenhar em SVG.
// No arquivo do molde.me, cada peça é gravada como: linha de corte (polilinha fechada), piques ou
// marcações (polilinhas abertas) e linha de costura (fechada, por dentro da de corte). A camada "4"
// guarda os fios do tecido (setas) e os textos dão nome e quantidade de cada peça.

export type Ponto = [number, number];

export interface Polilinha {
  camada: string;
  fechada: boolean;
  pontos: Ponto[];
}

export interface Texto {
  texto: string;
  x: number;
  y: number;
  altura: number;
  angulo: number;
}

export interface Dxf {
  /** Nome do modelo, do comentário "Name:" que o molde.me grava no começo do arquivo. */
  modelo: string;
  polilinhas: Polilinha[];
  textos: Texto[];
}

/** Lê POLYLINE/VERTEX e TEXT do DXF (pares código/valor, uma linha cada). */
export function lerDxf(conteudo: string): Dxf {
  const linhas = conteudo.split(/\r?\n/);
  const polilinhas: Polilinha[] = [];
  const textos: Texto[] = [];
  let modelo = '';
  let poli: Polilinha | null = null;
  let vertice: Ponto | null = null;
  let texto: Texto | null = null;
  let entidade = '';
  const fecharVertice = () => {
    if (vertice && poli) poli.pontos.push(vertice);
    vertice = null;
  };
  for (let i = 0; i + 1 < linhas.length; i += 2) {
    const codigo = linhas[i].trim();
    const valor = linhas[i + 1].replace(/^\s+/, '');
    if (codigo === '999') {
      const m = valor.match(/^Name:\s*(.+)$/);
      if (m) modelo = m[1].trim();
      continue;
    }
    if (codigo === '0') {
      fecharVertice();
      if (texto) textos.push(texto);
      texto = null;
      entidade = valor.trim();
      if (entidade === 'POLYLINE') {
        poli = { camada: '0', fechada: false, pontos: [] };
        polilinhas.push(poli);
      } else if (entidade === 'VERTEX' && poli) {
        vertice = [0, 0];
      } else if (entidade === 'SEQEND') {
        poli = null;
      } else if (entidade === 'TEXT') {
        texto = { texto: '', x: 0, y: 0, altura: 10, angulo: 0 };
      }
      continue;
    }
    if (vertice) {
      if (codigo === '10') vertice[0] = Number(valor);
      else if (codigo === '20') vertice[1] = Number(valor);
    } else if (entidade === 'POLYLINE' && poli) {
      if (codigo === '8') poli.camada = valor.trim();
      else if (codigo === '70') poli.fechada = (Number(valor) & 1) === 1;
    } else if (texto) {
      if (codigo === '1') texto.texto = valor.trim();
      else if (codigo === '10') texto.x = Number(valor);
      else if (codigo === '20') texto.y = Number(valor);
      else if (codigo === '40') texto.altura = Number(valor);
      else if (codigo === '50') texto.angulo = Number(valor);
    }
  }
  fecharVertice();
  if (texto) textos.push(texto);
  return { modelo, polilinhas, textos };
}

// ---------- Geometria ----------

function area(pol: Ponto[]): number {
  let a = 0;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) a += (pol[j][0] + pol[i][0]) * (pol[j][1] - pol[i][1]);
  return Math.abs(a / 2);
}

function dentro(pol: Ponto[], x: number, y: number): boolean {
  let d = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const [xi, yi] = pol[i];
    const [xj, yj] = pol[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
}

function distancia(pol: Ponto[], x: number, y: number): number {
  let melhor = Infinity;
  for (let i = 0; i < pol.length; i++) {
    const a = pol[i];
    const b = pol[(i + 1) % pol.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    melhor = Math.min(melhor, Math.hypot(a[0] + t * dx - x, a[1] + t * dy - y));
  }
  return melhor;
}

function meio(pts: Ponto[]): Ponto {
  const s = pts.reduce((acc, p) => [acc[0] + p[0], acc[1] + p[1]], [0, 0]);
  return [s[0] / pts.length, s[1] / pts.length];
}

/** Tira pontos a menos de `d` unidades do anterior (o molde.me grava curvas bem densas). */
export function enxugar(pts: Ponto[], d = 1.5): Ponto[] {
  if (pts.length <= 3) return pts;
  const r: Ponto[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const q = r[r.length - 1];
    if (Math.hypot(pts[i][0] - q[0], pts[i][1] - q[1]) >= d) r.push(pts[i]);
  }
  r.push(pts[pts.length - 1]);
  return r;
}

// ---------- Peças ----------

export interface Rotulo {
  texto: string;
  x: number;
  y: number;
  altura: number;
  /** Graus no sentido do SVG (horário), sempre legível: entre -90 e 90. */
  angulo: number;
}

export interface Peca {
  /** Nome como está no molde (ex.: "FRENTE 2"). */
  nome: string;
  /** Quantas vezes cortar (ex.: "1x par"); vazio se o molde não diz. */
  quantidade: string;
  corte: Ponto[];
  costura: Ponto[] | null;
  /** Fio do tecido (seta), piques e marcações: linhas abertas dentro da peça. */
  linhas: Ponto[][];
  /** Onde fica o nome da peça. */
  rotulo: Rotulo;
  /** Outros textos da peça: DOBRA, LATERAL, BOLSO... */
  anotacoes: Rotulo[];
}

export interface Molde {
  modelo: string;
  largura: number;
  altura: number;
  pecas: Peca[];
}

/** Folga em volta do desenho, em unidades do DXF (o molde.jpg do PDF usa o mesmo enquadramento). */
export const MARGEM_MOLDE = 12;

const QUANTIDADE = /^\d+\s*x\b/i;
const IGNORAR = /^tecido\b/i;

/**
 * Agrupa as linhas do DXF em peças, já no sistema do SVG (y para baixo, origem no canto com margem).
 * Linha de corte = polilinha fechada que não está dentro de outra; a fechada de dentro é a costura.
 */
export function montarMolde(dxf: Dxf, margem = MARGEM_MOLDE): Molde {
  const fechadas = dxf.polilinhas.filter((p) => p.fechada && p.pontos.length >= 3).sort((a, b) => area(b.pontos) - area(a.pontos));
  type Bruta = { corte: Ponto[]; costura: Ponto[] | null; linhas: Ponto[][]; textos: Texto[] };
  const brutas: Bruta[] = [];
  const dona = (x: number, y: number): Bruta | undefined => {
    const contem = brutas.filter((b) => dentro(b.corte, x, y));
    if (contem.length) return contem[contem.length - 1]; // a menor que contém (estão em ordem de área)
    let melhor: Bruta | undefined;
    let dm = Infinity;
    for (const b of brutas) {
      const d = distancia(b.corte, x, y);
      if (d < dm) [dm, melhor] = [d, b];
    }
    return melhor;
  };
  // Dentro de outra = a maior parte dos pontos dentro (na dobra, a costura encosta no corte).
  const dentroDe = (fora: Ponto[], pts: Ponto[]) => pts.filter(([x, y]) => dentro(fora, x, y)).length >= pts.length * 0.6;
  for (const p of fechadas) {
    const mae = brutas.find((b) => dentroDe(b.corte, p.pontos));
    if (!mae) brutas.push({ corte: p.pontos, costura: null, linhas: [], textos: [] });
    else if (!mae.costura) mae.costura = p.pontos;
    else mae.linhas.push([...p.pontos, p.pontos[0]]);
  }
  for (const p of dxf.polilinhas) {
    if (p.fechada || p.pontos.length < 2) continue;
    const [x, y] = meio(p.pontos);
    dona(x, y)?.linhas.push(p.pontos);
  }
  const modelo = dxf.modelo.trim().toLowerCase();
  for (const t of dxf.textos) {
    if (!t.texto || t.texto.trim().toLowerCase() === modelo || IGNORAR.test(t.texto)) continue;
    dona(t.x, t.y)?.textos.push(t);
  }

  // caixa de tudo, para virar o y e encostar no canto
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of brutas) for (const [x, y] of b.corte) {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  const r = (v: number) => Math.round(v * 10) / 10;
  const ponto = ([x, y]: Ponto): Ponto => [r(x - x0 + margem), r(y1 - y + margem)];
  const rotulo = (t: Texto): Rotulo => {
    let a = -t.angulo; // o DXF gira no sentido anti-horário com y para cima
    a = ((a % 360) + 540) % 360 - 180;
    if (a > 90) a -= 180;
    if (a < -90) a += 180;
    const [x, y] = ponto([t.x, t.y]);
    return { texto: acentuar(t.texto.trim()), x, y, altura: t.altura, angulo: r(a) };
  };

  const pecas = brutas.map((b): Peca => {
    const quantidade = b.textos.find((t) => QUANTIDADE.test(t.texto.trim()));
    const outros = b.textos.filter((t) => t !== quantidade);
    // O nome fica logo acima da quantidade (o molde.me empilha modelo, nome e quantidade);
    // sem quantidade, vale o maior texto da peça.
    const nota = (t: Texto) => (quantidade ? -Math.hypot(t.x - quantidade.x, t.y - quantidade.y) : t.altura);
    const nome = outros.reduce<Texto | undefined>((m, t) => (!m || nota(t) > nota(m) ? t : m), undefined);
    const [cx, cy] = meio(b.corte);
    return {
      nome: acentuar(nome?.texto.trim() ?? ''),
      quantidade: quantidade?.texto.trim() ?? '',
      corte: enxugar(b.corte).map(ponto),
      costura: b.costura && enxugar(b.costura).map(ponto),
      linhas: b.linhas.map((l) => enxugar(l).map(ponto)),
      rotulo: rotulo(nome ?? { texto: '', x: cx, y: cy, altura: 10, angulo: 0 }),
      anotacoes: outros.filter((t) => t !== nome).map(rotulo),
    };
  });
  // de cima para baixo, da esquerda para a direita (como se lê a folha)
  pecas.sort((a, b) => a.corte.reduce((m, p) => Math.min(m, p[1]), Infinity) - b.corte.reduce((m, p) => Math.min(m, p[1]), Infinity) || 0);
  return { modelo: dxf.modelo, largura: r(x1 - x0 + 2 * margem), altura: r(y1 - y0 + 2 * margem), pecas };
}

// O DXF do molde.me sai sem acentos (o PDF tem): devolve os das palavras que aparecem nos moldes.
const ACENTOS: Record<string, string> = { ALCA: 'ALÇA', LACO: 'LAÇO', ELASTICO: 'ELÁSTICO', NO: 'NÓ' };
export function acentuar(texto: string): string {
  return texto.replace(/[A-Za-z]+/g, (p) => {
    const certo = ACENTOS[p.toUpperCase()];
    if (!certo) return p;
    return p === p.toUpperCase() ? certo : p === p.toLowerCase() ? certo.toLowerCase() : certo.charAt(0) + certo.slice(1).toLowerCase();
  });
}

/** "SAIA FR" → "Saia frente": nome da peça para ler fora do desenho. */
export function nomeLegivel(nome: string): string {
  const abreviacoes: Record<string, string> = { fr: 'frente', cost: 'costas', cint: 'cint.' };
  const t = nome
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((p) => abreviacoes[p] ?? p)
    .join(' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/**
 * Tamanho do nome da peça: o pedido, mas reduzido para caber na largura da peça na direção do
 * texto (peças pequenas, como bolsos e lapelas). Usa ~0,68 da altura da fonte por letra.
 */
export function tamanhoQueCabe(peca: Peca, pedido: number): number {
  const a = (peca.rotulo.angulo * Math.PI) / 180;
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  let min = Infinity;
  let max = -Infinity;
  for (const [x, y] of peca.corte) {
    const t = x * dx + y * dy;
    min = Math.min(min, t);
    max = Math.max(max, t);
  }
  const letras = Math.max(peca.nome.length, 1);
  return Math.min(pedido, (0.8 * (max - min)) / (letras * 0.68));
}

/** Caminho SVG de uma lista de pontos. */
export function caminho(pts: Ponto[], fechar: boolean): string {
  return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('') + (fechar ? 'Z' : '');
}
