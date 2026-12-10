import { expect, test, type Page } from '@playwright/test';

/** Open the cake card and return which clip file the app checked for. */
async function cakeClip(page: Page, url: string) {
  const asked: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/audio/')) asked.push(new URL(r.url()).pathname);
  });
  await page.goto(url);
  await page.locator('.tag', { hasText: /^a-e$/ }).click();
  await page.locator('.flower', { hasText: /^cake$/ }).click();
  const play = page.locator('.card-play');
  await expect(play).toBeVisible();
  return { source: await play.getAttribute('data-source'), asked };
}

test('the word card plays the recorded Lily clip by default', async ({ page }) => {
  const { source, asked } = await cakeClip(page, '/#ai');
  expect(source).toBe('clip');
  expect(asked).toContain('/audio/lily/cake.mp3');
});

test('?voice=george switches to George, and the choice is remembered', async ({ page }) => {
  let r = await cakeClip(page, '/?voice=george#ai');
  expect(r.source).toBe('clip');
  expect(r.asked).toContain('/audio/george/cake.mp3');

  // A later visit without the switch keeps George.
  await page.goto('about:blank');
  r = await cakeClip(page, '/#ai');
  expect(r.asked).toContain('/audio/george/cake.mp3');
});

test('every word has a clip in both voices', async ({ request }) => {
  const words = 'rain train paint snail wait tail chain sail play day stay tray spray say may cake make snake plate game gate name wave eight weigh sleigh weight they grey prey obey'.split(' ');
  for (const voice of ['lily', 'george'])
    for (const w of words) {
      const res = await request.head(`/audio/${voice}/${w}.mp3`);
      expect(res.ok(), `${voice}/${w}`).toBe(true);
      expect(res.headers()['content-type']).toMatch(/^audio\//);
    }
});
