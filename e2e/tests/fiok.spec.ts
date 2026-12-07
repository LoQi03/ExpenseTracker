import { expect, test } from '@playwright/test';

/** 1. epic: regisztráció, profil, kijelentkezés, belépés – telefonon és asztalon. */
test('regisztrál, beállítja a jövedelmét, kilép és újra belép', async ({ page }, info) => {
  const email = `teszt.${info.project.name}.${Date.now()}@pelda.hu`;

  await page.goto('/');
  await expect(page).toHaveURL(/\/belepes/);
  await page.getByRole('link', { name: 'Regisztráció' }).click();

  await page.getByLabel('Név').fill('Nagy Máté');
  await page.getByLabel('E-mail').fill(email);
  await page.getByRole('textbox', { name: 'Jelszó' }).fill('Jelszo123');
  // A regisztráció válaszát külön várjuk: lassú CI gépen az argon2 hash-elés másodpercekig tarthat,
  // és ha a szerver hibát ad, az itt látszik, nem csak egy elmaradt átirányítás.
  const registered = page.waitForResponse((r) => r.url().endsWith('/api/v1/auth/register'), { timeout: 30_000 });
  await page.getByRole('button', { name: 'Fiók létrehozása' }).click();
  expect((await registered).ok()).toBe(true);
  await expect(page).toHaveURL(/\/kiadasok/);

  // INV-7: nincs vízszintes görgetés.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  // Telefonon az alsó dock, asztalon az oldalsó menü látszik.
  await page.getByRole('link', { name: 'Profil' }).filter({ visible: true }).last().click();
  await expect(page.getByRole('heading', { name: 'Nagy Máté' })).toBeVisible();
  await page.getByLabel('Havi jövedelem').fill('450000');
  await page.getByRole('button', { name: 'Mentés' }).click();
  await expect(page.getByText('Mentve.')).toBeVisible();
  await expect(page.getByText(/Mentett jövedelem: 450\s000/)).toBeVisible();

  await page.locator('main').getByRole('button', { name: 'Kijelentkezés' }).click();
  await expect(page).toHaveURL(/\/belepes/);

  await page.getByLabel('E-mail').fill(email);
  await page.getByRole('textbox', { name: 'Jelszó' }).fill('Jelszo123');
  await page.getByRole('button', { name: 'Belépés' }).click();
  await expect(page).toHaveURL(/\/kiadasok/);
});
