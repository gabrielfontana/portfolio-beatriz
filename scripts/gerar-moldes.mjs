// Gera as imagens publicadas da seção de moldes a partir dos originais de cada pasta de conteúdo.
// Regra de ouro: NUNCA altera os originais (original-*.*), o molde.dxf, o molde.pdf nem o index.md.
// Só (re)escreve os arquivos gerados, já no tamanho de publicação e com a marca d'água:
//   moldes/<peça>/molde.jpg    ← molde.pdf          (a página do PDF do molde.me, como foi feita)
//   moldes/<peça>/croqui.jpg   ← original-croqui.*
//   moldes/<peça>/foto-N.jpg   ← original-foto-N.*  (fotos da peça pronta, giradas pelo EXIF)
// O molde.jpg é recortado no MESMO enquadramento do desenho que o site faz a partir do molde.dxf
// (src/lib/molde.ts): assim, ao trocar o PDF pela animação, as linhas novas caem em cima das do PDF.
import sharp from 'sharp';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { comMarca } from './gerar-croquis.mjs';
import { lerDxf, montarMolde, MARGEM_MOLDE } from '../src/lib/molde.ts';

// No Windows o cache do sharp mantém arquivos abertos e impede regravar.
sharp.cache(false);

const JPEG = { quality: 86, chromaSubsampling: '4:4:4', mozjpeg: true };
/** Lado maior das fotos e croquis publicados (o Astro ainda gera tamanhos menores para a tela). */
const LADO_MAXIMO = 1800;
/** Largura em que a página do PDF é desenhada antes do recorte (linhas finas continuam nítidas). */
const LARGURA_PDF = 3000;
/** Largura final do molde.jpg. */
const LARGURA_MOLDE = 2000;

const raiz = fileURLToPath(new URL('../src/content/moldes/', import.meta.url));

/** Acha `<prefixo>.<ext>` (jpg, jpeg, png ou webp) na pasta, ou null. */
function acharOriginal(pasta, prefixo) {
  const nome = readdirSync(pasta).find((f) => new RegExp(`^${prefixo}\\.(jpe?g|png|webp)$`, 'i').test(f));
  return nome ? join(pasta, nome) : null;
}

async function gerarImagem(original, destino) {
  const limpa = await sharp(original)
    .rotate() // aplica a orientação do EXIF (fotos de celular)
    .flatten({ background: '#ffffff' })
    .resize({ width: LADO_MAXIMO, height: LADO_MAXIMO, fit: 'inside', withoutEnlargement: true })
    .toBuffer();
  writeFileSync(destino, await (await comMarca(limpa)).jpeg(JPEG).toBuffer());
}

/** Desenha a 1ª página do PDF em PNG (fundo branco). */
export async function pdfEmImagem(caminhoPdf, largura = LARGURA_PDF) {
  const tarefa = getDocument({ data: new Uint8Array(readFileSync(caminhoPdf)), verbosity: 0 });
  const pdf = await tarefa.promise;
  const pagina = await pdf.getPage(1);
  const vp = pagina.getViewport({ scale: largura / pagina.getViewport({ scale: 1 }).width });
  const { canvas, context } = pdf.canvasFactory.create(Math.round(vp.width), Math.round(vp.height));
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  await pagina.render({ canvasContext: context, canvas, viewport: vp }).promise;
  const png = canvas.toBuffer('image/png');
  await tarefa.destroy();
  return png;
}

