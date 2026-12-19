import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

async function checkCards(page) {
  const links = await page.locator('li a').evaluateAll(items => items.map(item => item.href));
  const expected = await page.evaluate(() => window.scribbles.length);
  assert.equal(links.length, expected);
  for (const link of links) {
    assert.ok(existsSync(new URL(link)), link);
  }

  const previews = await page.evaluate(() => window.scribbles.filter(item => item.preview).length);
  await page.evaluate(async () => {
    for (const image of document.images) {
      image.loading = 'eager';
      await image.decode();
    }
  });
  assert.equal(await page.locator('img').count(), previews);
}

async function checkLayout(page, width, view) {
  await page.setViewportSize({ width, height: 800 });
  await page.click('[data-view=' + view + ']');
  await page.reload();
  assert.equal(await page.locator('#demos').getAttribute('class'), view);
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
}

const browser = await chromium.launch({ channel: process.env.CI ? undefined : 'chrome' });
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL('index.html').href);
  await checkCards(page);
  for (const width of [1200, 800, 390, 320]) {
    await checkLayout(page, width, 'list');
    await checkLayout(page, width, 'grid');
  }
} finally {
  await browser.close();
}
