import { expect, test, type Page } from '@playwright/test';

// The /ai/ plant's branches and how many words each has.
const BRANCHES: [string, number][] = [['ai', 8], ['ay', 7], ['a-e', 8], ['eigh', 4], ['ey', 4]];

const tag = (page: Page, spelling: string) => page.locator('.tag', { hasText: new RegExp(`^${spelling}$`) });
const openFlowers = (page: Page) => page.locator('.flowers:not([hidden]) .flower');

test.beforeEach(async ({ page }) => {
  await page.goto('/#ai');
  await expect(page.locator('.tag')).toHaveCount(5);
});

test('every branch opens and closes by tap or click', async ({ page, hasTouch }) => {
  for (const [spelling, words] of BRANCHES) {
    const t = tag(page, spelling);
    if (hasTouch) await t.tap(); else await t.click();
    await expect(t).toHaveAttribute('aria-expanded', 'true');
    await expect(openFlowers(page)).toHaveCount(words);
    // Other branches step back while one is open.
    await expect(page.locator('.tag:not([hidden])')).toHaveCount(1);

    if (hasTouch) await t.tap(); else await t.click();
    await expect(t).toHaveAttribute('aria-expanded', 'false');
    await expect(openFlowers(page)).toHaveCount(0);
    await expect(page.locator('.tag:not([hidden])')).toHaveCount(5);
  }
});

test('a tap on bare ground closes the open branch', async ({ page }) => {
  await tag(page, 'ay').click();
  await expect(openFlowers(page)).toHaveCount(7);
  await page.locator('.stage').click({ position: { x: 10, y: 10 } });
  await expect(openFlowers(page)).toHaveCount(0);
});

test('every branch opens and closes by keyboard', async ({ page }) => {
  await page.keyboard.press('Tab');
  await expect(page.locator('.back')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(tag(page, 'ai')).toBeFocused();

  for (const [i, [spelling, words]] of BRANCHES.entries()) {
    await expect(tag(page, spelling)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(openFlowers(page)).toHaveCount(words);
    await expect(openFlowers(page).first()).toBeFocused();

    // Arrow keys move between flowers and wrap around.
    await page.keyboard.press('ArrowRight');
    await expect(openFlowers(page).nth(1)).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(openFlowers(page).last()).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(openFlowers(page)).toHaveCount(0);
    await expect(tag(page, spelling)).toBeFocused();
    if (i < BRANCHES.length - 1) await page.keyboard.press('ArrowRight');
  }
});

test('flower opens the word card; Escape returns to the same flower', async ({ page }) => {
  await tag(page, 'a-e').click();
  const cake = page.locator('.flower', { hasText: /^cake$/ });
  await cake.focus();
  await page.keyboard.press('Enter');
  const card = page.getByRole('dialog');
  await expect(card).toBeVisible();
  await expect(card.locator('.bead')).toHaveText(['c', 'a', 'k', 'e']);
  await expect(card.locator('.card-caption')).toContainText('a-e makes the /ai/');

  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  await expect(cake).toBeFocused();
  // The branch is still open: Escape closed only the card.
  await expect(openFlowers(page)).toHaveCount(8);
});

test('with reduced motion, flowers and words still show', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await tag(page, 'ai').click();
  const rain = page.locator('.flower', { hasText: /^rain$/ });
  await expect(rain).toBeVisible();
  expect(await rain.evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
  const bloomTransform = await page.locator('.branch.is-open .bloom').first().evaluate((e) => getComputedStyle(e).transform);
  expect(bloomTransform).toBe('none');
});
