import { test, expect, type Page } from '@playwright/test';

const PECAS = ['Vestido de festa godê com laço', 'Vestido com recortes', 'Kimono', 'Jaqueta'];

async function esperarMoldes(page: Page) {
  await expect(page.locator('html')).toHaveAttribute('data-moldes', 'pronto');
}

test('os moldes vêm logo depois do sobre, com as peças em ordem e o tecido só nas que têm imagem', async ({ page }) => {
  await page.goto('/');
  const ordem = await page.locator('#sobre, #moldes').evaluateAll((els) => els.map((el) => el.id));
  expect(ordem).toEqual(['sobre', 'moldes']);
  const moldes = page.locator('#moldes');
  await expect(moldes.getByRole('heading', { level: 3 })).toHaveText(PECAS);
  // cada título numa linha só (no computador e no celular)
  for (const h of await moldes.getByRole('heading', { level: 3 }).all()) {
    expect(await h.evaluate((el) => el.getClientRects().length), (await h.textContent()) ?? '').toBe(1);
    const [altura, linha] = await h.evaluate((el) => [el.getBoundingClientRect().height, parseFloat(getComputedStyle(el).lineHeight)]);
    expect(altura, (await h.textContent()) ?? '').toBeLessThan(linha * 1.5);
  }
  const rolo = (i: number) => moldes.getByRole('article', { name: PECAS[i] }).locator('[data-tecido]');
  await expect(rolo(0)).toHaveAccessibleName('Tecido: Crepe Amanda');
  await expect(rolo(1)).toHaveAccessibleName('Tecido: Linho e forro de viscose');
  await expect(rolo(2)).toHaveAccessibleName('Tecido: Viscose'); // o kimono só tem a foto, sem croqui
  await expect(rolo(3)).toHaveAccessibleName('Tecido: Viscose sarjada');
  await expect(moldes.getByText('Peças no molde')).toHaveCount(0);
  // os nomes dos modelos não aparecem no texto do site
  await expect(moldes.getByText(/Stefani|Silvana/)).toHaveCount(0);
});

