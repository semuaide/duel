import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const distDir = path.resolve('/workspace/jagoan-nusantara/dist');
const previewDir = path.resolve('/workspace/jagoan-nusantara/previews');
fs.mkdirSync(previewDir, { recursive: true });

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let rel = urlPath.replace(/^\/duel\/?/, '');
  if (!rel || rel === '/') rel = 'index.html';
  const filePath = path.join(distDir, rel);
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}/duel/`;

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
});

const consoleErrors = [];
const pageErrors = [];

try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();

  page.on('response', (res) => {
    if (res.status() >= 400) console.log('HTTP >=400:', res.status(), res.url());
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    pageErrors.push(String(err));
  });

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);

  const titleMetrics = await page.evaluate(() => ({
    title: document.title,
    h1: document.querySelector('h1')?.textContent?.trim(),
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  }));
  console.log('TITLE METRICS:', JSON.stringify(titleMetrics));

  await page.screenshot({ path: path.join(previewDir, '01-title.png') });

  // Navigate: Pilih Arena -> Alun-Alun Monas
  await page.click('#menu-arena');
  await page.waitForTimeout(250);
  await page.click('[data-arena="monas"]');
  // Wait for RONDE 1 -> TARUNG! intro to finish (~1.35s)
  await page.waitForTimeout(1500);

  // Move right & attack for an exciting mid-combat frame!
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(550);
  await page.keyboard.up('KeyD');
  await page.keyboard.press('KeyJ');
  await page.waitForTimeout(140);
  await page.keyboard.press('KeyK');
  await page.waitForTimeout(120);
  await page.keyboard.press('KeyU'); // Garuda energy wave!
  await page.waitForTimeout(140);

  const fightMetrics = await page.evaluate(() => ({
    p1HpStyle: document.getElementById('p1-hp')?.getAttribute('style'),
    p2HpStyle: document.getElementById('p2-hp')?.getAttribute('style'),
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    controlsVisible: !!document.getElementById('btn-punch') && !!document.getElementById('btn-ulti'),
  }));
  console.log('FIGHT METRICS:', JSON.stringify(fightMetrics));

  await page.screenshot({ path: path.join(previewDir, '02-gameplay.png') });

  // Trigger match victory reward modal & wait for Open Library book cover
  await page.evaluate(() => {
    window.__duelApp.showRewardPreview(true);
  });
  await page.waitForTimeout(1800);

  // Verify chapter tab interaction
  await page.click('[data-chap="1"]');
  await page.waitForTimeout(300);

  const rewardMetrics = await page.evaluate(() => {
    const img = document.querySelector('.book-cover-img');
    return {
      bookTitle: document.querySelector('.book-title')?.textContent?.trim(),
      chapTitle: document.querySelector('.chapter-reader-title')?.textContent?.trim(),
      imgComplete: img ? img.complete : false,
      imgNaturalWidth: img ? img.naturalWidth : 0,
      chapCount: document.querySelectorAll('.chap-tab').length,
    };
  });
  console.log('REWARD METRICS:', JSON.stringify(rewardMetrics));

  await page.screenshot({ path: path.join(previewDir, '03-reward.png') });

  console.log('CONSOLE ERRORS:', consoleErrors.length, consoleErrors);
  console.log('PAGE ERRORS:', pageErrors.length, pageErrors);

  if (consoleErrors.length > 0 || pageErrors.length > 0) {
    process.exitCode = 1;
  }
} finally {
  await browser.close();
  server.close();
}
