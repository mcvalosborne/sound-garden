import { expect, test, type Page } from '@playwright/test';

const BRANCH_OF: Record<string, string> = {};
for (const [spelling, words] of Object.entries({
  ai: 'rain train paint snail wait tail chain sail',
  ay: 'play day stay tray spray say May',
  'a-e': 'cake make snake plate game gate name wave',
  eigh: 'eight weigh sleigh weight',
  ey: 'they grey prey obey',
})) for (const w of words.split(' ')) BRANCH_OF[w] = spelling;

const tag = (page: Page, s: string) => page.locator('.tag', { hasText: new RegExp(`^${s}$`) });
const panel = (page: Page) => page.locator('.sort-panel');

async function start(page: Page) {
  // Count speech calls, so we can prove an answer makes no sound.
  await page.addInitScript(() => {
    (window as unknown as { spoken: number }).spoken = 0;
    const real = speechSynthesis.speak.bind(speechSynthesis);
    speechSynthesis.speak = (u) => {
      (window as unknown as { spoken: number }).spoken++;
      real(u);
    };
  });
  await page.goto('/#ai');
  await page.locator('.sort-leaf').click();
  await expect(panel(page)).toBeVisible();
  const word = (await panel(page).getAttribute('data-word'))!;
  return { word, right: BRANCH_OF[word] };
}

async function expectShown(page: Page, word: string, right: string) {
  await expect(tag(page, right)).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.flower.is-chosen')).toHaveText(word);
  await expect(page.locator('.sort-message')).toHaveText(`${word} grows on the ${right} branch.`);
  await expect(panel(page).locator('.bead.is-target').first()).toBeVisible();
}

test('the word is shown plain: no beads, no highlighted spelling', async ({ page }) => {
  const { word } = await start(page);
  await expect(panel(page).locator('.sort-word')).toHaveText(word);
  await expect(panel(page).locator('.bead')).toHaveCount(0);
  await expect(page.locator('.tag:not([hidden])')).toHaveCount(5);
});

test('a wrong tap gently shows where the word really grows', async ({ page }) => {
  const { word, right } = await start(page);
  const wrong = right === 'ey' ? 'ai' : 'ey';
  await tag(page, wrong).click();
  await expectShown(page, word, right);
});

test('a right tap shows exactly the same thing', async ({ page }) => {
  const { word, right } = await start(page);
  await tag(page, right).click();
  await expectShown(page, word, right);
});

test('no score, no praise, no failure, no sound effect', async ({ page }) => {
  const { right } = await start(page);
  await tag(page, right === 'ey' ? 'ai' : 'ey').click();
  await expect(page.locator('.sort-next')).toBeVisible();
  const text = (await page.locator('body').innerText()).toLowerCase();
  for (const banned of ['score', 'point', 'correct', 'wrong', 'well done', 'yay', 'oops', 'try again', 'star', 'level', 'streak'])
    expect(text, `found "${banned}"`).not.toContain(banned);
  expect(await page.evaluate(() => (window as unknown as { spoken: number }).spoken)).toBe(0);
});

test('Next word moves on; Done and Escape leave the activity', async ({ page }) => {
  const first = await start(page);
  await tag(page, first.right).click();
  await page.locator('.sort-next').click();
  const second = (await panel(page).getAttribute('data-word'))!;
  expect(second).not.toBe(first.word);
  await expect(page.locator('.flowers:not([hidden])')).toHaveCount(0);

  await page.locator('.sort-done').click();
  await expect(panel(page)).toBeHidden();
  await expect(page.locator('.sort-leaf')).toBeFocused();

  // Escape leaves the activity but stays on the plant.
  await page.locator('.sort-leaf').click();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await expect(page.locator('.tag')).toHaveCount(5);
  await expect(page).toHaveURL(/#ai$/);
});

test('keyboard only: leaf → pick a branch → next word', async ({ page }) => {
  await page.goto('/#ai');
  await page.locator('.sort-leaf').focus();
  await page.keyboard.press('Enter');
  await expect(tag(page, 'ai')).toBeFocused();
  const word = (await panel(page).getAttribute('data-word'))!;
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expectShown(page, word, BRANCH_OF[word]);
  await expect(page.locator('.sort-next')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(tag(page, 'ai')).toBeFocused();
});