test('o rolo de tecido desenrola o nome para a direita ao clicar e enrola de novo', async ({ page }) => {
  await page.goto('/');
  await esperarMoldes(page);
  const projeto = page.getByRole('article', { name: PECAS[0] });
  const rolo = page.getByRole('button', { name: 'Tecido: Crepe Amanda' });
  const pano = rolo.locator('.tecido__pano');
  // fica logo embaixo das fotos da peça pronta
  await expect(projeto.locator('.etapa--resultado [data-tecido]')).toHaveCount(1);
  const [fotos, botao] = await Promise.all([projeto.locator('.etapa__fotos').boundingBox(), rolo.boundingBox()]);
  expect(botao!.y - (fotos!.y + fotos!.height)).toBeLessThan(60);
  // pequeno: o ícone tem a altura de uma linha de texto
  expect(botao!.height).toBeLessThan(32);
  await expect(rolo).toHaveAttribute('aria-expanded', 'false');
  await expect(pano).toHaveCSS('clip-path', /inset\(-4px 100% -4px 0/);
  await rolo.scrollIntoViewIfNeeded();
  await rolo.click();
  await expect(rolo).toHaveAttribute('aria-expanded', 'true');
  await expect(pano).toHaveText('Crepe Amanda');
  await expect(pano).toHaveCSS('clip-path', 'inset(-4px -16px -4px 0px)', { timeout: 3000 });
  // o pano sai de trás do rolo para a direita e cabe na tela
  const [r, p] = await Promise.all([rolo.locator('.tecido__rolo').boundingBox(), pano.boundingBox()]);
  expect(p!.x).toBeGreaterThan(r!.x);
  expect(p!.x).toBeLessThan(r!.x + r!.width);
  expect(p!.x + p!.width).toBeGreaterThan(r!.x + r!.width + 50);
  expect(p!.x + p!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await rolo.click();
  await expect(rolo).toHaveAttribute('aria-expanded', 'false');
});

test('o processo vai do croqui à peça pronta (e só mostra as etapas que existem)', async ({ page }) => {
  await page.goto('/');
  const etapas = (titulo: string) =>
    page.getByRole('article', { name: titulo }).getByRole('list', { name: `Processo: ${titulo}` }).locator(':scope > li .etapa__rotulo');
  await expect(etapas(PECAS[0])).toHaveText(['1Croqui', '2Molde', '3Peça pronta']);
  await expect(etapas(PECAS[1])).toHaveText(['1Croqui', '2Molde', '3Peça pronta']);
  await expect(etapas(PECAS[2])).toHaveText(['1Molde', '2Peça pronta']);
  await expect(etapas(PECAS[3])).toHaveText(['1Croqui', '2Molde', '3Peça pronta']);
  const festa = page.getByRole('article', { name: PECAS[0] });
  await expect(festa.getByRole('img', { name: /^Croqui do vestido de festa/ })).toBeVisible();
  await expect(festa.getByRole('img', { name: /^O vestido de festa pronto/ })).toHaveCount(2);
});

test('sem croqui, o molde continua largo e a peça pronta fica estreita ao lado', async ({ page, isMobile }) => {
  test.skip(isMobile, 'no celular as etapas ficam uma embaixo da outra');
  await page.goto('/');
  const projeto = page.getByRole('article', { name: PECAS[2] });
  const [molde, foto] = await Promise.all([projeto.locator('.etapa--molde').boundingBox(), projeto.locator('.etapa--resultado').boundingBox()]);
  expect(molde!.x).toBeLessThan(foto!.x);
  expect(molde!.width).toBeGreaterThan(foto!.width * 2);
});

test('cada molde abre como o PDF do molde.me, com o logo, e o desenho animado escondido', async ({ page }) => {
  await page.goto('/');
  await esperarMoldes(page);
  for (const [i, n] of [[0, 8], [1, 9], [2, 6], [3, 10]] as const) {
    const projeto = page.getByRole('article', { name: PECAS[i] });
    const pdf = projeto.getByRole('img', { name: new RegExp(`^Molde original em PDF, feito no molde\\.me: ${PECAS[i]}, com ${n} peças`) });
    await expect(pdf).toBeVisible();
    await expect(pdf).toHaveCSS('opacity', '1');
    await expect(projeto.locator('.molde__svg')).toBeHidden();
    await expect(projeto.getByRole('link', { name: /molde\.me/ })).toHaveAttribute('href', 'https://molde.me');
    await expect(projeto.locator('.molde__origem')).toHaveText('Molde feito no molde.me');
    await expect(projeto.getByRole('button', { name: 'Animar' })).toBeVisible();
  }
  // sem as "pílulas" das peças
  await expect(page.locator('#moldes [data-peca-chip]')).toHaveCount(0);
});

test('o PDF vira o molde animado, que se desenha por cima dele, e volta', async ({ page }) => {
  await page.goto('/');
  await esperarMoldes(page);
  const projeto = page.getByRole('article', { name: PECAS[0] });
  const molde = projeto.locator('[data-molde]');
  const svg = projeto.getByRole('img', { name: /^Molde animado: Vestido de festa godê com laço, com 8 peças/ });
  await projeto.getByRole('button', { name: 'Animar' }).click();
  await expect(molde).toHaveAttribute('data-modo', 'animado');
  await expect(svg).toBeVisible();
  await expect(svg.locator('[data-peca]')).toHaveCount(8);
  // no fim, as linhas inteiras e o PDF apagado por baixo
  await expect(svg.locator('.peca__corte').first()).toHaveCSS('stroke-dashoffset', '0px', { timeout: 5000 });
  await expect(svg.locator('.peca__textos').first()).toHaveCSS('opacity', '1');
  // com a marca d'água por cima, como as imagens do site
  const marca = svg.locator('[data-marca]');
  await expect(marca.locator('text').first()).toHaveText('Beatriz Chiusi');
  await expect(marca).toHaveCSS('opacity', '1');
  await expect(marca).toHaveCSS('pointer-events', 'none');
  await expect(projeto.locator('.molde__pdf')).toHaveCSS('opacity', '0', { timeout: 5000 });
  // e volta ao PDF
  await projeto.getByRole('button', { name: 'Original' }).click();
  await expect(molde).toHaveAttribute('data-modo', 'pdf');
  await expect(projeto.locator('.molde__pdf')).toHaveCSS('opacity', '1', { timeout: 5000 });
  await expect(projeto.locator('.molde__svg')).toBeHidden();
});

test('na troca, os detalhes do molde não somem para voltar depois (o PDF só some quando o desenho aparece)', async ({ page }) => {
  await page.goto('/');
  await esperarMoldes(page);
  const projeto = page.getByRole('article', { name: PECAS[0] });
  await projeto.getByRole('button', { name: 'Animar' }).click();
  // pausa todas as animações e transições do molde e percorre a linha do tempo
  const quadros = await projeto.locator('[data-molde]').evaluate((molde) => {
    const anims = document.getAnimations().filter((a) => molde.contains((a.effect as KeyframeEffect | null)?.target as Node));
    anims.forEach((a) => a.pause());
    const pdf = molde.querySelector('.molde__pdf')!;
    const textos = molde.querySelector('.peca__textos')!;
    const costura = molde.querySelector('.peca__costura')!;
    const quadros: Array<[number, number, number, number]> = [];
    for (let t = 0; t <= 2600; t += 50) {
      anims.forEach((a) => (a.currentTime = t));
      const op = (el: Element) => Number(getComputedStyle(el).opacity);
      quadros.push([t, op(pdf), op(textos), op(costura)]);
    }
    return quadros;
  });
  for (const [t, pdf, textos, costura] of quadros) {
    // os nomes e a costura estão sempre à vista: no PDF, no desenho ou nos dois
    expect(pdf + textos, `nomes em ${t} ms`).toBeGreaterThan(0.95);
    expect(pdf + costura, `costura em ${t} ms`).toBeGreaterThan(0.95);
  }
  expect(quadros.at(-1)!.slice(1)).toEqual([0, 1, 1]);
  // o traçado fica por cima do PDF (com a opacidade em transição, o PDF passaria à frente do SVG)
  const camadas = await projeto.locator('[data-molde]').evaluate((molde) =>
    ['.molde__pdf', '.molde__svg'].map((s) => {
      const cs = getComputedStyle(molde.querySelector(s)!);
      return [cs.position, Number(cs.zIndex)];
    }),
  );
  expect(camadas[1][0]).not.toBe('static');
  expect(camadas[1][1]).toBeGreaterThan(camadas[0][1] as number);
});

test('o desenho do molde e o PDF têm o mesmo enquadramento', async ({ page }) => {
  await page.goto('/');
  for (const molde of await page.locator('[data-molde]').all()) {
    const [pdf, svg] = await molde.evaluate((m) => {
      const img = m.querySelector('img')!;
      const vb = m.querySelector('svg')!.viewBox.baseVal;
      return [Number(img.getAttribute('width')) / Number(img.getAttribute('height')), vb.width / vb.height];
    });
    expect(pdf).toBeCloseTo(svg, 2);
  }
});

test('com movimento reduzido, a troca é direta e o molde já vem desenhado', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await esperarMoldes(page);
  const projeto = page.getByRole('article', { name: PECAS[3] });
  await projeto.getByRole('button', { name: 'Animar' }).click();
  await expect(projeto.locator('.peca__corte').first()).toHaveCSS('stroke-dashoffset', '0px');
  await expect(projeto.locator('.peca__costura').first()).toHaveCSS('opacity', '1');
});

test('no molde animado, tocar numa peça destaca e mostra o nome (e tocar de novo solta)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await esperarMoldes(page);
  const projeto = page.getByRole('article', { name: PECAS[0] });
  const molde = projeto.locator('[data-molde]');
  await projeto.getByRole('button', { name: 'Animar' }).click();
  const saia = molde.locator('[data-peca][data-nome^="Saia"]');
  await saia.dispatchEvent('click');
  await expect(saia).toHaveClass(/peca--ativa/);
  await expect(molde.locator('[data-molde-peca]')).toHaveText('Saia · 2x');
  await expect(molde.locator('[data-peca]:not(.peca--ativa)').first()).toHaveCSS('opacity', '0.3');
  await saia.dispatchEvent('click');
  await expect(molde).not.toHaveAttribute('data-destaque');
});

