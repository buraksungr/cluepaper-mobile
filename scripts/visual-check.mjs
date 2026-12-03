import { chromium } from 'playwright';
import fs from 'node:fs/promises';

await fs.mkdir('/home/user/artifacts', { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const errors = [];

async function ready(page) {
  await page.goto('http://127.0.0.1:5173', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
}

const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
mobile.on('console', (message) => { if (message.type() === 'error') errors.push(`mobile console: ${message.text()}`); });
mobile.on('pageerror', (error) => errors.push(`mobile page: ${error.message}`));
await ready(mobile);
await mobile.screenshot({ path: '/home/user/artifacts/home-mobile.png', fullPage: true });
await mobile.getByRole('button', { name: 'Şablonlar', exact: true }).click();
await mobile.waitForTimeout(400);
await mobile.screenshot({ path: '/home/user/artifacts/templates-mobile.png', fullPage: true });
await mobile.getByRole('button', { name: 'Ana Sayfa', exact: true }).click();
await mobile.getByRole('button', { name: 'Kış Rekorları projesini aç' }).first().click();
await mobile.waitForTimeout(500);
await mobile.screenshot({ path: '/home/user/artifacts/preview-quiz-mobile.png', fullPage: true });
await mobile.locator('.video-player-shell canvas').screenshot({ path: '/home/user/artifacts/video-quiz-cover.png' });
await mobile.getByRole('button', { name: '1', exact: true }).click();
await mobile.waitForTimeout(450);
await mobile.locator('.video-player-shell canvas').screenshot({ path: '/home/user/artifacts/video-quiz-question.png' });
await mobile.getByRole('button', { name: 'Geri dön' }).click();
await mobile.getByRole('button', { name: 'Geri dön' }).click();
await mobile.getByRole('button', { name: 'Kültür Sanat projesini aç' }).first().click();
await mobile.getByRole('button', { name: '1', exact: true }).click();
await mobile.waitForTimeout(450);
await mobile.locator('.video-player-shell canvas').screenshot({ path: '/home/user/artifacts/video-crossword-question.png' });

const desktop = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
desktop.on('console', (message) => { if (message.type() === 'error') errors.push(`desktop console: ${message.text()}`); });
desktop.on('pageerror', (error) => errors.push(`desktop page: ${error.message}`));
await ready(desktop);
await desktop.screenshot({ path: '/home/user/artifacts/home-desktop.png', fullPage: true });
await desktop.getByRole('button', { name: 'Nüfus Düellosu projesini aç' }).first().click();
await desktop.getByRole('button', { name: '1', exact: true }).click();
await desktop.waitForTimeout(450);
await desktop.locator('.video-player-shell canvas').screenshot({ path: '/home/user/artifacts/video-duel-question.png' });
await desktop.screenshot({ path: '/home/user/artifacts/preview-duel-desktop.png', fullPage: true });

console.log(JSON.stringify({ errors }, null, 2));
await browser.close();