/** Caixa (em px) do que está desenhado na imagem, sem a moldura da página (alguns PDFs têm). */
async function caixaDaTinta(png) {
  const { data, info } = await sharp(png).greyscale().raw().toBuffer({ resolveWithObject: true });
  // a moldura fica no primeiro ou segundo pixel; setas do fio podem chegar bem perto da borda
  const borda = 4;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let y = borda; y < info.height - borda; y++) {
    for (let x = borda; x < info.width - borda; x++) {
      if (data[(y * info.width + x) * info.channels] < 200) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return { x0, y0, x1, y1 };
}

/**
 * Recorta a página do PDF no enquadramento do desenho do DXF. A escala sai da comparação entre a
 * caixa de todas as linhas do DXF e a caixa da tinta no PDF (o molde.me usa a mesma escala nos dois eixos).
 */
export async function gerarMoldePdf(pasta) {
  const dxf = lerDxf(readFileSync(join(pasta, 'molde.dxf'), 'utf8'));
  const molde = montarMolde(dxf);
  const png = await pdfEmImagem(join(pasta, 'molde.pdf'));
  const tinta = await caixaDaTinta(png);
  // caixa de todas as linhas do DXF (corte, costura, fio, piques)
  let X0 = Infinity, Y0 = Infinity, X1 = -Infinity, Y1 = -Infinity;
  for (const p of dxf.polilinhas) for (const [x, y] of p.pontos) {
    X0 = Math.min(X0, x); Y0 = Math.min(Y0, y); X1 = Math.max(X1, x); Y1 = Math.max(Y1, y);
  }
  const escala = (tinta.x1 - tinta.x0) / (X1 - X0);
  const escalaY = (tinta.y1 - tinta.y0) / (Y1 - Y0);
  if (Math.abs(escala / escalaY - 1) > 0.03) {
    throw new Error(`${pasta}: o PDF não bate com o DXF (escalas ${escala.toFixed(3)} × ${escalaY.toFixed(3)}). São do mesmo molde?`);
  }
  // origem do desenho do site: canto da caixa das linhas fechadas (o corte), menos a margem
  let cx0 = Infinity, cy1 = -Infinity;
  for (const p of dxf.polilinhas) {
    if (!p.fechada) continue;
    for (const [x, y] of p.pontos) { cx0 = Math.min(cx0, x); cy1 = Math.max(cy1, y); }
  }
  const esquerda = Math.round(tinta.x0 + (cx0 - MARGEM_MOLDE - X0) * escala);
  const topo = Math.round(tinta.y0 + (Y1 - (cy1 + MARGEM_MOLDE)) * escala);
  const largura = Math.round(molde.largura * escala);
  const altura = Math.round(molde.altura * escala);
  // o recorte pode passar da página: completa com branco
  const meta = await sharp(png).metadata();
  const fora = {
    left: Math.max(0, -esquerda),
    top: Math.max(0, -topo),
    right: Math.max(0, esquerda + largura - meta.width),
    bottom: Math.max(0, topo + altura - meta.height),
  };
  // em passos separados: numa mesma cadeia o sharp recortaria antes de completar
  const completa = await sharp(png).extend({ ...fora, background: '#ffffff' }).toBuffer();
  const recorte = await sharp(completa)
    .extract({ left: esquerda + fora.left, top: topo + fora.top, width: largura, height: altura })
    .resize({ width: LARGURA_MOLDE })
    .flatten({ background: '#ffffff' })
    .toBuffer();
  writeFileSync(join(pasta, 'molde.jpg'), await (await comMarca(recorte)).jpeg(JPEG).toBuffer());
  return { escala, escalaY };
}

/** Gera molde.jpg, croqui.jpg e foto-N.jpg da pasta; devolve quantas imagens gravou. */
export async function gerarMolde(pasta) {
  let n = 0;
  if (existsSync(join(pasta, 'molde.pdf'))) {
    await gerarMoldePdf(pasta);
    n++;
  }
  const croqui = acharOriginal(pasta, 'original-croqui');
  if (croqui) {
    await gerarImagem(croqui, join(pasta, 'croqui.jpg'));
    n++;
  }
  for (let i = 1; ; i++) {
    const foto = acharOriginal(pasta, `original-foto-${i}`);
    if (!foto) break;
    await gerarImagem(foto, join(pasta, `foto-${i}.jpg`));
    n++;
  }
  return n;
}

async function main() {
  if (!existsSync(raiz)) return;
  const pastas = readdirSync(raiz, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  for (const nome of pastas) {
    const pasta = join(raiz, nome);
    for (const arquivo of ['molde.dxf', 'molde.pdf']) {
      if (!existsSync(join(pasta, arquivo))) throw new Error(`moldes/${nome}: falta o ${arquivo}`);
    }
    console.log(`  molde ${nome} (${await gerarMolde(pasta)} imagens)`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