test('os arquivos do molde (DXF e PDF) não são publicados', async ({ page }) => {
  for (const rota of ['/molde.dxf', '/molde.pdf', '/moldes/vestido-festa/molde.pdf', '/src/content/moldes/vestido-festa/molde.dxf']) {
    expect((await page.request.get(rota)).status(), rota).toBe(404);
  }
});

test('o subtítulo dos moldes é curto e fica numa linha só a partir do tablet', async ({ page, isMobile }) => {
  await page.goto('/');
  const linha = page.locator('.moldes-topo__linha');
  await expect(linha).toHaveText('Cada peça do croqui ao molde traçado no molde.me, até a roupa pronta.');
  test.skip(isMobile, 'no celular ele pode quebrar');
  for (const largura of [768, 1280]) {
    await page.setViewportSize({ width: largura, height: 800 });
    const [altura, alturaLinha, cabe] = await linha.evaluate((el) => [
      el.getBoundingClientRect().height,
      parseFloat(getComputedStyle(el).lineHeight),
      el.scrollWidth <= el.clientWidth + 1,
    ]);
    expect(altura, `${largura}px`).toBeLessThan(alturaLinha * 1.5);
    expect(cabe, `${largura}px: cabe na largura`).toBe(true);
  }
});

const visor = (page: Page) => page.locator('#visualizador');
const contadorDoVisor = (page: Page) => page.locator('#visualizador [data-contador]');
/** Espera o visualizador fechar e a folha que voou de volta reaparecer no lugar. */
async function esperarFechar(page: Page) {
  await expect(visor(page)).toHaveJSProperty('open', false);
  await expect(page.locator('#moldes [data-ampliar][style*="hidden"]')).toHaveCount(0);
}

