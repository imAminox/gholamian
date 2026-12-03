import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

// Configure isolated test environment BEFORE importing server modules
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'gholamian-test-'));
process.env.DATA_DIR = tempRoot;
process.env.DB_PATH = path.join(tempRoot, 'test-store.db');
process.env.UPLOAD_DIR = path.join(tempRoot, 'uploads');
process.env.SESSION_SECRET = 'test-session-secret-gholamian-0123456789abcdef';
process.env.ADMIN_PASSCODE = 'TestAdminPass#9876';
process.env.ZARINPAL_MERCHANT_ID = '11111111-1111-1111-1111-111111111111';
process.env.ZARINPAL_SANDBOX = 'true';
process.env.APP_URL = 'http://127.0.0.1';

let baseUrl = '';
let server: http.Server;
let dbRef: typeof import('../db.ts').db;
let originalFetch: typeof globalThis.fetch;

type MockZarinpalMode = 'ok' | 'fail_request' | 'fail_verify';
let zarinpalMockMode: MockZarinpalMode = 'ok';
let mockAuthoritySeq = 1;

async function jsonReq<T = unknown>(
  pathname: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string;
    guestKey?: string;
  } = {}
): Promise<{ status: number; data: T; headers: Headers }> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.guestKey) {
    headers['X-Guest-Cart-Key'] = options.guestKey;
  }

  const res = await originalFetch(`${baseUrl}${pathname}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data: data as T, headers: res.headers };
}

before(async () => {
  originalFetch = globalThis.fetch;

  // Deterministic intercept ONLY for external sandbox.zarinpal.com endpoints
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.startsWith('https://sandbox.zarinpal.com/pg/v4/payment/request.json')) {
      if (zarinpalMockMode === 'fail_request') {
        return new Response(
          JSON.stringify({ data: { code: -9, message: 'Mock gateway outage' }, errors: { code: -9 } }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }
      const authority = `A0000000000000000000000000000000${String(mockAuthoritySeq++).padStart(4, '0')}`;
      return new Response(
        JSON.stringify({ data: { code: 100, message: 'Success', authority } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.startsWith('https://sandbox.zarinpal.com/pg/v4/payment/verify.json')) {
      if (zarinpalMockMode === 'fail_verify') {
        return new Response(
          JSON.stringify({ data: { code: -51, message: 'Payment verification failed' } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          data: {
            code: 100,
            ref_id: 987654321,
            card_pan: '6037-99**-****-1234',
            message: 'Verified',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  const [{ createApiApp, attachApiErrorHandler }, dbModule] = await Promise.all([
    import('../app.ts'),
    import('../db.ts'),
  ]);
  dbRef = dbModule.db;

  const app = createApiApp();
  attachApiErrorHandler(app);

  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => {
    server.once('listening', () => resolve());
  });
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  globalThis.fetch = originalFetch;
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  try {
    dbRef?.close();
  } catch {
    // ignore
  }
  fs.rmSync(tempRoot, { recursive: true, force: true });
});

test('1. Customer registration, duplicate guard, login, session persistence, logout, and password rotation', async () => {
  const reg = await jsonReq<{ token: string; user: { id: number; email: string; role: string } }>(
    '/api/auth/register',
    {
      method: 'POST',
      body: {
        email: 'aria@example.com',
        phone: '09121112233',
        fullName: 'آریا تهرانی',
        password: 'Password123!',
      },
    }
  );
  assert.equal(reg.status, 201);
  assert.equal(reg.data.user.email, 'aria@example.com');
  assert.equal(reg.data.user.role, 'customer');
  assert.ok(reg.data.token.length > 20);

  // Duplicate email fails with 409
  const dup = await jsonReq('/api/auth/register', {
    method: 'POST',
    body: {
      email: 'aria@example.com',
      phone: '09121112233',
      fullName: 'Duplicate User',
      password: 'Password123!',
    },
  });
  assert.equal(dup.status, 409);

  // Create second session via login
  const login = await jsonReq<{ token: string; user: { id: number } }>('/api/auth/login', {
    method: 'POST',
    body: { email: 'aria@example.com', password: 'Password123!' },
  });
  assert.equal(login.status, 200);
  const firstToken = reg.data.token;
  const secondToken = login.data.token;

  // Verify /me works
  const me = await jsonReq<{ user: { email: string } | null }>('/api/auth/me', {
    token: secondToken,
  });
  assert.equal(me.status, 200);
  assert.equal(me.data.user?.email, 'aria@example.com');

  // Rotate password on second session -> revokes firstToken!
  const chg = await jsonReq('/api/auth/change-password', {
    method: 'POST',
    token: secondToken,
    body: { currentPassword: 'Password123!', newPassword: 'NewPassword456!' },
  });
  assert.equal(chg.status, 200);

  const firstSessionAfter = await jsonReq<{ user: unknown }>('/api/auth/me', {
    token: firstToken,
  });
  assert.equal(firstSessionAfter.data.user, null);

  // Logout second session -> revokes secondToken
  const out = await jsonReq('/api/auth/logout', { method: 'POST', token: secondToken });
  assert.equal(out.status, 200);
  const secondAfter = await jsonReq<{ user: unknown }>('/api/auth/me', { token: secondToken });
  assert.equal(secondAfter.data.user, null);
});

test('2. Customer address CRUD (create, edit, set-default) and strict ownership isolation', async () => {
  const loginA = await jsonReq<{ token: string }>('/api/auth/login', {
    method: 'POST',
    body: { email: 'aria@example.com', password: 'NewPassword456!' },
  });
  assert.equal(loginA.status, 200);
  const tokenA = loginA.data.token;

  const regB = await jsonReq<{ token: string }>('/api/auth/register', {
    method: 'POST',
    body: {
      email: 'behrad@example.com',
      phone: '09124445566',
      fullName: 'بهراد شیرازی',
      password: 'Password123!',
    },
  });
  assert.equal(regB.status, 201);
  const tokenB = regB.data.token;

  const addr1 = await jsonReq<{ id: number }>('/api/auth/addresses', {
    method: 'POST',
    token: tokenA,
    body: {
      label: 'منزل',
      recipientName: 'آریا تهرانی',
      phone: '09121112233',
      province: 'تهران',
      city: 'تهران',
      addressLine: 'خیابان فرشته، پلاک ۱۲',
      postalCode: '1965811111',
      isDefault: true,
    },
  });
  assert.equal(addr1.status, 201);

  const addr2 = await jsonReq<{ id: number }>('/api/auth/addresses', {
    method: 'POST',
    token: tokenA,
    body: {
      label: 'دفتر',
      recipientName: 'آریا تهرانی',
      phone: '09121112233',
      province: 'تهران',
      city: 'تهران',
      addressLine: 'جردن، پلاک ۸۰',
      postalCode: '1917711111',
      isDefault: false,
    },
  });
  assert.equal(addr2.status, 201);

  // Edit addr2
  const editRes = await jsonReq(`/api/auth/addresses/${addr2.data.id}`, {
    method: 'PUT',
    token: tokenA,
    body: {
      label: 'دفتر مرکزی',
      recipientName: 'آریا تهرانی',
      phone: '09121112233',
      province: 'تهران',
      city: 'تهران',
      addressLine: 'بلوار آفریقا، پلاک ۸۲',
      postalCode: '1917711111',
    },
  });
  assert.equal(editRes.status, 200);

  // Set addr2 as default
  const defRes = await jsonReq(`/api/auth/addresses/${addr2.data.id}/default`, {
    method: 'PATCH',
    token: tokenA,
  });
  assert.equal(defRes.status, 200);

  const listA = await jsonReq<{
    addresses: Array<{ id: number; label: string; is_default: number }>;
  }>('/api/auth/addresses', { token: tokenA });
  assert.equal(listA.data.addresses[0].id, addr2.data.id);
  assert.equal(listA.data.addresses[0].label, 'دفتر مرکزی');
  assert.equal(listA.data.addresses[0].is_default, 1);

  // User B cannot update or delete User A's address
  const hijack = await jsonReq(`/api/auth/addresses/${addr2.data.id}`, {
    method: 'DELETE',
    token: tokenB,
  });
  assert.equal(hijack.status, 404);
});

test('3. Admin RBAC enforcement, Category CRUD with FK guard, Product & Variant CRUD + movement log', async () => {
  const loginCustomer = await jsonReq<{ token: string }>('/api/auth/login', {
    method: 'POST',
    body: { email: 'aria@example.com', password: 'NewPassword456!' },
  });
  const customerToken = loginCustomer.data.token;

  // Customer denied admin access
  const denied = await jsonReq('/api/admin/overview', { token: customerToken });
  assert.equal(denied.status, 403);

  // Wrong admin passcode denied
  const badAdmin = await jsonReq('/api/admin/login', {
    method: 'POST',
    body: { passcode: 'WRONG_PASSCODE' },
  });
  assert.equal(badAdmin.status, 401);

  // Valid admin login via env ADMIN_PASSCODE
  const adminLogin = await jsonReq<{ token: string; user: { role: string } }>('/api/admin/login', {
    method: 'POST',
    body: { passcode: 'TestAdminPass#9876' },
  });
  assert.equal(adminLogin.status, 200);
  assert.equal(adminLogin.data.user.role, 'admin');
  const adminToken = adminLogin.data.token;

  // Category CRUD + FK guard
  const catCreate = await jsonReq<{ id: string }>('/api/admin/categories', {
    method: 'POST',
    token: adminToken,
    body: {
      id: 'accessories-test',
      chapterNumber: '07',
      labelEn: 'Accessories',
      labelFa: 'اکسسوری',
      taglineEn: 'Fine leather & silk',
      descriptionEn: 'Crafted belts and silk pocket squares.',
      materialNote: 'Vegetable-tanned leather',
      sortOrder: 7,
    },
  });
  assert.equal(catCreate.status, 201);

  const prodCreate = await jsonReq<{ id: string }>('/api/admin/products', {
    method: 'POST',
    token: adminToken,
    body: {
      categoryId: 'accessories-test',
      subTypeEn: 'Dress Belt',
      subTypeFa: 'کمربند چرمی',
      nameEn: 'Atelier Calfskin Belt',
      nameFa: 'کمربند چرم طبیعی آتلیه',
      descriptionEn: 'Full-grain Italian calfskin with brushed steel buckle.',
      fabricFa: 'چرم گاوی تمام‌رخ',
      fitFa: 'تنظیم‌پذیر کلاسیک',
      priceToman: 4200000,
      isActive: true,
      isFeatured: false,
      stockNoteFa: 'نسخه محدود',
      images: [
        '/src/assets/images/gholamian_suits_studio_1796145653416.jpg',
        '/src/assets/images/gholamian_shirts_studio_1796145653780.jpg',
      ],
      variants: [
        { size: '105', colorNameFa: 'مشکی', colorHex: '#171614', stockQty: 4 },
        { size: '110', colorNameFa: 'مشکی', colorHex: '#171614', stockQty: 1 },
      ],
    },
  });
  assert.equal(prodCreate.status, 201);
  const prodId = prodCreate.data.id;

  // Deleting category while product references it must fail with 409
  const fkBlocked = await jsonReq('/api/admin/categories/accessories-test', {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(fkBlocked.status, 409);

  // Set custom focus_class directly then reorder images via PUT -> focus_class preserved!
  dbRef
    .prepare(`UPDATE product_images SET focus_class = 'object-top scale-110' WHERE product_id = ? AND url LIKE '%shirts%'`)
    .run(prodId);

  const prodUpdate = await jsonReq(`/api/admin/products/${prodId}`, {
    method: 'PUT',
    token: adminToken,
    body: {
      priceToman: 4200000,
      images: [
        '/src/assets/images/gholamian_shirts_studio_1796145653780.jpg',
        '/src/assets/images/gholamian_suits_studio_1796145653416.jpg',
      ],
    },
  });
  assert.equal(prodUpdate.status, 200);

  const detailRes = await jsonReq<{
    product: { id: string; images: Array<{ url: string; focusClass: string }>; variants: Array<{ id: number; size: string; stockQty: number }> };
  }>(`/api/products/${prodId}`);
  assert.equal(detailRes.status, 200);
  assert.equal(detailRes.data.product.images[0].focusClass, 'object-top scale-110');

  // Variant edit + deactivation
  const v1 = detailRes.data.product.variants.find((v) => v.size === '105')!;
  const varEdit = await jsonReq(`/api/admin/variants/${v1.id}`, {
    method: 'PUT',
    token: adminToken,
    body: { stockQty: 7, isActive: false },
  });
  assert.equal(varEdit.status, 200);

  // Inactive variant is hidden from public detail
  const detailAfterDeactivate = await jsonReq<{
    product: { variants: Array<{ id: number }> };
  }>(`/api/products/${prodId}`);
  assert.equal(detailAfterDeactivate.data.product.variants.some((v) => v.id === v1.id), false);

  // Inventory adjustment rejects negative stock
  const negAdjust = await jsonReq('/api/admin/inventory/adjust', {
    method: 'POST',
    token: adminToken,
    body: { variantId: v1.id, deltaQty: -50, reason: 'test_neg' },
  });
  assert.equal(negAdjust.status, 400);

  // Verify movement audit log recorded admin_variant_edit
  const mvRes = await jsonReq<{ movements: Array<{ reason: string }> }>(
    '/api/admin/inventory/movements?q=admin_variant_edit',
    { token: adminToken }
  );
  assert.equal(mvRes.status, 200);
  assert.ok(mvRes.data.movements.length >= 1);

  // Empty category cleanup (after archiving+deleting test product? order not created yet, hard delete!)
  const catTemp = await jsonReq('/api/admin/categories', {
    method: 'POST',
    token: adminToken,
    body: { id: 'temp-empty-cat', labelEn: 'Temp', labelFa: 'موقت' },
  });
  assert.equal(catTemp.status, 201);
  const catDel = await jsonReq('/api/admin/categories/temp-empty-cat', {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(catDel.status, 200);
});

test('4. Guest cart stock cap, login guest-cart merge clamping, and discount code atomic max_uses race', async () => {
  const adminLogin = await jsonReq<{ token: string }>('/api/admin/login', {
    method: 'POST',
    body: { passcode: 'TestAdminPass#9876' },
  });
  const adminToken = adminLogin.data.token;

  // Create a product with variant stock = 2
  const prodRes = await jsonReq<{ id: string }>('/api/admin/products', {
    method: 'POST',
    token: adminToken,
    body: {
      categoryId: 'suits',
      nameEn: 'Race Test Suit',
      nameFa: 'کت تست هم‌زمانی',
      priceToman: 5000000,
      variants: [{ size: '50', colorNameFa: 'سرمه‌ای', colorHex: '#1F2A38', stockQty: 2 }],
    },
  });
  assert.equal(prodRes.status, 201);

  const detail = await jsonReq<{ product: { variants: Array<{ id: number; stockQty: number }> } }>(
    `/api/products/${prodRes.data.id}`
  );
  const variantId = detail.data.product.variants[0].id;

  const guestKey = crypto.randomUUID();
  // Adding 3 exceeds stock 2 -> 400
  const overAdd = await jsonReq('/api/cart/items', {
    method: 'POST',
    guestKey,
    body: { variantId, quantity: 3 },
  });
  assert.equal(overAdd.status, 400);

  // Add 2 as guest
  const guestAdd = await jsonReq('/api/cart/items', {
    method: 'POST',
    guestKey,
    body: { variantId, quantity: 2 },
  });
  assert.equal(guestAdd.status, 200);

  // User Aria already adds 1 in her cart, then logs in with guestKey -> merged quantity clamped to 2!
  const loginA = await jsonReq<{ token: string }>('/api/auth/login', {
    method: 'POST',
    body: { email: 'aria@example.com', password: 'NewPassword456!' },
  });
  await jsonReq('/api/cart/items', {
    method: 'POST',
    token: loginA.data.token,
    body: { variantId, quantity: 1 },
  });

  const mergedLogin = await jsonReq<{ token: string }>('/api/auth/login', {
    method: 'POST',
    guestKey,
    body: { email: 'aria@example.com', password: 'NewPassword456!' },
  });
  assert.equal(mergedLogin.status, 200);

  const cartAfterMerge = await jsonReq<{ items: Array<{ variantId: number; quantity: number }> }>(
    '/api/cart',
    { token: mergedLogin.data.token }
  );
  const mergedItem = cartAfterMerge.data.items.find((i) => i.variantId === variantId);
  assert.equal(mergedItem?.quantity, 2);

  // Clean cart for next test
  if (mergedItem) {
    await jsonReq(`/api/cart/items/${(mergedItem as unknown as { cartItemId: number }).cartItemId}`, {
      method: 'DELETE',
      token: mergedLogin.data.token,
    });
  }

  // Create single-use promo code SINGLE15
  const discRes = await jsonReq('/api/admin/discounts', {
    method: 'POST',
    token: adminToken,
    body: { code: 'SINGLE15', percentOff: 15, maxUses: 1, minOrderToman: 0 },
  });
  assert.equal(discRes.status, 201);

  // Create two shoppers with separate stocked variants competing for SINGLE15
  const pPromo = await jsonReq<{ id: string }>('/api/admin/products', {
    method: 'POST',
    token: adminToken,
    body: {
      categoryId: 'shirts',
      nameEn: 'Promo Race Shirt',
      nameFa: 'پیراهن تست کد تخفیف',
      priceToman: 2000000,
      variants: [{ size: 'M', colorNameFa: 'سفید', colorHex: '#FFFFFF', stockQty: 5 }],
    },
  });
  const promoVar = (
    await jsonReq<{ product: { variants: Array<{ id: number }> } }>(`/api/products/${pPromo.data.id}`)
  ).data.product.variants[0].id;

  const g1 = crypto.randomUUID();
  const g2 = crypto.randomUUID();
  await jsonReq('/api/cart/items', { method: 'POST', guestKey: g1, body: { variantId: promoVar, quantity: 1 } });
  await jsonReq('/api/cart/items', { method: 'POST', guestKey: g2, body: { variantId: promoVar, quantity: 1 } });

  const [r1, r2] = await Promise.all([
    jsonReq('/api/checkout', {
      method: 'POST',
      guestKey: g1,
      body: {
        customerName: 'خریدار اول',
        phone: '09120000001',
        city: 'تهران',
        address: 'خیابان یک',
        paymentMethod: 'cod',
        discountCode: 'SINGLE15',
      },
    }),
    jsonReq('/api/checkout', {
      method: 'POST',
      guestKey: g2,
      body: {
        customerName: 'خریدار دوم',
        phone: '09120000002',
        city: 'تهران',
        address: 'خیابان دو',
        paymentMethod: 'cod',
        discountCode: 'SINGLE15',
      },
    }),
  ]);

  const statuses = [r1.status, r2.status].sort();
  assert.deepEqual(statuses, [201, 400]);

  const row = dbRef.prepare(`SELECT used_count FROM discount_codes WHERE code = 'SINGLE15'`).get() as {
    used_count: number;
  };
  assert.equal(row.used_count, 1);
});

test('5. Concurrent last-item stock race prevents oversell & negative inventory', async () => {
  const adminLogin = await jsonReq<{ token: string }>('/api/admin/login', {
    method: 'POST',
    body: { passcode: 'TestAdminPass#9876' },
  });
  const adminToken = adminLogin.data.token;

  const pRes = await jsonReq<{ id: string }>('/api/admin/products', {
    method: 'POST',
    token: adminToken,
    body: {
      categoryId: 'outerwear',
      nameEn: 'One-of-One Jacket',
      nameFa: 'پافر تک‌نسخه',
      priceToman: 9000000,
      variants: [{ size: 'L', colorNameFa: 'مشکی', colorHex: '#171614', stockQty: 1 }],
    },
  });
  assert.equal(pRes.status, 201);
  const vId = (
    await jsonReq<{ product: { variants: Array<{ id: number }> } }>(`/api/products/${pRes.data.id}`)
  ).data.product.variants[0].id;

  const guestA = crypto.randomUUID();
  const guestB = crypto.randomUUID();
  await jsonReq('/api/cart/items', { method: 'POST', guestKey: guestA, body: { variantId: vId, quantity: 1 } });
  await jsonReq('/api/cart/items', { method: 'POST', guestKey: guestB, body: { variantId: vId, quantity: 1 } });

  const [resA, resB] = await Promise.all([
    jsonReq('/api/checkout', {
      method: 'POST',
      guestKey: guestA,
      body: {
        customerName: 'خریدار الف',
        phone: '09127770001',
        email: 'buyerA@example.com',
        city: 'تهران',
        address: 'خیابان پالادیوم',
        paymentMethod: 'cod',
      },
    }),
    jsonReq('/api/checkout', {
      method: 'POST',
      guestKey: guestB,
      body: {
        customerName: 'خریدار ب',
        phone: '09127770002',
        email: 'buyerB@example.com',
        city: 'تهران',
        address: 'خیابان نیاوران',
        paymentMethod: 'cod',
      },
    }),
  ]);

  assert.deepEqual([resA.status, resB.status].sort(), [201, 400]);

  const vRow = dbRef.prepare(`SELECT stock_qty FROM product_variants WHERE id = ?`).get(vId) as {
    stock_qty: number;
  };
  assert.equal(vRow.stock_qty, 0);
});

test('6. Reservation TTL expiry sweep restores stock & coupon + Admin cancel/refund is idempotent', async () => {
  const adminLogin = await jsonReq<{ token: string }>('/api/admin/login', {
    method: 'POST',
    body: { passcode: 'TestAdminPass#9876' },
  });
  const adminToken = adminLogin.data.token;

  const pRes = await jsonReq<{ id: string }>('/api/admin/products', {
    method: 'POST',
    token: adminToken,
    body: {
      categoryId: 'trousers',
      nameEn: 'TTL Sweep Trouser',
      nameFa: 'شلوار رزرو زمان‌دار',
      priceToman: 4000000,
      variants: [{ size: '48', colorNameFa: 'طوسی', colorHex: '#555555', stockQty: 3 }],
    },
  });
  assert.equal(pRes.status, 201);
  const vId = (
    await jsonReq<{ product: { variants: Array<{ id: number }> } }>(`/api/products/${pRes.data.id}`)
  ).data.product.variants[0].id;

  await jsonReq('/api/admin/discounts', {
    method: 'POST',
    token: adminToken,
    body: { code: 'TTLSAVE10', percentOff: 10, maxUses: 1, minOrderToman: 0 },
  });

  zarinpalMockMode = 'ok';
  const gTtl = crypto.randomUUID();
  await jsonReq('/api/cart/items', { method: 'POST', guestKey: gTtl, body: { variantId: vId, quantity: 2 } });

  const zpInit = await jsonReq<{ mode: string; orderNumber: string }>('/api/checkout', {
    method: 'POST',
    guestKey: gTtl,
    body: {
      customerName: 'مشتری منقضی',
      phone: '09128880001',
      city: 'تهران',
      address: 'تست رزرو',
      paymentMethod: 'zarinpal',
      discountCode: 'TTLSAVE10',
    },
  });
  assert.equal(zpInit.status, 201);
  assert.equal(zpInit.data.mode, 'zarinpal_redirect');

  // Stock reserved -> 1 left, coupon used_count -> 1
  const vDuring = dbRef.prepare(`SELECT stock_qty FROM product_variants WHERE id = ?`).get(vId) as { stock_qty: number };
  assert.equal(vDuring.stock_qty, 1);

  // Backdate reserved_until to 5 minutes ago & hit /api/catalog to trigger sweep
  dbRef
    .prepare(`UPDATE orders SET reserved_until = datetime('now', '-5 minutes') WHERE order_number = ?`)
    .run(zpInit.data.orderNumber);

  await jsonReq('/api/catalog');

  const vAfterSweep = dbRef.prepare(`SELECT stock_qty FROM product_variants WHERE id = ?`).get(vId) as {
    stock_qty: number;
  };
  assert.equal(vAfterSweep.stock_qty, 3);
  const discAfterSweep = dbRef.prepare(`SELECT used_count FROM discount_codes WHERE code = 'TTLSAVE10'`).get() as {
    used_count: number;
  };
  assert.equal(discAfterSweep.used_count, 0);

  // Now create a COD order for 2 units and cancel it TWICE -> stock restored only ONCE (idempotent!)
  const gCod = crypto.randomUUID();
  await jsonReq('/api/cart/items', { method: 'POST', guestKey: gCod, body: { variantId: vId, quantity: 2 } });
  const codOrd = await jsonReq<{ orderNumber: string }>('/api/checkout', {
    method: 'POST',
    guestKey: gCod,
    body: {
      customerName: 'مشتری لغو',
      phone: '09128880002',
      email: 'cancel@example.com',
      city: 'شیراز',
      address: 'خیابان زند',
      paymentMethod: 'cod',
    },
  });
  assert.equal(codOrd.status, 201);

  const ordRow = dbRef.prepare(`SELECT id FROM orders WHERE order_number = ?`).get(codOrd.data.orderNumber) as {
    id: number;
  };

  const cancel1 = await jsonReq<{ stockRestored: boolean; restoredUnits: number }>(
    `/api/admin/orders/${ordRow.id}`,
    {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'cancelled' },
    }
  );
  assert.equal(cancel1.status, 200);
  assert.equal(cancel1.data.stockRestored, true);
  assert.equal(cancel1.data.restoredUnits, 2);

  // Second cancel / refund attempt does NOT double-restore!
  const cancel2 = await jsonReq<{ stockRestored: boolean; restoredUnits: number }>(
    `/api/admin/orders/${ordRow.id}`,
    {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'refunded' },
    }
  );
  assert.equal(cancel2.status, 200);
  assert.equal(cancel2.data.stockRestored, false);
  assert.equal(cancel2.data.restoredUnits, 0);

  const vFinal = dbRef.prepare(`SELECT stock_qty FROM product_variants WHERE id = ?`).get(vId) as {
    stock_qty: number;
  };
  assert.equal(vFinal.stock_qty, 3);
});

test('7. Zarinpal gateway verification, duplicate verify guard, guest cart clearing, and gateway outage rollback', async () => {
  const adminLogin = await jsonReq<{ token: string }>('/api/admin/login', {
    method: 'POST',
    body: { passcode: 'TestAdminPass#9876' },
  });
  const adminToken = adminLogin.data.token;

  const pRes = await jsonReq<{ id: string }>('/api/admin/products', {
    method: 'POST',
    token: adminToken,
    body: {
      categoryId: 'accessories',
      nameEn: 'Zarinpal Scent',
      nameFa: 'عطر تست زرین‌پال',
      priceToman: 3500000,
      variants: [{ size: '100ml', colorNameFa: 'مشکی', colorHex: '#171614', stockQty: 4 }],
    },
  });
  assert.equal(pRes.status, 201);
  const vId = (
    await jsonReq<{ product: { variants: Array<{ id: number }> } }>(`/api/products/${pRes.data.id}`)
  ).data.product.variants[0].id;

  const guestZ = crypto.randomUUID();
  await jsonReq('/api/cart/items', { method: 'POST', guestKey: guestZ, body: { variantId: vId, quantity: 1 } });

  // 7A: Gateway outage during request rolls back reservation immediately
  zarinpalMockMode = 'fail_request';
  const failedInit = await jsonReq('/api/checkout', {
    method: 'POST',
    guestKey: guestZ,
    body: {
      customerName: 'تست خطای درگاه',
      phone: '09129990001',
      city: 'تهران',
      address: 'خیابان ولیعصر',
      paymentMethod: 'zarinpal',
    },
  });
  assert.equal(failedInit.status, 502);
  const stockAfterOutage = dbRef.prepare(`SELECT stock_qty FROM product_variants WHERE id = ?`).get(vId) as {
    stock_qty: number;
  };
  assert.equal(stockAfterOutage.stock_qty, 4);

  // 7B: Successful gateway init + OK verification
  zarinpalMockMode = 'ok';
  const okInit = await jsonReq<{ mode: string; authority: string; orderNumber: string }>(
    '/api/checkout',
    {
      method: 'POST',
      guestKey: guestZ,
      body: {
        customerName: 'خریدار زرین‌پال',
        phone: '09129990002',
        email: 'zp@example.com',
        city: 'تهران',
        address: 'خیابان الهیه',
        paymentMethod: 'zarinpal',
      },
    }
  );
  assert.equal(okInit.status, 201);
  assert.equal(okInit.data.mode, 'zarinpal_redirect');
  assert.ok(okInit.data.authority);

  const verify1 = await jsonReq<{ ok: boolean; alreadyVerified: boolean; refId: string }>(
    '/api/payments/zarinpal/verify',
    {
      method: 'POST',
      body: { authority: okInit.data.authority, status: 'OK' },
    }
  );
  assert.equal(verify1.status, 200);
  assert.equal(verify1.data.ok, true);
  assert.equal(verify1.data.alreadyVerified, false);
  assert.equal(verify1.data.refId, '987654321');

  // Guest cart must be cleared now!
  const guestCartAfter = await jsonReq<{ items: unknown[] }>('/api/cart', { guestKey: guestZ });
  assert.equal(guestCartAfter.data.items.length, 0);

  // Duplicate verify callback is idempotent
  const verify2 = await jsonReq<{ ok: boolean; alreadyVerified: boolean }>(
    '/api/payments/zarinpal/verify',
    {
      method: 'POST',
      body: { authority: okInit.data.authority, status: 'OK' },
    }
  );
  assert.equal(verify2.status, 200);
  assert.equal(verify2.data.alreadyVerified, true);

  const stockAfterVerify = dbRef.prepare(`SELECT stock_qty FROM product_variants WHERE id = ?`).get(vId) as {
    stock_qty: number;
  };
  assert.equal(stockAfterVerify.stock_qty, 3);

  // 7C: Payment Ledger & Customers endpoints reflect activity
  const paymentsRes = await jsonReq<{ payments: Array<{ authority: string; ref_id: string; status: string }> }>(
    `/api/admin/payments?q=${encodeURIComponent(okInit.data.authority)}`,
    { token: adminToken }
  );
  assert.equal(paymentsRes.status, 200);
  assert.equal(paymentsRes.data.payments[0]?.status, 'verified');
  assert.equal(paymentsRes.data.payments[0]?.ref_id, '987654321');

  const customersRes = await jsonReq<{ customers: Array<{ id: number; email: string }> }>(
    '/api/admin/customers?q=aria',
    { token: adminToken }
  );
  assert.equal(customersRes.status, 200);
  assert.ok(customersRes.data.customers.some((c) => c.email === 'aria@example.com'));
});

test('8. Password recovery lockout (5 wrong attempts), reset, system health, and valid SQLite backup download', async () => {
  const recoverReq = await jsonReq<{ ok: boolean; emailProviderConfigured: boolean }>(
    '/api/auth/recover-request',
    {
      method: 'POST',
      body: { email: 'behrad@example.com' },
    }
  );
  assert.equal(recoverReq.status, 200);
  assert.equal(recoverReq.data.emailProviderConfigured, false);

  // Replace latest code_hash with known test code '654321' to deterministically verify lockout & reset
  const userRow = dbRef.prepare(`SELECT id FROM users WHERE email = 'behrad@example.com'`).get() as {
    id: number;
  };
  const knownHash = crypto.createHash('sha256').update('654321').digest('hex');
  dbRef
    .prepare(`UPDATE password_resets SET code_hash = ?, attempts = 0, used = 0 WHERE user_id = ?`)
    .run(knownHash, userRow.id);

  // Submit 5 bad codes -> 5th invalidates the token even if correct code is later sent!
  for (let i = 0; i < 5; i += 1) {
    const badAttempt = await jsonReq('/api/auth/recover-confirm', {
      method: 'POST',
      body: { email: 'behrad@example.com', code: '000000', newPassword: 'RecoveredPassword!' },
    });
    assert.equal(badAttempt.status, 400);
  }
  const lockedOut = await jsonReq('/api/auth/recover-confirm', {
    method: 'POST',
    body: { email: 'behrad@example.com', code: '654321', newPassword: 'RecoveredPassword!' },
  });
  assert.equal(lockedOut.status, 400);

  // Issue fresh code & succeed
  await jsonReq('/api/auth/recover-request', {
    method: 'POST',
    body: { email: 'behrad@example.com' },
  });
  dbRef
    .prepare(
      `UPDATE password_resets SET code_hash = ?, attempts = 0, used = 0
       WHERE id = (SELECT id FROM password_resets WHERE user_id = ? ORDER BY id DESC LIMIT 1)`
    )
    .run(knownHash, userRow.id);

  const confirmOk = await jsonReq('/api/auth/recover-confirm', {
    method: 'POST',
    body: { email: 'behrad@example.com', code: '654321', newPassword: 'RecoveredPassword9!' },
  });
  assert.equal(confirmOk.status, 200);

  const loginNew = await jsonReq('/api/auth/login', {
    method: 'POST',
    body: { email: 'behrad@example.com', password: 'RecoveredPassword9!' },
  });
  assert.equal(loginNew.status, 200);

  // Admin system health & SQLite backup
  const adminLogin = await jsonReq<{ token: string }>('/api/admin/login', {
    method: 'POST',
    body: { passcode: 'TestAdminPass#9876' },
  });
  const adminToken = adminLogin.data.token;

  const health = await jsonReq<{
    db: { dbPath: string; dbSizeBytes: number; isEphemeralWarning: boolean };
    env: { sessionSecretConfigured: boolean; adminPasscodeConfigured: boolean; zarinpalConfigured: boolean };
  }>('/api/admin/system/health', { token: adminToken });
  assert.equal(health.status, 200);
  assert.equal(health.data.env.sessionSecretConfigured, true);
  assert.equal(health.data.env.adminPasscodeConfigured, true);
  assert.equal(health.data.env.zarinpalConfigured, true);
  assert.ok(health.data.db.dbSizeBytes > 0);

  const backupRes = await originalFetch(`${baseUrl}/api/admin/system/backup`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(backupRes.status, 200);
  const buf = Buffer.from(await backupRes.arrayBuffer());
  assert.ok(buf.byteLength > 1024);
  assert.equal(buf.subarray(0, 15).toString('utf8'), 'SQLite format 3');
});
