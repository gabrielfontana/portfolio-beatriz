import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerFrontmatter } from '../../scripts/gerar-croquis.mjs';
import { acentuar, caminho, lerDxf, montarMolde, nomeLegivel, tamanhoQueCabe } from '../../src/lib/molde';

// DXF mínimo no formato do molde.me: um quadrado de corte com a costura por dentro, a seta do fio
// e os textos (modelo, nome e quantidade). Polilinhas e vértices são pares código/valor.
function poli(pontos: Array<[number, number]>, fechada: boolean, camada = '0') {
  const v = pontos.map(([x, y]) => `  0\nVERTEX\n  8\n${camada}\n 10\n${x}\n 20\n${y}\n`).join('');
  return `  0\nPOLYLINE\n  8\n${camada}\n 66\n1\n 70\n${fechada ? 1 : 0}\n 10\n0\n 20\n0\n${v}  0\nSEQEND\n`;
}
function texto(t: string, x: number, y: number, altura: number, angulo = 0) {
  return `  0\nTEXT\n  8\n0\n 10\n${x}\n 20\n${y}\n 40\n${altura}\n  1\n${t}\n 50\n${angulo}\n`;
}
const DXF =
  `999\nName: VESTIDO TESTE\n  0\nSECTION\n  2\nENTITIES\n` +
  texto('VESTIDO TESTE', 50, 60, 8) +
  texto('ALCA', 50, 50, 12) +
  texto('2x', 50, 40, 8) +
  texto('DOBRA', 10, 50, 14, 90) +
  poli([[0, 0], [100, 0], [100, 100], [0, 100]], true) +
  poli([[20, 30], [80, 30]], false) +
  poli([[75, 33], [80, 30], [75, 27]], false) +
  poli([[5, 5], [95, 5], [95, 95], [5, 95]], true) +
  poli([[200, 0], [260, 0], [260, 40], [200, 40]], true) +
  poli([[50, 0], [50, 5]], false, '4') +
  `  0\nENDSEC\n  0\nEOF\n`;

describe('lerDxf', () => {
  it('lê o nome do modelo, as polilinhas (fechadas ou não) e os textos', () => {
    const d = lerDxf(DXF.replace(/\n/g, '\r\n'));
    expect(d.modelo).toBe('VESTIDO TESTE');
    expect(d.polilinhas.map((p) => [p.camada, p.fechada, p.pontos.length])).toEqual([
      ['0', true, 4], ['0', false, 2], ['0', false, 3], ['0', true, 4], ['0', true, 4], ['4', false, 2],
    ]);
    expect(d.polilinhas[0].pontos[2]).toEqual([100, 100]);
    expect(d.textos.map((t) => t.texto)).toEqual(['VESTIDO TESTE', 'ALCA', '2x', 'DOBRA']);
    expect(d.textos[3].angulo).toBe(90);
  });
});

describe('montarMolde', () => {
  const m = montarMolde(lerDxf(DXF), 10);

  it('agrupa corte, costura, fio e piques por peça', () => {
    expect(m.pecas).toHaveLength(2);
    const [grande, pequena] = [...m.pecas].sort((a, b) => b.corte.length - a.corte.length || b.linhas.length - a.linhas.length);
    expect(grande.costura).toHaveLength(4);
    expect(grande.linhas).toHaveLength(3); // haste e ponta da seta do fio + o pique da camada 4
    expect(pequena.costura).toBeNull();
  });

  it('separa nome, quantidade e anotações (sem o nome do modelo) e devolve os acentos', () => {
    const p = m.pecas.find((x) => x.costura)!;
    expect(p.nome).toBe('ALÇA');
    expect(p.quantidade).toBe('2x');
    expect(p.anotacoes.map((a) => a.texto)).toEqual(['DOBRA']);
    expect(p.anotacoes[0].angulo).toBe(-90); // o SVG gira no sentido horário
  });

  it('vira o y e encosta o desenho na margem', () => {
    expect(m.largura).toBe(260 + 20);
    expect(m.altura).toBe(100 + 20);
    const p = m.pecas.find((x) => x.costura)!;
    const ys = p.corte.map(([, y]) => y);
    expect(Math.min(...ys)).toBe(10);
    expect(Math.max(...ys)).toBe(110);
    // o nome (y = 50 no DXF) fica a 60 do topo: 100 − 50 + margem
    expect(p.rotulo.y).toBe(60);
  });

  it('reduz o nome que não cabe na peça', () => {
    const p = m.pecas.find((x) => x.costura)!;
    expect(tamanhoQueCabe(p, 10)).toBe(10);
    expect(tamanhoQueCabe(p, 100)).toBeLessThan(100 * 0.5);
  });
});

