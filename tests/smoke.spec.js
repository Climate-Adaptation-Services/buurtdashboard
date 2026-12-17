// @ts-check
import { test, expect } from '@playwright/test';

// Draait tegen de standaardconfig. Tot dec 2026 gebruikten deze tests
// ?config=dordrecht; die config staat niet meer in het Config Portal (404),
// waardoor de app een 500-pagina toonde en elke test faalde.

test.describe('Smoke Tests', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('buurtdashboard-tutorial-seen', 'true');
    });
    await page.goto('/');
    await page.waitForSelector('.container', { timeout: 15000 });
  });

  test('Application loads and shows indicators', async ({ page }) => {
    await expect(page.locator('.indicator').first()).toBeVisible({ timeout: 15000 });
  });

  test('Map renders with paths', async ({ page }) => {
    await page.waitForSelector('.leaflet-container', { timeout: 15000 });
    await expect(page.locator('.map svg path').first()).toBeAttached({ timeout: 20000 });
  });

  test('No NaN values in the UI', async ({ page }) => {
    await page.waitForSelector('.indicator', { timeout: 20000 });
    const bodyText = await page.locator('body').textContent();
    expect(bodyText).not.toContain('NaN');
    expect(bodyText).not.toContain('undefined');
  });

  test('No critical JavaScript errors', async ({ page }) => {
    /** @type {string[]} */
    const criticalErrors = [];

    page.on('pageerror', error => criticalErrors.push(error.message));
    page.on('console', msg => {
      if (msg.type() === 'error') {
        const text = msg.text();
        // Ignore known SVG rendering edge cases
        if (!text.includes('<path>') && !text.includes('<rect>') &&
            !text.includes('<text>') && !text.includes('<line>') &&
            !text.includes('font')) {
          criticalErrors.push(text);
        }
      }
    });

    await page.reload();
    await page.waitForSelector('.container', { timeout: 15000 });
    await page.waitForSelector('.indicator', { timeout: 20000 });

    // Allow up to 1 error for known edge cases (e.g. font loading)
    expect(criticalErrors.length, criticalErrors.join('\n')).toBeLessThanOrEqual(1);
  });
});
