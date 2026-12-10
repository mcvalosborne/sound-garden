import { expect, test } from '@playwright/test';

test('"For teachers" sits bottom right of the garden and opens a guide', async ({ page }) => {
  await page.goto('/');
  const open = page.getByRole('button', { name: 'For teachers' });
  await expect(open).toBeVisible();

  // Bottom-right corner, and not covering any plant's marker.
  const box = (await open.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(box.x + box.width).toBeGreaterThan(vp.width - 40);
  expect(box.y + box.height).toBeGreaterThan(vp.height - 40);
  expect(box.height).toBeGreaterThanOrEqual(44);
  for (const marker of await page.locator('.garden-marker').all()) {
    const m = (await marker.boundingBox())!;
    const overlaps =
      m.x < box.x + box.width && box.x < m.x + m.width &&
      m.y < box.y + box.height && box.y < m.y + m.height;
    expect(overlaps).toBe(false);
  }

  await open.click();
  const dialog = page.getByRole('dialog', { name: 'For teachers' });
  await expect(dialog).toBeVisible();
  // The grown plants and their spellings come from the data.
  await expect(dialog.locator('.teachers-plants li')).toHaveText([
    '/ai/: ai, ay, a-e, eigh, ey',
    '/ee/: ee, ea, e-e, y, ie',
  ]);

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await open.click();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
});

test('"For teachers" is on the garden only, not inside a plant', async ({ page }) => {
  await page.goto('/#ai');
  await expect(page.locator('.tag')).toHaveCount(5);
  await expect(page.getByRole('button', { name: 'For teachers' })).toHaveCount(0);
});

test('the garden is signed bottom left, clear of the plants', async ({ page }) => {
  await page.goto('/');
  const credit = page.locator('.credit');
  await expect(credit).toHaveText('Made by @mcval');
  const box = (await credit.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(box.x).toBeLessThan(40);
  expect(box.y + box.height).toBeGreaterThan(vp.height - 50);
  for (const marker of await page.locator('.garden-marker').all()) {
    const m = (await marker.boundingBox())!;
    const overlaps =
      m.x < box.x + box.width && box.x < m.x + m.width &&
      m.y < box.y + box.height && box.y < m.y + m.height;
    expect(overlaps).toBe(false);
  }
});
