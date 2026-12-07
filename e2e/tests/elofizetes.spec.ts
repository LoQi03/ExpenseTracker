import { expect, test } from '@playwright/test';

/** Előfizetés felvétele: a mai napra eső első alkalom azonnal megjelenik a kiadások között. */
test('felvesz egy havi előfizetést, és az bekerül a kiadások közé', async ({ page }, info) => {
  const email = `elofizetes.${info.project.name}.${Date.now()}@pelda.hu`;

  await page.goto('/regisztracio');
  await page.getByLabel('Név').fill('Nagy Máté');
  await page.getByLabel('E-mail').fill(email);
  await page.getByRole('textbox', { name: 'Jelszó' }).fill('Jelszo123');
  // A regisztráció válaszát külön várjuk: lassú CI gépen az argon2 hash-elés másodpercekig tarthat,
  // és ha a szerver hibát ad, az itt látszik, nem csak egy elmaradt átirányítás.
  const registered = page.waitForResponse((r) => r.url().endsWith('/api/v1/auth/register'), { timeout: 30_000 });
  await page.getByRole('button', { name: 'Fiók létrehozása' }).click();
  expect((await registered).ok()).toBe(true);
  await expect(page).toHaveURL(/\/kiadasok/);

  await page.goto('/haztartasok');
  await page.getByRole('button', { name: 'Új háztartás' }).filter({ visible: true }).first().click();
  await page.getByLabel('Név').fill('Kossuth utca');
  await page.getByRole('button', { name: 'Létrehozás' }).click();
  await expect(page.getByText('Kossuth utca').filter({ visible: true }).first()).toBeVisible();

  await page.goto('/kiadasok');
  await page.getByRole('link', { name: 'Előfizetések' }).click();
  await expect(page.getByRole('heading', { name: 'Előfizetések' })).toBeVisible();
  await page.getByRole('link', { name: 'Új előfizetés' }).filter({ visible: true }).first().click();

  await page.getByLabel('Megnevezés').fill('Netflix');
  await page.getByLabel('Összeg alkalmanként').fill('4990');
  await page.getByRole('button', { name: 'évente' }).click();
  await page.getByRole('button', { name: 'havonta', exact: true }).click();
  await expect(page.getByText(/utána havonta, határozatlan ideig/)).toBeVisible();
  await page.screenshot({ path: `test-results/elofizetes-urlap-${info.project.name}.png`, fullPage: true });
  await page.getByRole('button', { name: 'Mentés' }).click();

  await expect(page).toHaveURL(/\/kiadasok\/elofizetesek$/);
  await expect(page.getByText('Netflix')).toBeVisible();
  await expect(page.getByText(/Következő:/)).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: `test-results/elofizetes-lista-${info.project.name}.png`, fullPage: true });

  await page.getByRole('link', { name: 'Kiadások' }).first().click();
  await expect(page.getByText('Netflix')).toBeVisible();
  await expect(page.getByText(/előfizetés/)).toBeVisible();
  await page.screenshot({ path: `test-results/elofizetes-kiadasok-${info.project.name}.png`, fullPage: true });
});
