import { expect, test, type Page } from '@playwright/test';

async function start(page: Page) {
  await page.goto('/#ai');
  await page.locator('.odd-leaf').click();
  await expect(page.locator('.odd-word')).toHaveCount(3);
  const odd = (await page.locator('.odd-panel').getAttribute('data-odd'))!;
  return odd;
}

const sentence = /^(\w+) has the \/ee\/ sound\. \w+ and \w+ have the \/ai\/ sound\.$/;

test('three words, each can be heard, none shown in beads yet', async ({ page }) => {
  await start(page);
  await expect(page.locator('.odd-prompt')).toHaveText("Two of these words have the sound you hear in rain. Which one doesn't?");
  await expect(page.locator('.odd-panel .beads')).toHaveCount(0);
  await expect(page.locator('.odd-hear:visible')).toHaveCount(3);
  // Corner buttons hide while the activity runs.
  await expect(page.locator('.sort-leaf')).toBeHidden();
  await expect(page.locator('.odd-leaf')).toBeHidden();
});

test('picking the odd word and picking a wrong one show the same result', async ({ page }) => {
  const results: string[] = [];
  for (const pickOdd of [true, false]) {
    const odd = await start(page);
    const words = page.locator('.odd-word');
    const texts = await words.allTextContents();
    const pick = pickOdd ? texts.indexOf(odd) : texts.findIndex((t) => t !== odd);
    await words.nth(pick).click();
    await expect(page.locator('.odd-message')).toHaveText(sentence);
    await expect(page.locator('.odd-message')).toContainText(`${odd} has the /ee/ sound.`);
    await expect(page.locator('.odd-word .beads')).toHaveCount(3);
    await expect(page.locator('.odd-word.is-chosen')).toHaveCount(1);
    await expect(page.locator('.odd-word.is-odd')).toHaveAttribute('aria-label', odd);
    await expect(page.locator('.odd-sound')).toHaveText(texts.map((t) => (t === odd ? '/ee/' : '/ai/')));
    results.push(await page.locator('.odd-panel').evaluate((el) => el.className));
  }
  expect(results[0]).toBe(results[1]);
  // No score, praise or failure words anywhere.
  await expect(page.locator('body')).not.toContainText(/well done|correct|wrong|try again|score|great|oops/i);
});

test('Next words, Done and Escape', async ({ page }) => {
  await start(page);
  await page.locator('.odd-word').first().click();
  await page.locator('.odd-next').click();
  await expect(page.locator('.odd-panel .beads')).toHaveCount(0);
  await expect(page.locator('.odd-next')).toBeHidden();
  await page.locator('.odd-done').click();
  await expect(page.locator('.odd-panel')).toBeHidden();
  await expect(page.locator('.odd-leaf')).toBeFocused();

  await page.locator('.odd-leaf').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.odd-panel')).toBeHidden();
  // Still on the plant, not the garden.
  await expect(page.locator('.tag')).toHaveCount(5);
});

test('keyboard only: open, pick, next', async ({ page }) => {
  await page.goto('/#ai');
  await page.locator('.odd-leaf').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.odd-word').first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.odd-next')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.odd-word').first()).toBeFocused();
});

test('works from the /ee/ plant too', async ({ page }) => {
  await page.goto('/#ee');
  await page.locator('.odd-leaf').click();
  await page.locator('.odd-word').first().click();
  await expect(page.locator('.odd-message')).toHaveText(/has the \/ai\/ sound\. \w+ and \w+ have the \/ee\/ sound\.$/);
});

test('touch targets are at least 48 px', async ({ page }) => {
  await start(page);
  await expect(page.locator('.odd-hear:visible')).toHaveCount(3);
  for (const sel of ['.odd-word', '.odd-hear', '.odd-listen', '.odd-done']) {
    for (const box of await page.locator(sel).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) {
      expect(box).toBeGreaterThanOrEqual(48);
    }
  }
});

test.describe('narration', () => {
  /** Record which word is lit up, in order, until narration ends. */
  async function watch(page: Page) {
    await page.evaluate(() => {
      const w = window as unknown as { __lit: string[] };
      w.__lit = [];
      let last = '';
      const poll = () => {
        const q = document.querySelector('.odd-prompt-word.is-reading')?.textContent;
        const c = document.querySelector('.odd-word.is-reading')?.textContent;
        const now = q ? `q:${q}` : c ? `card:${c}` : '';
        if (now && now !== last) w.__lit.push(now);
        last = now;
        requestAnimationFrame(poll);
      };
      poll();
    });
  }
  const lit = (page: Page) => page.evaluate(() => (window as unknown as { __lit: string[] }).__lit);

  test('reads the question word by word, then each word card', async ({ page }) => {
    await page.goto('/#ai');
    await watch(page);
    await page.locator('.odd-leaf').click();
    await expect(page.locator('.odd-panel')).toHaveClass(/is-narrating/);
    await expect(page.locator('.odd-panel')).not.toHaveClass(/is-narrating/, { timeout: 15000 });
    const words = await page.locator('.odd-word').allTextContents();
    const seen = await lit(page);
    // Question words light up in reading order...
    const q = seen.filter((s) => s.startsWith('q:')).map((s) => s.slice(2));
    expect(q[0]).toBe('Two');
    expect(q).toContain('rain.');
    expect(q.at(-1)).toBe("doesn't?");
    // ...then the three cards, left to right, after the question.
    expect(seen.filter((s) => s.startsWith('card:'))).toEqual(words.map((w) => `card:${w}`));
    expect(seen.findIndex((s) => s.startsWith('card:'))).toBeGreaterThan(seen.indexOf("q:doesn't?"));
  });

  test('the spoken question never names a sound on its own', async ({ page }) => {
    await page.goto('/#ai');
    await page.locator('.odd-leaf').click();
    await expect(page.locator('.odd-prompt')).toHaveText("Two of these words have the sound you hear in rain. Which one doesn't?");
    await expect(page.locator('.odd-prompt strong')).toHaveText('rain.');
  });

  test('tapping a word stops the narration', async ({ page }) => {
    await page.goto('/#ai');
    await page.locator('.odd-leaf').click();
    await expect(page.locator('.odd-prompt-word.is-reading')).toHaveCount(1);
    await page.locator('.odd-word').nth(1).click();
    await expect(page.locator('.odd-panel')).not.toHaveClass(/is-narrating/);
    await expect(page.locator('.is-reading')).toHaveCount(0);
    await page.waitForTimeout(1500);
    await expect(page.locator('.is-reading')).toHaveCount(0);
  });

  test('Listen again replays it', async ({ page }) => {
    await page.goto('/#ai');
    await page.locator('.odd-leaf').click();
    await page.locator('.odd-done').click();
    await page.locator('.odd-leaf').click();
    await page.locator('.odd-word').first().click();
    await expect(page.locator('.is-reading')).toHaveCount(0);
    await page.locator('.odd-listen').click();
    await expect(page.locator('.odd-prompt-word.is-reading')).toHaveCount(1);
  });
});
