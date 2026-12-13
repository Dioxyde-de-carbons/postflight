import { test } from '@playwright/test';

// Run with SCREENSHOTS=1 to refresh the images in docs/screenshots.
test.skip(!process.env.SCREENSHOTS, 'only when refreshing screenshots');

test('screenshots', async ({ page, isMobile, browserName }) => {
  test.skip(browserName !== 'chromium' && !isMobile, 'one desktop browser is enough');
  const name = isMobile ? 'mobile' : 'desktop';
  if (!isMobile) await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `docs/screenshots/${name}-empty.png` });
  await page.getByRole('button', { name: 'Load a sample flight' }).click();
  await page.getByRole('heading', { name: 'Flight against the sim' }).waitFor();
  const chart = page.getByRole('img', { name: /Altitude/ });
  const box = await chart.boundingBox();
  if (box) await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2);
  await page.screenshot({ path: `docs/screenshots/${name}-flight.png`, fullPage: true });
  await page.getByRole('radio', { name: 'Velocity' }).check();
  await page.screenshot({ path: `docs/screenshots/${name}-velocity.png`, fullPage: true });
});
