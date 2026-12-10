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

/** Centre of an element once it has stopped moving (the camera glides when the panel opens). */
async function centre(page: Page, selector: string | ReturnType<Page['locator']>) {
  const loc = typeof selector === 'string' ? page.locator(selector) : selector;
  let last = '';
  for (let i = 0; i < 40; i++) {
    const box = (await loc.boundingBox())!;
    const now = `${Math.round(box.x)},${Math.round(box.y)}`;
    if (now === last) return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    last = now;
    await page.waitForTimeout(100);
  }
  throw new Error('element never stopped moving');
}

/** Drag with real touch events (Chromium only), the way a finger on an iPad does. */
async function touchDrag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  const cdp = await page.context().newCDPSession(page);
  const point = (p: { x: number; y: number }) => [{ x: p.x, y: p.y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(from) });
  for (let i = 1; i <= 12; i++) {
    const p = { x: from.x + ((to.x - from.x) * i) / 12, y: from.y + ((to.y - from.y) * i) / 12 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(p) });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test.describe('dragging the word onto a branch', () => {
  test('drag by mouse onto a wrong branch shows where it grows', async ({ page }) => {
    const { word, right } = await start(page);
    const from = await centre(page, '.sort-chip');
    const to = await centre(page, tag(page, right === 'ey' ? 'ai' : 'ey'));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 12 });
    await expect(page.locator('.tag.is-drop-target')).toHaveCount(1);
    await page.mouse.up();
    await expectShown(page, word, right);
    await expect(page.locator('.drag-ghost')).toHaveCount(0);
  });

  test('drag by touch onto the right branch', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'touch events sent through Chromium');
    const { word, right } = await start(page);
    await touchDrag(page, await centre(page, '.sort-chip'), await centre(page, tag(page, right)));
    await expectShown(page, word, right);
  });

  test('letting go on bare ground glides the word back, with no answer', async ({ page }) => {
    const { word } = await start(page);
    const from = await centre(page, '.sort-chip');
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x, from.y - 200, { steps: 10 });
    await page.mouse.up();
    await expect(page.locator('.drag-ghost')).toHaveCount(0);
    await expect(page.locator('.sort-chip')).toHaveText(word);
    await expect(page.locator('.flowers:not([hidden])')).toHaveCount(0);
    await expect(page.locator('.sort-message')).toHaveText('Which branch does it grow on?');
  });

  test('a short press on the word is not a drag', async ({ page }) => {
    await start(page);
    await page.locator('.sort-chip').click();
    await expect(page.locator('.drag-ghost')).toHaveCount(0);
    await expect(page.locator('.sort-next')).toBeHidden();
  });
});
