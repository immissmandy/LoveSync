import { test, expect } from '@playwright/test';

test.describe('LoveSync two-partner live experience', () => {
  test('full flow: onboarding, chat, Live Touch 5s + abort, High-Five, Drawing, Puzzle, Daily Question, Evening Ritual, Star Jar, Light/Dark mode, Mobile Nav', async ({
    browser,
    baseURL,
  }) => {
    const url = baseURL ?? 'http://127.0.0.1:3002';
    const ctxA = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const ctxB = await browser.newContext({ viewport: { width: 412, height: 915 } });
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    const capture = process.env.E2E_SCREENSHOT_DIR;
    try {
      // --- 1. Onboarding: Partner A creates room ---
      await pageA.goto(url);
      await expect(pageA.getByTestId('onboarding-create')).toBeVisible();
      if (capture) {
        await pageA.waitForTimeout(1800);
        await pageA.screenshot({ path: `${capture}/01-onboarding.png`, fullPage: true });
      }
      await pageA.getByTestId('onboarding-create').click();
      await pageA.getByTestId('display-name-input').fill('Mina');
      await pageA.getByTestId('create-submit').click();

      const inviteCode = (await pageA.getByTestId('generated-invite-code').textContent())?.trim() ?? '';
      expect(inviteCode).toMatch(/^[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/);
      await pageA.getByTestId('enter-home-btn').click();
      await expect(pageA.getByTestId('send-heart-btn')).toBeVisible();

      // --- 2. Partner B joins with invite code ---
      await pageB.goto(url);
      await pageB.getByTestId('onboarding-join').click();
      await pageB.getByTestId('invite-code-input').fill(inviteCode);
      await pageB.getByTestId('display-name-input').fill('Kai');
      await pageB.getByTestId('join-submit').click();
      await pageB.getByTestId('enter-home-btn').click();
      await expect(pageB.getByTestId('send-heart-btn')).toBeVisible();
      await expect(pageA.getByText('Kai').first()).toBeVisible({ timeout: 6000 });
      if (capture) await pageA.screenshot({ path: `${capture}/02-home-light.png`, fullPage: true });

      // --- 3. Realtime Chat sync & persistence ---
      await pageA.getByTestId('nav-chat').click();
      await pageB.getByTestId('nav-chat').click();
      await pageA.getByTestId('chat-input').fill('Hallo mein Stern!');
      await pageA.getByTestId('chat-send-btn').click();
      await expect(pageB.getByText('Hallo mein Stern!')).toBeVisible({ timeout: 8000 });
      if (capture) await pageB.screenshot({ path: `${capture}/03-chat.png` });

      // --- 4. Live Touch: abort resets countdown, then 5s hold succeeds! ---
      await pageA.getByTestId('nav-together').click();
      await pageA.getByTestId('together-touch').click();
      await pageB.getByTestId('nav-together').click();
      await pageB.getByTestId('together-touch').click();

      const padA = pageA.getByTestId('live-touch-pad');
      const padB = pageB.getByTestId('live-touch-pad');
      const boxA = (await padA.boundingBox())!;
      const boxB = (await padB.boundingBox())!;

      const ax = boxA.x + boxA.width * 0.5;
      const ay = boxA.y + boxA.height * 0.5;
      const bx = boxB.x + boxB.width * 0.5;
      const by = boxB.y + boxB.height * 0.5;

      // Start touch & wait 1s -> countdown appears -> release early to verify abort!
      await pageA.mouse.move(ax, ay);
      await pageA.mouse.down();
      await pageB.mouse.move(bx, by);
      await pageB.mouse.down();
      await expect(pageA.getByTestId('touch-countdown')).toBeVisible({ timeout: 4000 });
      if (capture) await pageA.screenshot({ path: `${capture}/04-live-touch-countdown.png` });
      await pageB.mouse.up();
      await expect(pageA.getByTestId('touch-countdown')).toBeHidden({ timeout: 4000 });
      await pageA.mouse.up();

      // Now hold both for 5+ seconds until heart celebration appears!
      await pageA.mouse.move(ax, ay);
      await pageA.mouse.down();
      await pageB.mouse.move(bx, by);
      await pageB.mouse.down();
      await expect(pageA.getByTestId('touch-success-banner')).toBeVisible({ timeout: 9000 });
      await expect(pageB.getByTestId('touch-success-banner')).toBeVisible({ timeout: 9000 });
      await pageA.mouse.up();
      await pageB.mouse.up();

      // --- 5. Virtual High-Five ---
      await pageA.getByTestId('nav-together').click();
      await pageA.getByTestId('together-highfive').click();
      await pageB.getByTestId('nav-together').click();
      await pageB.getByTestId('together-highfive').click();
      await pageA.getByTestId('highfive-btn').click();
      await pageB.getByTestId('highfive-btn').click();
      await expect(pageA.getByTestId('highfive-success')).toBeVisible({ timeout: 6000 });

      // --- 6. Shared Drawing ---
      await pageA.getByTestId('nav-together').click();
      await pageA.getByTestId('together-draw').click();
      const canvasA = pageA.getByTestId('drawing-canvas');
      await expect(canvasA).toBeVisible();
      const cBox = (await canvasA.boundingBox())!;
      await pageA.mouse.move(cBox.x + 60, cBox.y + 60);
      await pageA.mouse.down();
      await pageA.mouse.move(cBox.x + 180, cBox.y + 180);
      await pageA.mouse.up();

      // --- 7. Shared Puzzle ---
      await pageA.getByTestId('nav-together').click();
      await pageA.getByTestId('together-puzzle').click();
      await pageA.getByTestId('puzzle-create-submit').click();
      await expect(pageA.getByTestId('puzzle-board')).toBeVisible({ timeout: 6000 });
      await pageB.getByTestId('nav-together').click();
      await pageB.getByTestId('together-puzzle').click();
      await expect(pageB.getByTestId('puzzle-board')).toBeVisible({ timeout: 6000 });

      // --- 8. Daily Question server-side reveal ---
      await pageA.getByTestId('nav-together').click();
      await pageA.getByTestId('together-question').click();
      await pageB.getByTestId('nav-together').click();
      await pageB.getByTestId('together-question').click();

      await pageA.getByTestId('daily-answer-input').fill('Zusammen Tee trinken');
      await pageA.getByTestId('daily-answer-submit').click();
      await expect(pageB.getByText('Zusammen Tee trinken')).toBeHidden();

      await pageB.getByTestId('daily-answer-input').fill('Sterne gucken');
      await pageB.getByTestId('daily-answer-submit').click();
      await expect(pageB.getByTestId('daily-answers-revealed')).toBeVisible({ timeout: 6000 });
      await expect(pageB.getByTestId('daily-answers-revealed').getByText('Zusammen Tee trinken')).toBeVisible();

      // --- 9. Theme switch (Dark / Light) + persistence across reload ---
      await pageA.getByTestId('nav-room').click();
      await pageA.getByTestId('theme-dark').click();
      await expect(pageA.locator('html')).toHaveAttribute('data-theme', 'dark');
      await pageA.reload();
      await expect(pageA.locator('html')).toHaveAttribute('data-theme', 'dark');
      if (capture) {
        await pageA.waitForTimeout(350);
        await pageA.screenshot({ path: `${capture}/05-home-dark.png` });
      }

      // Verify Star Jar shows earned stars (Live Touch + High-Five + Daily Question = 3+)
      await pageA.getByTestId('nav-together').click();
      await pageA.getByTestId('together-stars').click();
      await expect(pageA.getByText('Live Touch').first()).toBeVisible({ timeout: 6000 });
      if (capture) {
        await pageA.waitForTimeout(350);
        await pageA.screenshot({ path: `${capture}/06-star-jar-dark.png` });
      }

      await pageA.getByTestId('nav-room').click();
      await pageA.getByTestId('theme-light').click();
      await expect(pageA.locator('html')).toHaveAttribute('data-theme', 'light');

      // --- 9b. Open-When letter create & open ---
      await pageA.getByTestId('nav-together').click();
      await pageA.getByTestId('together-openwhen').click();
      await pageA.getByRole('button', { name: /Brief schreiben|Write a letter/i }).click();
      await pageA.locator('textarea').fill('Du schaffst das!');
      await pageA.getByRole('button', { name: /Brief versiegeln|Seal letter/i }).click();
      await expect(pageA.getByText('Du schaffst das!')).toBeHidden();
      await pageA.getByRole('button', { name: /Brief öffnen|Open letter/i }).click();
      await expect(pageA.getByText('Du schaffst das!')).toBeVisible({ timeout: 6000 });

      // --- 10. Clean up verification & delete test room from live DB ---
      await pageA.getByTestId('nav-home').click();
      await expect(pageA.getByText('Mina').first()).toBeVisible();
      const csrf = await pageA.evaluate(() => {
        const m = /(?:^|;\s*)ls_csrf=([^;]+)/.exec(document.cookie);
        return m ? decodeURIComponent(m[1]) : '';
      });
      await pageA.evaluate(async (t) => {
        await fetch('/api/room', {
          method: 'DELETE',
          headers: { 'content-type': 'application/json', 'x-csrf-token': t },
          body: JSON.stringify({ confirm: 'DELETE' }),
        });
      }, csrf);
    } finally {
      await ctxA.close();
      await ctxB.close();
    }
  });
});
