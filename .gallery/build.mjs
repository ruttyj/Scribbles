import { chromium } from 'playwright-core';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));

function discover() {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8' });
  return files.split('\0').filter(path => {
    const hidden = path.split('/').some(name => /^[._]/.test(name) || name === 'node_modules');
    return !hidden && path !== 'index.html' && /\.html?$/i.test(path) && existsSync(path);
  }).sort((a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' }));
}

async function capture(browser, path) {
  const page = await browser.newPage({ viewport: { width: 1120, height: 700 } });
  try {
    page.on('pageerror', error => console.warn(path, error.message));
    await page.goto(pathToFileURL(resolve(path)).href, { timeout: 20000 });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    // Let entrance transitions finish before sampling animated canvases.
    await page.waitForTimeout(2400);
    return await page.screenshot({ timeout: 15000 });
  } finally {
    await page.close();
  }
}

async function encodeWebp(encoder, screenshot) {
  const data = await encoder.evaluate(async png => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + png;
    await image.decode();

    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 500;
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', 0.87).split(',')[1];
  }, screenshot.toString('base64'));

  return Buffer.from(data, 'base64');
}

async function buildEntry(browser, encoder, path) {
  const html = await readFile(path, 'utf8');
  const title = await encoder.evaluate(source => {
    const document = new DOMParser().parseFromString(source, 'text/html');
    return document.title;
  }, html.split(/<\/head>/i, 1)[0]);
  const custom = 'covers/' + path + '.webp';
  const preview = 'previews/' + path + '.webp';
  console.log(path);

  if (existsSync(custom)) {
    return { path, title, preview: custom };
  }

  let screenshot;
  try {
    screenshot = await capture(browser, path);
  } catch (error) {
    console.warn('Could not capture', path, error.message);
    return { path, title, preview: existsSync(preview) ? preview : null };
  }
  const webp = await encodeWebp(encoder, screenshot);
  await mkdir(dirname(preview), { recursive: true });
  await writeFile(preview, webp);
  return { path, title, preview };
}

const browser = await chromium.launch({
  channel: process.env.CI ? undefined : 'chrome',
  args: ['--enable-unsafe-swiftshader']
});

try {
  const encoder = await browser.newPage();
  const entries = [];
  for (const path of discover()) {
    entries.push(await buildEntry(browser, encoder, path));
  }

  await writeFile('gallery.js', 'window.scribbles = ' + JSON.stringify(entries, null, 2) + ';\n');
} finally {
  await browser.close();
}
