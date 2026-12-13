import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const axe = async (page: import('@playwright/test').Page) => {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
};

const noSideScroll = async (page: import('@playwright/test').Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

test('the empty page explains itself and passes axe', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Drop an altimeter log here to see the flight.' })).toBeVisible();
  await axe(page);
  await noSideScroll(page);
  const faces = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].map((f) => `${f.family} ${f.status}`);
  });
  expect(faces, faces.join('; ')).toContain('Archivo Variable loaded');
});

test('the sample flight shows events, the sim comparison and a readable chart', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Load a sample flight' }).click();
  await expect(page.getByRole('heading', { name: 'Flight against the sim' })).toBeVisible();
  await expect(page.locator('.event text')).toHaveCount(5);
  await axe(page);
  await noSideScroll(page);

  const chart = page.getByRole('img', { name: /Altitude against time/ });
  await chart.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.readout-time')).toHaveText('0.50 s');

  await page.getByRole('radio', { name: 'm', exact: true }).check();
  await expect(page.locator('.readouts dd').nth(1)).toContainText(' m at ');
  await page.reload();
  await page.getByRole('button', { name: 'Load a sample flight' }).click();
  await expect(page.locator('.readouts dd').nth(1)).toContainText(' m at ');
});

test('a log opened from the file picker loads', async ({ page }) => {
  await page.goto('./');
  const text = await (await page.request.get('samples/sample-flight.pf2')).text();
  await page.locator('input[type=file]').setInputFiles({ name: 'my-flight.pf2', mimeType: 'text/plain', buffer: Buffer.from(text) });
  await expect(page.getByRole('heading', { name: 'my-flight.pf2' })).toBeVisible();
});
