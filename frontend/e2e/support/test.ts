import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { test as base, expect, type APIRequestContext, type BrowserContext, type Page } from '@playwright/test';

export { expect };

type StorageState = Awaited<ReturnType<BrowserContext['storageState']>>;

/** The key the storefront keeps its access token under (src/lib/storage.ts). */
const TOKEN_KEY = 'shopflow.token';

/** An order of a throwaway demo shopper with recognizable personal data. */
export interface DemoOrder {
  id: number;
  userId: number;
  address: string;
  phone: string;
  comment: string;
}

interface TestFixtures {
  demoOrder: DemoOrder;
}

interface WorkerFixtures {
  demoAdmin: StorageState;
}

const LIMIT_HINT =
  'The API refused the demo login with 429: at most 10 per client in 15 minutes. ' +
  'Wait, or reset the in-memory counters with: docker compose restart api';

/** Opens the login page and signs in with one of its one-click demo buttons. */
export async function demoLogin(page: Page, button: 'Войти как покупатель' | 'Открыть админку (только просмотр)') {
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/v1/auth/demo-login') && r.request().method() === 'POST'),
    page.getByRole('button', { name: button }).click(),
  ]);
  if (response.status() === 429) throw new Error(LIMIT_HINT);
  expect(response.status()).toBe(200);
}

/** The access token saved in the browser storage, or null for a guest. */
export function accessToken(state: StorageState): string | null {
  const items = state.origins.flatMap((origin) => origin.localStorage);
  return items.find((item) => item.name === TOKEN_KEY)?.value ?? null;
}

export function bearer(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

/** Cancels the shopper's unpaid orders, which returns their products to the stock. */
export async function cancelPendingOrders(request: APIRequestContext, token: string) {
  const headers = bearer(token);
  const response = await request.get('/api/v1/orders', { headers, params: { status: 'pending' } });
  await expect(response).toBeOK();
  const { items } = (await response.json()) as { items: { id: number }[] };
  for (const { id } of items) {
    await expect(await request.post(`/api/v1/orders/${id}/cancel`, { headers })).toBeOK();
  }
}

/** Wide blocks (tables, tab bars) scroll on their own; the page itself never scrolls sideways. */
export async function expectNoSidewaysScroll(page: Page) {
  const { content, viewport } = await page.evaluate(() => ({
    content: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
  }));
  expect(content, `content width of ${page.url()}`).toBeLessThanOrEqual(viewport);
}

export const test = base.extend<TestFixtures, WorkerFixtures>({
  /** A placed (unpaid) order, created through the API and cancelled after the test. */
  demoOrder: async ({ request }, use) => {
    const login = await request.post('/api/v1/auth/demo-login', { data: { role: 'customer' } });
    if (login.status() === 429) throw new Error(LIMIT_HINT);
    await expect(login).toBeOK();
    const { access_token: token } = (await login.json()) as { access_token: string };
    const headers = bearer(token);

    const product = await request.get('/api/v1/products/slug/lumi-e27');
    await expect(product).toBeOK();
    const { id: productId } = (await product.json()) as { id: number };
    const added = await request.post('/api/v1/cart/items', { headers, data: { product_id: productId, quantity: 1 } });
    await expect(added).toBeOK();

    const contacts = { address: 'г. Демоград, ул. Секретная, д. 7', phone: '+7 900 000-12-34', comment: 'Код домофона 4321' };
    const created = await request.post('/api/v1/orders', {
      headers,
      data: { shipping_address: contacts.address, contact_phone: contacts.phone, comment: contacts.comment },
    });
    await expect(created).toBeOK();
    const order = (await created.json()) as { id: number; user_id: number };

    await use({ id: order.id, userId: order.user_id, ...contacts });
    await cancelPendingOrders(request, token);
  },

  /**
   * Browser storage of the shared read-only demo admin, signed in through the login page. Kept in
   * a file for the whole run (Playwright empties the output directory at the start), so both
   * projects and restarted workers reuse it: the API limits demo logins, and the account cannot
   * change anything anyway.
   */
  demoAdmin: [
    async ({ browser }, use, workerInfo) => {
      const file = path.join(workerInfo.project.outputDir, '.auth', 'demo-admin.json');
      if (existsSync(file)) {
        await use(JSON.parse(readFileSync(file, 'utf8')) as StorageState);
        return;
      }
      const { baseURL, locale } = workerInfo.project.use;
      const context = await browser.newContext({ baseURL, locale });
      const page = await context.newPage();
      await page.goto('/login');
      await demoLogin(page, 'Открыть админку (только просмотр)');
      await expect(page).toHaveURL(/\/admin$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Обзор' })).toBeVisible();
      const state = await context.storageState();
      await context.close();
      // Renamed into place: another worker never reads a half-written file.
      mkdirSync(path.dirname(file), { recursive: true });
      const draft = `${file}.${workerInfo.workerIndex}`;
      writeFileSync(draft, JSON.stringify(state));
      renameSync(draft, file);
      await use(state);
    },
    { scope: 'worker' },
  ],
});