describe('textos', () => {
  it('nomeLegivel expande as abreviações do molde', () => {
    expect(nomeLegivel('SAIA FR')).toBe('Saia frente');
    expect(nomeLegivel('FORRO SAIA COST')).toBe('Forro saia costas');
    expect(nomeLegivel('FRENTE 2 ')).toBe('Frente 2');
  });
  it('acentuar devolve os acentos que o DXF perde, mantendo maiúsculas', () => {
    expect(acentuar('ALCA')).toBe('ALÇA');
    expect(acentuar('Laco')).toBe('Laço');
    expect(acentuar('ELASTICO')).toBe('ELÁSTICO');
    expect(acentuar('COSTA')).toBe('COSTA');
  });
  it('caminho monta o d do SVG', () => {
    expect(caminho([[0, 0], [1, 2]], true)).toBe('M0 0L1 2Z');
    expect(caminho([[0, 0], [1, 2]], false)).toBe('M0 0L1 2');
  });
});

// Os moldes publicados: pega DXF trocado, peça sem nome e o esquecimento de rodar `npm run moldes`.
const raiz = fileURLToPath(new URL('../../src/content/moldes/', import.meta.url));
const pastas = readdirSync(raiz, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);

describe('moldes publicados', () => {
  const esperado: Record<string, number> = { 'vestido-festa': 8, 'vestido-recortes': 9, jaqueta: 10 };
  for (const nome of pastas) {
    const pasta = join(raiz, nome);
    it(`${nome}: molde.dxf com todas as peças nomeadas`, () => {
      const m = montarMolde(lerDxf(readFileSync(join(pasta, 'molde.dxf'), 'utf8')));
      if (esperado[nome]) expect(m.pecas).toHaveLength(esperado[nome]);
      for (const p of m.pecas) {
        expect(p.nome, JSON.stringify(p.corte.slice(0, 2))).not.toBe('');
        expect(p.quantidade).toMatch(/^\d+x/);
      }
    });
    it(`${nome}: cada imagem citada tem original e foi gerada`, () => {
      expect(existsSync(join(pasta, 'molde.pdf')), 'molde.pdf').toBe(true);
      expect(existsSync(join(pasta, 'molde.jpg')), 'molde.jpg (npm run moldes)').toBe(true);
      const dados = lerFrontmatter(readFileSync(join(pasta, 'index.md'), 'utf8'));
      const original = (prefixo: string) => readdirSync(pasta).some((f) => new RegExp(`^${prefixo}\\.(jpe?g|png|webp)$`, 'i').test(f));
      if (dados.croqui) {
        expect(original('original-croqui')).toBe(true);
        expect(existsSync(join(pasta, 'croqui.jpg'))).toBe(true);
      }
      (dados.resultado ?? []).forEach((_: unknown, i: number) => {
        expect(original(`original-foto-${i + 1}`), `original-foto-${i + 1}`).toBe(true);
        expect(existsSync(join(pasta, `foto-${i + 1}.jpg`)), `foto-${i + 1}.jpg`).toBe(true);
      });
    });
  }
});
