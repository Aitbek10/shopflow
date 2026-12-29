/**
 * Renders the product pictures (public/images/products/3d/*.webp) from the 3D models in src/three.
 *
 *   npm run render:products                 all models
 *   npm run render:products -- lumi-e27     only the named ones
 *
 * PW_CHANNEL=chrome uses the installed Chrome instead of Playwright's own Chromium.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const SIZE = 800;
/** The headphones taken apart (home page). */
const APART = 'bassline-700-apart';
const root = fileURLToPath(new URL('..', import.meta.url));
const out = process.env.RENDER_OUT || fileURLToPath(new URL('../public/images/products/3d/', import.meta.url));

const server = await createServer({ root, logLevel: 'error', server: { port: 5199, host: '127.0.0.1' } });
await server.listen();
const base = 'http://127.0.0.1:5199';
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined });
try {
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.error(error));
  await page.route('**/__render', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto(`${base}/__render`);
  const known = await page.evaluate(async () => {
    // Clock and window titles on the screens use the interface font.
    await import('/src/styles/fonts.css');
    await Promise.all([600, 700].map((weight) => document.fonts.load(`${weight} 16px 'Onest Variable'`, 'Aa09')));
    return (await import('/src/lib/productModels.ts')).MODEL_SLUGS;
  });
  const wanted = process.argv.slice(2);
  await mkdir(out, { recursive: true });
  for (const slug of wanted.length > 0 ? wanted : [...known, APART]) {
    const url = await page.evaluate(
      async ([name, size, apart]) => {
        const { renderApart, renderPoster } = await import('/src/three/poster.ts');
        return name === apart ? renderApart(size * 2, size * 1.4) : renderPoster(name, size);
      },
      [slug, SIZE, APART],
    );
    const data = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
    await writeFile(`${out}/${slug}.webp`, data);
    console.log(`${slug}.webp  ${(data.length / 1024).toFixed(0)} KB`);
  }
} finally {
  await browser.close();
  await server.close();
}
