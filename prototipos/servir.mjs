// Servidor estático mínimo para os protótipos (serve a raiz do repositório,
// para as páginas usarem as fontes de node_modules e public).
// Uso: node prototipos/servir.mjs  →  http://localhost:4400/prototipos/vestido-stefani/
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const tipos = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.otf': 'font/otf', '.json': 'application/json',
};
const porta = Number(process.env.PORT ?? 4400);

createServer(async (req, res) => {
  let caminho = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  if (caminho.includes('..')) { res.writeHead(403).end(); return; }
  let arquivo = join(raiz, caminho);
  try {
    if ((await stat(arquivo)).isDirectory()) arquivo = join(arquivo, 'index.html');
    const corpo = await readFile(arquivo);
    res.writeHead(200, { 'content-type': tipos[extname(arquivo)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(corpo);
  } catch {
    res.writeHead(404).end('404');
  }
}).listen(porta, () => console.log(`http://localhost:${porta}/prototipos/vestido-stefani/`));
