// @ts-check
import { test, expect } from '@playwright/test';

// Draait tegen de standaardconfig (zie smoke.spec.js waarom niet meer Dordrecht).

/** @param {import('@playwright/test').Page} page */
async function openDashboard(page, query = '') {
  await page.addInitScript(() => {
    localStorage.setItem('buurtdashboard-tutorial-seen', 'true');
  });
  await page.goto('/' + query);
  await page.waitForSelector('.container', { timeout: 15000 });
}

test.describe('Integration Tests', () => {
  test('Nederland barplot visible on initial load', async ({ page }) => {
    await openDashboard(page);
    await expect(page.locator('.indicator').first()).toBeVisible({ timeout: 15000 });

    // Nederland-balken komen uit nederland-aggregates.json, zonder gemeentedata
    const barplot = page.locator('svg[class^="barplot_"]').first();
    await barplot.scrollIntoViewIfNeeded({ timeout: 15000 });
    await expect(barplot.locator('rect')).not.toHaveCount(0, { timeout: 10000 });
  });

  test('Selecting a municipality with the keyboard shows gemeente values', async ({ page }) => {
    await openDashboard(page);

    const input = page.locator('#gemeente-select');
    await input.click();
    await input.pressSequentially('Utrechtse Heuvelrug', { delay: 30 });
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');

    await expect(page).toHaveURL(/gemeente=GM\d{4}/, { timeout: 10000 });

    // Tegels buiten beeld worden niet gerenderd (IntersectionObserver in Indicator.svelte)
    const tile = page.locator('[data-indicator-title="Boomkroonbedekking"]').first();
    await tile.scrollIntoViewIfNeeded();
    // De gemeentedata wordt per gemeente opgehaald; wacht tot er een cijfer staat
    // De naam wordt in de tegel afgekapt ("Utrechtse Heuv..."). Tijdens het laden
    // staat er "0,0 %", dus wacht op een waarde die niet nul is.
    await expect(tile).toContainText(/Utrechtse Heuv/, { timeout: 20000 });
    await expect(tile).toContainText(/[1-9]\d*,\d+\s*%/, { timeout: 20000 });
  });

  test('URL parameter selects municipality and indicator', async ({ page }) => {
    await openDashboard(page, '?gemeente=GM0014&indicator=Boomkroonbedekking');

    await expect(page.locator('[data-indicator-title="Boomkroonbedekking"]').first()).toBeVisible({ timeout: 20000 });
    // De gekozen gemeente staat naast het invoerveld, niet erin
    await expect(page.locator('.control-panel')).toContainText('Groningen', { timeout: 20000 });
  });

  test('English version shows English interface texts', async ({ page }) => {
    await openDashboard(page, '?lang=en');

    await expect(page.locator('#gemeente-select')).toHaveAttribute('placeholder', /Search municipality/, { timeout: 15000 });
    const tile = page.locator('[data-indicator-title="Boomkroonbedekking"]').first();
    await tile.scrollIntoViewIfNeeded();
    await expect(tile).toContainText(/Tree canopy cover/, { timeout: 15000 });
  });

  test('Invalid config does not leave a blank page', async ({ page }) => {
    await page.goto('/?config=nonexistent');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(3000);
    // Een onbekende config geeft nu een foutpagina; de test bewaakt alleen dat er iets staat
    const body = await page.locator('body').textContent();
    expect(body?.trim()).toBeTruthy();
  });
});