test('croqui, molde e fotos abrem ampliados no visualizador, cada um sozinho (sem carrossel)', async ({ page, isMobile }) => {
  await page.goto('/');
  await esperarMoldes(page);
  await expect(page.locator('html')).toHaveAttribute('data-croquis', 'pronto');
  const projeto = page.getByRole('article', { name: PECAS[0] });
  const sozinha = async (nome: RegExp, alt: RegExp) => {
    const link = projeto.getByRole('link', { name: nome });
    await link.scrollIntoViewIfNeeded();
    if (isMobile) await link.tap();
    else await link.click();
    await expect(visor(page)).toHaveJSProperty('open', true);
    await expect(page.locator('#visualizador [data-cor]')).toHaveAttribute('alt', alt);
    // só ela: sem contador, miniaturas, seta nem folha espiando atrás
    await expect(contadorDoVisor(page)).toHaveText('');
    await expect(page.locator('#visualizador [data-miniaturas]')).toBeHidden();
    await expect(page.locator('#visualizador [data-proxima-seta]')).toBeHidden();
    await expect(page.locator('#visualizador [data-proxima]')).toBeHidden();
    // sem o controle traço ↔ cor (é só para os desenhos coloridos)
    await expect(page.locator('#visualizador [data-corte-rotulo]')).toBeHidden();
    // as setas do teclado não trocam de imagem
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#visualizador [data-cor]')).toHaveAttribute('alt', alt);
    await page.keyboard.press('Escape');
    await esperarFechar(page);
  };
  await sozinha(/^Ampliar o croqui/, /^Croqui do vestido de festa/);
  await sozinha(/^Ampliar o molde/, /^Molde de Vestido de festa godê com laço/);
  await sozinha(/^Ampliar a foto: O vestido de festa pronto, de frente/, /de frente/);
  await sozinha(/^Ampliar a foto: O vestido de festa pronto, de costas/, /de costas/);
  // o link aponta para a imagem grande (sem script, abre a imagem)
  await expect(projeto.getByRole('link', { name: /^Ampliar o molde/ })).toHaveAttribute('href', /molde\.jpg|\.webp/);
});

