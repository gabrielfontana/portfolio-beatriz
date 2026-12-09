import { test, expect } from '@playwright/test';

test('a página segue a ordem sobre → moldes → croquis → contato', async ({ page }) => {
  await page.goto('/');
  const ordem = await page.locator('#sobre, #moldes, #croquis, #contato').evaluateAll((els) => els.map((el) => el.id));
  expect(ordem).toEqual(['sobre', 'moldes', 'croquis', 'contato']);
});

test('o trecho do sobre apresenta a Beatriz (sem a lista de habilidades)', async ({ page }) => {
  await page.goto('/');
  const sobre = page.locator('#sobre');
  await expect(sobre.getByRole('heading', { level: 1 })).toHaveText('Beatriz Chiusi');
  await expect(sobre.getByRole('img')).toHaveAttribute('alt', /Retrato de Beatriz/);
  await expect(sobre.getByText(/^Sou tecnóloga em Têxtil e Moda/)).toContainText('atenção aos detalhes.');
  await expect(sobre.getByText(/provisório/)).toHaveCount(0);
  await expect(sobre.getByRole('list')).toHaveCount(0);
});

test('botão baixa o currículo em PDF', async ({ page }) => {
  await page.goto('/');
  const link = page.getByRole('link', { name: 'Baixar currículo (PDF)' });
  await expect(link).toHaveAttribute('href', '/cv-beatriz.pdf');
  await expect(link).toHaveAttribute('download', '');
  const r = await page.request.get('/cv-beatriz.pdf');
  expect(r.ok()).toBe(true);
  expect((await r.body()).subarray(0, 5).toString()).toBe('%PDF-');
});
