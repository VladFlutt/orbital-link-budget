import { test, expect } from '@playwright/test';
test('interactive reference, validation, FEC and save/open roundtrip',async({page})=>{
  await page.goto('/');await page.locator('#preset').selectOption('reference');
  await expect(page.getByTestId('margin')).toContainText('16,7');
  await page.locator('#input-powerW').fill('10');await expect(page.getByTestId('margin')).toContainText('26,7');
  await page.locator('#input-powerW').fill('0');await expect(page.locator('#input-powerW')).toHaveAttribute('aria-invalid','true');await expect(page.locator('#csv')).toBeDisabled();
  await page.locator('#input-powerW').fill('10');
  const download=page.waitForEvent('download');await page.locator('#save').click();const saved=await download;await expect(saved.suggestedFilename()).toBe('orbital-scenario.json');
  await page.locator('#input-powerW').fill('2');await page.locator('#file').setInputFiles(await saved.path());await expect(page.locator('#input-powerW')).toHaveValue('10');
  await page.reload();await expect(page.locator('#input-powerW')).toHaveValue('10');
});
test('three languages, lessons, glossary search, relay and gain modes',async({page})=>{
  await page.goto('/');
  for(const lang of ['en','el','ru']) {await page.locator('#language').selectOption(lang);await expect(page.locator('html')).toHaveAttribute('lang',lang);await page.locator('a[href="#learn"]').click();await expect(page.locator('.lesson')).toHaveCount(6);await page.locator('a[href="#glossary"]').click();await page.locator('#term-search').fill('EIRP');await expect(page.locator('#term-eirp')).toBeVisible();expect(await page.locator('.term').count()).toBeLessThan(24);await page.locator('a[href="#calculator"]').first().click();}
  await page.locator('[data-mode="relay"]').click();await page.locator('[data-segment="1"]').click();await expect(page.locator('#input-frequencyGHz')).toHaveValue('14');
  await page.locator('#input-rxGainMode').selectOption('dish');await expect(page.locator('#input-diameterM')).toBeVisible();
  await page.locator('#input-rainMode').selectOption('model');await expect(page.locator('#input-rainRate')).toBeVisible();
});
test('offline reload retains application, glossary and calculator',async({page,context})=>{
  await page.goto('/');await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
  await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
  await context.setOffline(true);await page.reload();await expect(page.getByTestId('margin')).toBeVisible();
  await page.locator('#input-powerW').fill('3');await expect(page.getByTestId('margin')).not.toContainText('—');
  await page.locator('a[href="#learn"]').click();await expect(page.locator('.lesson')).toHaveCount(6);
  await page.locator('a[href="#glossary"]').click();await expect(page.locator('.term')).toHaveCount(24);
});
test('mobile layout, keyboard access and malformed imports',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/');
  await expect(page.getByTestId('margin')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.locator('#file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"version":1,"mode":"single"}')});await expect(page.locator('#toast')).toBeVisible();
  await page.locator('#input-powerW').focus();await page.keyboard.press('Tab');expect(await page.evaluate(()=>document.activeElement?.tagName)).not.toBe('BODY');
  await page.locator('#language').selectOption('el');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('no runtime errors, manifest and PWA assets are served',async({page,request})=>{
  const errors=[];page.on('pageerror',err=>errors.push(err.message));await page.goto('/');
  const manifest=await (await request.get('/manifest.webmanifest')).json();expect(manifest.display).toBe('standalone');
  for(const icon of manifest.icons)expect((await request.get(icon.src)).ok()).toBeTruthy();
  expect((await request.get('/sw.js')).ok()).toBeTruthy();expect(errors).toEqual([]);
});