test('com o molde animado, clicar no desenho destaca a peça e não abre o visualizador', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await esperarMoldes(page);
  const projeto = page.getByRole('article', { name: PECAS[0] });
  await projeto.getByRole('button', { name: 'Animar' }).click();
  const ampliar = projeto.locator('.molde__ampliar');
  await expect(ampliar).toHaveAttribute('tabindex', '-1');
  await expect(ampliar).toHaveCSS('pointer-events', 'none');
  await projeto.locator('[data-molde]').evaluate((m) => m.querySelector<HTMLElement>('.molde__ampliar')!.click());
  await expect(visor(page)).toHaveJSProperty('open', false);
  await projeto.getByRole('button', { name: 'Original' }).click();
  await expect(ampliar).toHaveAttribute('tabindex', '0');
});

test('com movimento reduzido, a imagem do molde abre e fecha sem animar', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await esperarMoldes(page);
  const projeto = page.getByRole('article', { name: PECAS[2] }); // kimono: molde e foto
  await projeto.getByRole('link', { name: /^Ampliar a foto/ }).click();
  await expect(visor(page)).toHaveJSProperty('open', true);
  await expect(page.locator('#visualizador [data-cor]')).toHaveAttribute('alt', /^O kimono pronto/);
  expect(await page.locator('#visualizador [data-folha]').evaluate((el) => el.getAnimations().length)).toBe(0);
  await page.keyboard.press('Escape');
  await esperarFechar(page);
});

test('a foto da peça pronta voa sem esticar (escala igual nos dois eixos, o recorte faz o enquadramento)', async ({ page }) => {
  await page.goto('/');
  await esperarMoldes(page);
  await expect(page.locator('html')).toHaveAttribute('data-croquis', 'pronto');
  const projeto = page.getByRole('article', { name: PECAS[0] });
  const link = projeto.getByRole('link', { name: /^Ampliar a foto: O vestido de festa pronto, de frente/ });
  await link.scrollIntoViewIfNeeded();
  // a foto na página é cortada (cover) e a folha no visualizador tem outra proporção
  const proporcoes = async (fase: string) =>
    page.locator('#visualizador [data-folha]').evaluate(async (f, fase) => {
      const anim = f.getAnimations()[0];
      if (!anim) return [`${fase}: sem animação`];
      anim.pause();
      const total = Number(anim.effect!.getComputedTiming().duration);
      const saida: string[] = [];
      for (const t of [0, 0.15, 0.4, 0.7, 0.95]) {
        anim.currentTime = total * t;
        const m = new DOMMatrix(getComputedStyle(f).transform);
        const sx = Math.hypot(m.a, m.b), sy = Math.hypot(m.c, m.d);
        if (Math.abs(sx / sy - 1) > 0.01) saida.push(`${fase} t=${t}: sx/sy=${(sx / sy).toFixed(3)}`);
      }
      anim.play();
      return saida;
    }, fase);
  await link.click();
  expect(await proporcoes('abrir')).toEqual([]);
  await esperarVooDoVisor(page);
  await page.keyboard.press('Escape');
  expect(await proporcoes('fechar')).toEqual([]);
  await esperarFechar(page);
});

/** Espera o voo de abertura terminar. */
async function esperarVooDoVisor(page: Page) {
  await expect
    .poll(() => page.locator('#visualizador [data-folha]').evaluate((f) => f.getAnimations().length))
    .toBe(0);
}

test('os croquis dos moldes nunca são mais estreitos que 3:4 (no visualizador, a figura não encosta na borda)', async ({ page }) => {
  await page.goto('/');
  const folhas = await page.locator('#moldes [data-projeto][data-folhas]').evaluateAll((arts) =>
    arts.flatMap((a) => {
      const lista = JSON.parse((a as HTMLElement).dataset.folhas ?? '[]') as Array<{ largura: number; altura: number; alt: string }>;
      return lista.filter((f) => f.alt.startsWith('Croqui')).map((f) => [f.alt.slice(0, 40), f.largura / f.altura] as const);
    }),
  );
  expect(folhas.length).toBeGreaterThanOrEqual(3);
  for (const [alt, proporcao] of folhas) expect(proporcao, alt).toBeGreaterThanOrEqual(0.749);
});
