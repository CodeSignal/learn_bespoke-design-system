import { test, expect } from '@playwright/test';

test.describe('icons survive forced colors', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active', colorScheme: 'light' });
    await page.goto('/components/icons/test.html');
    await page.waitForFunction(
      () => matchMedia('(forced-colors: active)').matches,
    );
    await page.evaluate(() => {
      document.body.insertAdjacentHTML(
        'beforeend',
        `<button id="enabled-button"><span class="icon icon-eraser"></span></button>
         <button id="disabled-button" disabled><span class="icon icon-eraser"></span></button>
         <a id="link" href="#"><span class="icon icon-jobs icon-primary"></span></a>
         <style>#override .icon::before { background-color: orange; }</style>
         <span id="override"><span class="icon icon-jobs"></span></span>`,
      );
    });
  });

  for (const { name, selector } of [
    { name: 'plain icon', selector: '.icon.icon-academy.icon-small' },
    { name: 'color variant', selector: '.icon.icon-jobs.icon-large.icon-danger' },
    { name: 'icon in a button', selector: '#enabled-button .icon' },
    { name: 'icon in a disabled button', selector: '#disabled-button .icon' },
    { name: 'variant icon in a link', selector: '#link .icon' },
    { name: 'icon with an overridden fill', selector: '#override .icon' },
  ]) {
    test(`${name} is drawn in its forced text color`, async ({ page }) => {
      const state = await page.evaluate((sel) => {
        const icon = document.querySelector(sel);
        return {
          canvas: getComputedStyle(document.body).backgroundColor,
          text: getComputedStyle(icon).color,
          fill: getComputedStyle(icon, '::before').backgroundColor,
        };
      }, selector);

      expect(state.fill).not.toBe(state.canvas);
      expect(state.fill).toBe(state.text);
    });
  }
});
