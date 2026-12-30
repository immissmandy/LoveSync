import { test, expect } from '@playwright/test';
test('Shared room, game, calendar, map, scratch card and delayed delivery', async ({ browser, baseURL }) => {
  const url = baseURL!;
  const ctxA = await browser.newContext({
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    viewport: { width: 360, height: 844 },
  });
  const ctxB = await browser.newContext({
    locale: 'de-DE',
    timezoneId: 'America/New_York',
    viewport: { width: 390, height: 915 },
  });
  const pageA = await ctxA.newPage();
  const pageB = await ctxB.newPage();

  try {
    // --- 1. Onboarding: Partner A creates room ---
    await pageA.goto(url);
    await expect(pageA.getByTestId('onboarding-create')).toBeVisible();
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

    await pageA.getByText('Zimmer einrichten').click();
    await pageA.getByText('forest', { exact: true }).click();
    await expect(pageB.locator('[data-palette]')).toHaveAttribute('data-palette', 'forest');
    await pageA.getByRole('button', { name: /Füttern/ }).click();
    await expect(pageB.getByRole('button', { name: /Füttern/ })).toContainText('1');
    await pageA.getByText(/Ich vermisse dich/).click();
    await expect(pageB.locator('.pair-signal')).toBeVisible();
    for (const p of [pageA, pageB]) {
      await p.getByTestId('nav-together').click();
      await p.getByText(/Spiele für zwei/).click();
    }
    await pageA.getByText('Tic-Tac-Toe', { exact: true }).click();
    for (const [page, index] of [
      [pageA, 1],
      [pageB, 4],
      [pageA, 2],
      [pageB, 5],
      [pageA, 3],
    ] as const)
      await page.locator('details button[aria-label="' + index + '"]').click();
    await expect(pageB.getByText(/🏆 Mina/)).toBeVisible();
    for (const p of [pageA, pageB]) {
      await p.getByTestId('nav-memories').click();
      await p.getByText(/Kalender, Karte/).click();
      await p.getByLabel('Stadt teilen').selectOption(p === pageA ? 'Berlin' : 'New York');
      if (p === pageA)
        await expect
          .poll(() =>
            pageB.evaluate(async () =>
              Object.values((await (await fetch('/api/world')).json()).world.cities),
            ),
          )
          .toContain('Berlin');
    }
    await expect(pageA.getByText(/km$/)).toBeVisible();
    await pageA.locator('[name=title]').first().fill('Sommer');
    await pageA.getByRole('button', { name: 'Termin hinzufügen' }).click();
    await expect(pageB.getByText('Sommer', { exact: true })).toBeVisible();
    for (const p of [pageA, pageB]) await p.getByTestId('nav-chat').click();
    await pageA.getByTestId('chat-input').fill('Schatz');
    await pageA.getByLabel('Chat-Extras').click();
    await pageA.getByText('Als Rubbelkarte senden').click();
    await pageB.getByText('Aufdecken', { exact: true }).click();
    await expect(pageB.getByText('Schatz', { exact: true })).toBeVisible();
    await pageA.evaluate(async () => {
      const r = await fetch('/api/later', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': decodeURIComponent(document.cookie.match(/ls_csrf=([^;]+)/)![1]!),
        },
        body: JSON.stringify({ due: new Date(Date.now() + 1800).toISOString(), text: 'Scheduled QA' }),
      });
      if (!r.ok) throw Error('schedule error');
    });
    await expect(pageB.getByText('Scheduled QA', { exact: true })).toBeVisible({ timeout: 11000 });
  } finally {
    await pageA.evaluate(async () => {
      const token = document.cookie.match(/ls_csrf=([^;]+)/)?.[1];
      if (token)
        await fetch('/api/room', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json', 'x-csrf-token': decodeURIComponent(token) },
          body: JSON.stringify({ confirm: 'DELETE' }),
        });
    });
    await Promise.all([ctxA.close(), ctxB.close()]);
  }
});
