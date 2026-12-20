import { expect, test } from '@playwright/test';

test('ADR-0016: a real link opens between two browser contexts from rebuilt connection data', async ({
  browser,
}, testInfo) => {
  const [ana, ben] = await Promise.all(
    [0, 1].map(async () => {
      const page = await (await browser.newContext()).newPage();
      await page.goto('/real-link.html');
      return page;
    }),
  );
  if (ana === undefined || ben === undefined) throw new Error('Two pages expected');

  const offer = await ana.evaluate(() => window.qrewRealLink.offer());
  const answer = await ben.evaluate((text) => window.qrewRealLink.answer(text), offer);
  await ana.evaluate((text) => window.qrewRealLink.complete(text), answer);
  const families = JSON.stringify({
    offer: await ana.evaluate(() => window.qrewRealLink.families()),
    answer: await ben.evaluate(() => window.qrewRealLink.families()),
  });
  // Temporary trial on the CI runner: the families also go to the job's log.
  console.log(`candidate families (${testInfo.project.name}): ${families}`);
  await testInfo.attach('candidate families', { body: families, contentType: 'application/json' });

  for (const page of [ana, ben]) {
    await expect.poll(() => page.evaluate(() => window.qrewRealLink.isOpen())).toBe(true);
  }
  await ana.evaluate(() => window.qrewRealLink.send('Hello Ben'));
  await ben.evaluate(() => window.qrewRealLink.send('Hello Ana'));
  await expect
    .poll(() => ben.evaluate(() => window.qrewRealLink.received()))
    .toEqual(['Hello Ben']);
  await expect
    .poll(() => ana.evaluate(() => window.qrewRealLink.received()))
    .toEqual(['Hello Ana']);
});
