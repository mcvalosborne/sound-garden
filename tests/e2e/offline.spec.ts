import { expect, test } from '@playwright/test';

test.describe('offline after one visit', () => {
  // One browser context with its service worker, shared through the steps.
  test('works in airplane mode after the first visit', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, serviceWorkers: 'allow' });
    const page = await context.newPage();

    // First visit, online: wait until the site is saved and the worker is in charge.
    await page.goto('/');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller)
        await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
    });
    const saved = await page.evaluate(async () => {
      const keys = await caches.keys();
      const cache = await caches.open(keys.find((k) => k.startsWith('sound-garden-'))!);
      return (await cache.keys()).map((r) => new URL(r.url).pathname);
    });
    expect(saved).toContain('/audio/lily/cake.mp3');
    expect(saved).toContain('/audio/george/cake.mp3');
    expect(saved.some((p) => p.endsWith('.woff2'))).toBe(true);

    // Airplane mode.
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('.garden-slot')).toHaveCount(6);
    expect(await page.evaluate(() => document.fonts.check('40px Fraunces'))).toBe(true);

    // Garden → plant → branch → word card, with the recorded clip.
    await page.locator('[data-plant="ai"] button.garden-plant').click();
    await page.locator('.tag', { hasText: /^a-e$/ }).click();
    await page.locator('.flower', { hasText: /^cake$/ }).click();
    const play = page.locator('.card-play');
    await expect(play).toBeVisible();
    await expect(play).toHaveAttribute('data-source', 'clip');

    // The clip is served whole, and in parts the way Safari asks for audio.
    const clip = await page.evaluate(async () => {
      const whole = await fetch('./audio/lily/cake.mp3');
      const part = await fetch('./audio/lily/cake.mp3', { headers: { range: 'bytes=0-99' } });
      return {
        whole: whole.status,
        type: whole.headers.get('content-type'),
        part: part.status,
        partBytes: (await part.arrayBuffer()).byteLength,
        range: part.headers.get('content-range'),
      };
    });
    expect(clip.whole).toBe(200);
    expect(clip.type).toMatch(/^audio\//);
    expect(clip.part).toBe(206);
    expect(clip.partBytes).toBe(100);
    expect(clip.range).toMatch(/^bytes 0-99\//);

    // A direct link with the voice switch also loads offline.
    await page.goto('/?voice=george#ai');
    await expect(page.locator('.tag')).toHaveCount(5);

    await context.close();
  });
});
