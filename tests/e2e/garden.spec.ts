import { expect, test } from '@playwright/test';

test('garden shows /ai/ and /ee/ full grown and four seedlings marked "growing soon"', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.garden-slot')).toHaveCount(6);
  await expect(page.locator('.garden-slot.is-ready')).toHaveCount(2);
  await expect(page.locator('.garden-slot.is-growing')).toHaveCount(4);
  await expect(page.locator('.garden-soon')).toHaveCount(4);
  await expect(page.locator('.garden-phoneme')).toHaveText(['/ai/', '/ee/', '/igh/', '/oa/', '/oo/', '/oo/']);
  // Seedlings are not buttons: only grown plants can be opened.
  await expect(page.locator('button.garden-plant')).toHaveCount(2);
});

test('tap /ai/ zooms in to the plant; the back button zooms out again', async ({ page, hasTouch }) => {
  await page.goto('/');
  const ai = page.locator('[data-plant="ai"] button.garden-plant');
  if (hasTouch) await ai.tap(); else await ai.click();
  await expect(page).toHaveURL(/#ai$/);
  await expect(page.locator('.tag')).toHaveCount(5);
  await expect(page.locator('.garden')).toHaveCount(0);

  await page.locator('.back').click();
  await expect(page.locator('.garden-slot')).toHaveCount(6);
  await expect(page).not.toHaveURL(/#ai$/);
  await expect(ai).toBeFocused();
});

test('the browser back button returns to the garden', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-plant="ai"] button.garden-plant').click();
  await expect(page.locator('.tag')).toHaveCount(5);
  await page.goBack();
  await expect(page.locator('.garden-slot')).toHaveCount(6);
});

test('a link straight to #ai opens the plant', async ({ page }) => {
  await page.goto('/#ai');
  await expect(page.locator('.tag')).toHaveCount(5);
});

test('keyboard only: garden → plant → branch → word card, and all the way back', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  const ai = page.locator('[data-plant="ai"] button.garden-plant');
  await expect(ai).toBeFocused();

  // Into the plant: focus lands on the first spelling tag.
  await page.keyboard.press('Enter');
  const aiTag = page.locator('.tag', { hasText: /^ai$/ });
  await expect(aiTag).toBeFocused();

  // Open the a-e branch and its first flower.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  const cake = page.locator('.flower', { hasText: /^cake$/ });
  await expect(cake).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();

  // Escape, step by step: card, then branch, then plant.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(cake).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.tag', { hasText: /^a-e$/ })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.garden-slot')).toHaveCount(6);
  await expect(ai).toBeFocused();
});

test('the /ee/ plant opens with its five spellings', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-plant="ee"] button.garden-plant').click();
  await expect(page).toHaveURL(/#ee$/);
  await expect(page.locator('.tag')).toHaveText(['ee', 'ea', 'e-e', 'y', 'ie']);
});
