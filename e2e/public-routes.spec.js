import { test as base, expect } from '@playwright/test';

// Every request that is not a local application asset is handled in-process.
// Unmocked API calls fail closed; neither Supabase nor a backend is required.
const test = base.extend({
  page: async ({ page }, runTest) => {
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin === 'http://127.0.0.1:4175' && !url.pathname.startsWith('/api/')) {
        return route.continue();
      }
      if (url.hostname === 'offline-e2e.supabase.co' && url.pathname === '/auth/v1/token') {
        return route.fulfill({
          status: 400,
          json: { code: 'invalid_credentials', message: 'Invalid login credentials' },
        });
      }
      return route.fulfill({ status: 404, json: { error: 'Offline test: endpoint unavailable' } });
    });
    await runTest(page);
    expect(pageErrors, 'Public routes must not raise uncaught JavaScript exceptions').toEqual([]);
  },
});

async function expectNoHorizontalOverflow(page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
    .toBeLessThanOrEqual(1);
}

test('login has usable labels, password visibility, and registration navigation', async ({
  page,
}) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Portail Scolaire' })).toBeVisible();
  await page.getByLabel('Email', { exact: true }).fill('admin@example.test');
  const password = page.getByLabel('Mot de passe', { exact: true });
  await password.fill('Offline-password-2026');
  await expect(password).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Afficher le mot de passe', exact: true }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Masquer le mot de passe', exact: true }).click();
  await expect(password).toHaveAttribute('type', 'password');
  await expectNoHorizontalOverflow(page);
  await page.getByRole('link', { name: 'Inscrire votre école sur la plateforme' }).click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByRole('heading', { name: 'Créer un établissement' })).toBeVisible();
});

test('register is invitation-only and links back to login', async ({ page }) => {
  await page.goto('/register');
  await expect(page.getByRole('heading', { name: 'Créer un établissement' })).toBeVisible();
  await expect(page.getByText(/Les inscriptions sont gérées sur invitation/)).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
  await page.getByRole('link', { name: 'Accéder à la connexion' }).click();
  await expect(page.getByLabel('Email', { exact: true })).toBeVisible();
});

test('admin authentication rejection keeps the user on login and permits retry', async ({
  page,
}) => {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill('admin@example.test');
  await page.getByLabel('Mot de passe', { exact: true }).fill('Offline-password-2026');
  const request = page.waitForRequest((req) => new URL(req.url()).pathname === '/auth/v1/token');
  await page.getByRole('button', { name: 'Accéder au portail', exact: true }).click();
  expect((await request).postDataJSON().email).toBe('admin@example.test');
  await expect(page.getByRole('alert')).toHaveText('Identifiants incorrects.');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('button', { name: 'Accéder au portail', exact: true })).toBeEnabled();
});

test('parent authentication uses matricule and rejects invalid credentials', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Parent', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Parent', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByLabel('Matricule', { exact: true }).fill('0001ECO26');
  await page.getByLabel('Code PIN Parent', { exact: true }).fill('123456789012');
  const request = page.waitForRequest((req) => new URL(req.url()).pathname === '/auth/v1/token');
  await page.getByRole('button', { name: 'Voir mon enfant' }).click();
  expect((await request).postDataJSON().email).toBe('0001eco26@eco.bj');
  await expect(page.getByRole('alert')).toHaveText('Identifiants incorrects.');
  await expectNoHorizontalOverflow(page);
});

test('password recovery reports backend rejection then permits a successful retry', async ({
  page,
}) => {
  let attempts = 0;
  await page.route('**/api/admin/recover-password', (route) => {
    attempts++;
    return route.fulfill(
      attempts === 1
        ? { status: 503, json: { error: 'Service temporairement indisponible' } }
        : { status: 200, json: { success: true } },
    );
  });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Mot de passe oublié ?' }).click();
  await page.getByLabel('Email', { exact: true }).fill('admin@example.test');
  await page.getByRole('button', { name: 'Envoyer le lien' }).click();
  await expect(page.getByRole('alert')).toHaveText('Service temporairement indisponible');
  await page.getByRole('button', { name: 'Envoyer le lien' }).click();
  await expect(page.getByRole('status')).toContainText('Un email de récupération a été envoyé');
  await page.getByRole('button', { name: 'Retour à la connexion' }).click();
  await expect(page.getByLabel('Mot de passe', { exact: true })).toBeVisible();
});

test('reset-password without a session refuses password changes', async ({ page }) => {
  await page.goto('/reset-password');
  await expect(page.getByRole('heading', { name: 'Réinitialisation', exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveText('Lien invalide ou expiré.');
  await expect(page.getByLabel('Nouveau mot de passe', { exact: true })).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
  await page.getByRole('button', { name: 'Retour à la connexion' }).click();
  await expect(page).toHaveURL(/\/login$/);
});

for (const status of [404, 410, 503]) {
  test(`verify fails closed for API status ${status}`, async ({ page }) => {
    await page.route('**/api/parent/verify/**', (route) =>
      route.fulfill({ status, json: { error: 'Unavailable' } }),
    );
    await page.goto('/verify/offline-reference/1/2026-27');
    await expect(page.getByRole('heading', { name: 'Document Non Vérifié' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'BULLETIN AUTHENTIQUE' })).toHaveCount(0);
    if (status === 410)
      await expect(page.getByText(/ancienne méthode de vérification/)).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
}

test('unauthenticated protected routes redirect to login', async ({ page }) => {
  for (const route of ['/admin', '/teacher', '/parent']) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByLabel('Email', { exact: true })).toBeVisible();
  }
});
