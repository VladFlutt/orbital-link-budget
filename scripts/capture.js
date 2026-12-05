import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
const origin=process.env.BASE_URL||'http://127.0.0.1:4173';
await mkdir('rustore/screenshots',{recursive:true});
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'chrome'});
try {
  const page=await browser.newPage({viewport:{width:1440,height:1100},deviceScaleFactor:1});
  await page.goto(origin);await page.locator('#preset').selectOption('reference');
  await page.screenshot({path:'../orbital-desktop.png',fullPage:true});
  await page.setViewportSize({width:540,height:960});
  await page.screenshot({path:'rustore/screenshots/01-calculator.png'});
  await page.locator('a[href="#learn"]').click();await page.screenshot({path:'rustore/screenshots/02-learn.png'});
  await page.locator('a[href="#glossary"]').click();await page.screenshot({path:'rustore/screenshots/03-glossary.png'});
} finally { await browser.close(); }
