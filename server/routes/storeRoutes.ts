import crypto from 'node:crypto';
import { Router } from 'express';
import {
  attachAuthContext,
  type AuthedRequest,
  buildSafeCallbackBaseUrl,
  createRateLimiter,
} from '../auth.ts';
import { db, runInTransaction } from '../db.ts';
import { getCleanEnv, getZarinpalEnv, isValidHttpsWebhookUrl } from '../env.ts';
import {
  FREE_SHIPPING_THRESHOLD,
  getCategoriesFromDb,
  getDetailedCart,
  getOrCreateCartId,
  getProductByIdFromDb,
  getProductsFromDb,
  getShopProductsFromDb,
  getStoreContactInfoFromDb,
  releaseOrderInventoryInCurrentTx,
  RESERVATION_TTL_MINUTES,
  sanitizePlainText,
  type ShopSortOption,
  STANDARD_SHIPPING_COST,
  sweepExpiredReservations,
  sweepExpiredReservationsInCurrentTx,
  validateDiscountCodeServer,
} from '../storeService.ts';

const contactRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxAttempts: 6,
  errorMessage: 'تعداد پیام‌های ارسالی بیش از حد مجاز است. لطفاً دقایقی دیگر تلاش کنید.',
});

const checkoutRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxAttempts: 25,
  errorMessage: 'تعداد درخواست‌های ثبت سفارش بیش از حد مجاز است. لطفاً دقایقی دیگر تلاش کنید.',
});

const discountRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxAttempts: 40,
  errorMessage: 'تعداد بررسی کد تخفیف بیش از حد مجاز است.',
});

const verifyRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxAttempts: 40,
  errorMessage: 'تعداد درخواست‌های تایید پرداخت بیش از حد مجاز است.',
});

export const storeRouter = Router();
storeRouter.use(attachAuthContext);

storeRouter.get('/catalog', (_req, res) => {
  sweepExpiredReservations();
  const categories = getCategoriesFromDb();
  const products = getProductsFromDb(false);
  res.json({ categories, products });
});

storeRouter.get('/products/:id', (req, res) => {
  sweepExpiredReservations();
  const cleanId = sanitizePlainText(req.params.id, 80);
  if (!cleanId) {
    res.status(400).json({ error: 'شناسه محصول معتبر نیست.' });
    return;
  }
  const { product, category } = getProductByIdFromDb(cleanId);
  if (!product) {
    res.status(404).json({ error: 'محصول مورد نظر یافت نشد.' });
    return;
  }
  res.json({ product, category });
});

storeRouter.get('/shop/products', (req, res) => {
  sweepExpiredReservations();
  const allowedSorts = new Set<ShopSortOption>(['featured', 'price-asc', 'price-desc', 'newest']);
  const rawSort = typeof req.query.sort === 'string' ? req.query.sort.trim() : 'featured';
  const sort: ShopSortOption = allowedSorts.has(rawSort as ShopSortOption)
    ? (rawSort as ShopSortOption)
    : 'featured';

  const rawMin = typeof req.query.minPrice === 'string' ? Number(req.query.minPrice) : NaN;
  const rawMax = typeof req.query.maxPrice === 'string' ? Number(req.query.maxPrice) : NaN;
  const rawPage = typeof req.query.page === 'string' ? Number(req.query.page) : 1;
  const rawLimit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 9;

  const result = getShopProductsFromDb({
    q: typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : '',
    category: typeof req.query.category === 'string' ? req.query.category.slice(0, 64) : 'all',
    minPrice: Number.isFinite(rawMin) && rawMin > 0 ? Math.round(rawMin) : null,
    maxPrice: Number.isFinite(rawMax) && rawMax > 0 ? Math.round(rawMax) : null,
    inStockOnly: req.query.inStock === 'true' || req.query.inStock === '1',
    featuredOnly: req.query.featured === 'true' || req.query.featured === '1',
    sort,
    page: Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1,
    limit: Number.isFinite(rawLimit) && rawLimit > 0 ? Math.floor(rawLimit) : 9,
  });

  res.json(result);
});

storeRouter.get('/contact/info', (_req, res) => {
  res.json({ contactInfo: getStoreContactInfoFromDb() });
});

storeRouter.post('/contact', contactRateLimiter, (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;

  if (typeof body.website === 'string' && body.website.trim().length > 0) {
    res.status(201).json({
      ok: true,
      message: 'پیام شما دریافت شد.',
    });
    return;
  }

  const fullName = sanitizePlainText(body.fullName, 120);
  const email = sanitizePlainText(body.email, 160).toLowerCase();
  const phone = sanitizePlainText(body.phone, 32);
  const subject = sanitizePlainText(body.subject, 180);
  const message = sanitizePlainText(body.message, 4000);

  if (fullName.length < 2) {
    res.status(400).json({ error: 'لطفاً نام و نام خانوادگی معتبر وارد کنید (حداقل ۲ کاراکتر).' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'لطفاً یک نشانی ایمیل معتبر وارد کنید.' });
    return;
  }
  if (phone && !/^[0-9+\-\s()]{5,32}$/.test(phone)) {
    res.status(400).json({ error: 'فرمت شماره تماس معتبر نیست.' });
    return;
  }
  if (subject.length < 2) {
    res.status(400).json({ error: 'لطفاً موضوع پیام را وارد کنید.' });
    return;
  }
  if (message.length < 5) {
    res.status(400).json({ error: 'متن پیام باید حداقل ۵ کاراکتر باشد.' });
    return;
  }

  const clientIp = req.ip || req.socket.remoteAddress || '';
  const ipHash = clientIp
    ? crypto.createHash('sha256').update(clientIp).digest('hex').slice(0, 16)
    : '';

  const insertRes = db
    .prepare(
      `INSERT INTO contact_messages (full_name, email, phone, subject, message, status, is_read, sender_ip_hash)
       VALUES (?, ?, ?, ?, ?, 'new', 0, ?)`
    )
    .run(fullName, email, phone, subject, message, ipHash);

  const safeWebhook = isValidHttpsWebhookUrl(getCleanEnv('CONTACT_WEBHOOK_URL'));
  if (safeWebhook) {
    void fetch(safeWebhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: Number(insertRes.lastInsertRowid),
        fullName,
        email,
        phone,
        subject,
        createdAt: new Date().toISOString(),
      }),
    }).catch(() => {});
  }

  res.status(201).json({
    ok: true,
    id: Number(insertRes.lastInsertRowid),
    message: 'پیام شما با موفقیت ثبت شد. تیم پشتیبانی غلامیان در اسرع وقت پاسخگو خواهد بود.',
  });
});

storeRouter.get('/cart', (req: AuthedRequest, res) => {
  sweepExpiredReservations();
  const cartId = getOrCreateCartId(req.authUser?.id, req.guestKey);
  const cart = getDetailedCart(cartId);
  res.json(cart);
});

storeRouter.post('/cart/items', (req: AuthedRequest, res) => {
  sweepExpiredReservations();
  const { variantId, quantity = 1 } = req.body ?? {};
  const parsedVariantId = Number(variantId);
  const parsedQty = Math.max(1, Math.min(20, Math.floor(Number(quantity) || 1)));

  if (!Number.isInteger(parsedVariantId) || parsedVariantId <= 0) {
    res.status(400).json({ error: 'تنوع محصول معتبر نیست.' });
    return;
  }

  const variant = db
    .prepare(
      `SELECT v.id, v.product_id, v.stock_qty, v.is_active, p.is_active as p_active, p.is_archived as p_archived
       FROM product_variants v
       JOIN products p ON p.id = v.product_id
       WHERE v.id = ?`
    )
    .get(parsedVariantId) as
    | {
        id: number;
        product_id: string;
        stock_qty: number;
        is_active: number;
        p_active: number;
        p_archived: number;
      }
    | undefined;

  if (!variant || variant.is_active !== 1 || variant.p_active !== 1 || variant.p_archived !== 0) {
    res.status(404).json({ error: 'این محصول در حال حاضر قابل خرید نیست.' });
    return;
  }

  const cartId = getOrCreateCartId(req.authUser?.id, req.guestKey);
  if (!cartId) {
    res.status(400).json({ error: 'شناسه سبد خرید ارسال نشده است.' });
    return;
  }

  const existing = db
    .prepare(`SELECT id, quantity FROM cart_items WHERE cart_id = ? AND variant_id = ?`)
    .get(cartId, parsedVariantId) as { id: number; quantity: number } | undefined;

  const targetQty = (existing?.quantity ?? 0) + parsedQty;
  if (variant.stock_qty < targetQty) {
    res.status(400).json({
      error: `موجودی انبار کافی نیست (حداکثر موجودی: ${variant.stock_qty} عدد).`,
    });
    return;
  }
  if (targetQty > 20) {
    res.status(400).json({
      error: 'حداکثر تعداد مجاز از هر تنوع در سبد خرید ۲۰ عدد است.',
    });
    return;
  }

  if (existing) {
    db.prepare(`UPDATE cart_items SET quantity = ? WHERE id = ?`).run(
      targetQty,
      existing.id
    );
  } else {
    db.prepare(
      `INSERT INTO cart_items (cart_id, product_id, variant_id, quantity) VALUES (?, ?, ?, ?)`
    ).run(cartId, variant.product_id, parsedVariantId, targetQty);
  }

  db.prepare(`UPDATE carts SET updated_at = datetime('now') WHERE id = ?`).run(cartId);
  res.json(getDetailedCart(cartId));
});

storeRouter.patch('/cart/items/:cartItemId', (req: AuthedRequest, res) => {
  sweepExpiredReservations();
  const cartId = getOrCreateCartId(req.authUser?.id, req.guestKey);
  if (!cartId) {
    res.status(400).json({ error: 'سبد خرید یافت نشد.' });
    return;
  }
  const cartItemId = Number(req.params.cartItemId);
  if (!Number.isInteger(cartItemId) || cartItemId <= 0) {
    res.status(400).json({ error: 'شناسه آیتم سبد خرید معتبر نیست.' });
    return;
  }
  const nextQuantity = Number(req.body?.quantity);

  const row = db
    .prepare(
      `SELECT ci.id, ci.variant_id, v.stock_qty
       FROM cart_items ci
       JOIN product_variants v ON v.id = ci.variant_id
       WHERE ci.id = ? AND ci.cart_id = ?`
    )
    .get(cartItemId, cartId) as
    | { id: number; variant_id: number; stock_qty: number }
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'آیتم در سبد خرید یافت نشد.' });
    return;
  }

  if (!Number.isFinite(nextQuantity) || nextQuantity <= 0) {
    db.prepare(`DELETE FROM cart_items WHERE id = ?`).run(cartItemId);
  } else {
    const cleanQty = Math.min(20, Math.floor(nextQuantity));
    if (cleanQty > row.stock_qty) {
      res.status(400).json({
        error: `حداکثر موجودی این سایز و رنگ ${row.stock_qty} عدد است.`,
      });
      return;
    }
    db.prepare(`UPDATE cart_items SET quantity = ? WHERE id = ?`).run(cleanQty, cartItemId);
  }

  res.json(getDetailedCart(cartId));
});

storeRouter.delete('/cart/items/:cartItemId', (req: AuthedRequest, res) => {
  const cartId = getOrCreateCartId(req.authUser?.id, req.guestKey);
  if (!cartId) {
    res.status(400).json({ error: 'سبد خرید یافت نشد.' });
    return;
  }
  const cartItemId = Number(req.params.cartItemId);
  if (!Number.isInteger(cartItemId) || cartItemId <= 0) {
    res.status(400).json({ error: 'شناسه آیتم سبد خرید معتبر نیست.' });
    return;
  }
  db.prepare(`DELETE FROM cart_items WHERE id = ? AND cart_id = ?`).run(
    cartItemId,
    cartId
  );
  res.json(getDetailedCart(cartId));
});

storeRouter.post('/discounts/validate', discountRateLimiter, (req: AuthedRequest, res) => {
  const { code } = req.body ?? {};
  const cartId = getOrCreateCartId(req.authUser?.id, req.guestKey);
  const cart = getDetailedCart(cartId);
  const validation = validateDiscountCodeServer(
    typeof code === 'string' ? code : '',
    cart.subtotalToman
  );
  res.json(validation);
});

storeRouter.get('/payments/zarinpal/status', (_req, res) => {
  const cfg = getZarinpalEnv();
  res.json({
    configured: cfg.configured,
    sandbox: cfg.sandbox,
  });
});

storeRouter.post('/checkout', checkoutRateLimiter, async (req: AuthedRequest, res) => {
  const {
    customerName,
    phone,
    email,
    province,
    city,
    address,
    postalCode,
    discountCode,
    paymentMethod,
  } = req.body ?? {};

  const cleanName = sanitizePlainText(customerName, 120);
  const cleanPhone = sanitizePlainText(phone, 32);
  const cleanEmail = sanitizePlainText(email, 160).toLowerCase();
  const cleanProvince = sanitizePlainText(province, 60) || 'تهران';
  const cleanCity = sanitizePlainText(city, 80);
  const cleanAddress = sanitizePlainText(address, 400);
  const cleanPostal = sanitizePlainText(postalCode, 20);

  if (!cleanName || !cleanPhone || !cleanCity || !cleanAddress) {
    res.status(400).json({ error: 'اطلاعات گیرنده، موبایل، شهر و نشانی را با طول معتبر وارد کنید.' });
    return;
  }
  if (!/^[0-9+\-\s()]{7,32}$/.test(cleanPhone)) {
    res.status(400).json({ error: 'شماره تماس معتبر نیست.' });
    return;
  }
  if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    res.status(400).json({ error: 'فرمت ایمیل وارد شده معتبر نیست.' });
    return;
  }

  const cartId = getOrCreateCartId(req.authUser?.id, req.guestKey);
  if (!cartId) {
    res.status(400).json({ error: 'سبد خرید شما یافت نشد.' });
    return;
  }

  const method = paymentMethod === 'cod' ? 'cod' : 'zarinpal';
  const zp = getZarinpalEnv();
  const orderNumber = `GH-${crypto.randomInt(100000, 999999)}`;

  try {
    const orderCreated = runInTransaction(() => {
      // Sweep expired reservations first so released stock is immediately available
      sweepExpiredReservationsInCurrentTx();

      const cart = getDetailedCart(cartId);
      if (cart.items.length === 0) {
        throw new Error('سبد خرید شما خالی است.');
      }

      let subtotal = 0;
      const verifiedItems: Array<{
        productId: string;
        variantId: number;
        nameFa: string;
        size: string;
        colorNameFa: string;
        unitPriceToman: number;
        quantity: number;
        lineTotalToman: number;
        currentStock: number;
      }> = [];

      for (const ci of cart.items) {
        const fresh = db
          .prepare(
            `SELECT p.id, p.name_fa, p.price_toman, p.discount_price_toman, p.is_active, p.is_archived,
                    v.id as variant_id, v.size, v.color_name_fa, v.stock_qty, v.is_active as v_active
             FROM product_variants v
             JOIN products p ON p.id = v.product_id
             WHERE v.id = ?`
          )
          .get(ci.variantId) as
          | {
              id: string;
              name_fa: string;
              price_toman: number;
              discount_price_toman: number | null;
              is_active: number;
              is_archived: number;
              variant_id: number;
              size: string;
              color_name_fa: string;
              stock_qty: number;
              v_active: number;
            }
          | undefined;

        if (!fresh || fresh.is_active !== 1 || fresh.is_archived !== 0 || fresh.v_active !== 1) {
          throw new Error(`محصول «${ci.nameFa}» در حال حاضر غیرفعال است.`);
        }
        if (fresh.stock_qty < ci.quantity) {
          throw new Error(
            `موجودی «${fresh.name_fa}» (${fresh.size} - ${fresh.color_name_fa}) کافی نیست. موجودی فعلی: ${fresh.stock_qty}`
          );
        }

        const unitPrice =
          fresh.discount_price_toman !== null &&
          fresh.discount_price_toman > 0 &&
          fresh.discount_price_toman < fresh.price_toman
            ? fresh.discount_price_toman
            : fresh.price_toman;
        const lineTotal = unitPrice * ci.quantity;
        subtotal += lineTotal;

        verifiedItems.push({
          productId: fresh.id,
          variantId: fresh.variant_id,
          nameFa: fresh.name_fa,
          size: fresh.size,
          colorNameFa: fresh.color_name_fa,
          unitPriceToman: unitPrice,
          quantity: ci.quantity,
          lineTotalToman: lineTotal,
          currentStock: fresh.stock_qty,
        });
      }

      // Atomic, concurrency-safe coupon claim
      let appliedCode = '';
      let discountToman = 0;
      if (typeof discountCode === 'string' && discountCode.trim()) {
        const discountRes = validateDiscountCodeServer(discountCode, subtotal);
        if (!discountRes.valid || !discountRes.code) {
          throw new Error(discountRes.messageFa || 'کد تخفیف معتبر نیست.');
        }
        const claimRes = db
          .prepare(
            `UPDATE discount_codes
             SET used_count = used_count + 1
             WHERE code = ? AND is_active = 1 AND used_count < max_uses`
          )
          .run(discountRes.code);
        if (claimRes.changes === 0) {
          throw new Error('ظرفیت استفاده از این کد تخفیف تکمیل شده است.');
        }
        appliedCode = discountRes.code;
        discountToman = discountRes.discountToman;
      }

      const afterDiscount = Math.max(0, subtotal - discountToman);
      const shippingToman =
        afterDiscount >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_COST;
      const totalToman = afterDiscount + shippingToman;

      const reservedUntilSql =
        method === 'zarinpal'
          ? new Date(Date.now() + RESERVATION_TTL_MINUTES * 60 * 1000)
              .toISOString()
              .replace('T', ' ')
              .slice(0, 19)
          : null;

      const orderRes = db
        .prepare(
          `INSERT INTO orders (
             order_number, user_id, guest_key, customer_name, customer_phone, customer_email,
             shipping_province, shipping_city, shipping_address, postal_code,
             subtotal_toman, discount_toman, shipping_toman, total_toman,
             discount_code, status, payment_status, payment_method,
             stock_reserved, stock_restored, reserved_until
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'pending', ?, 1, 0, ?)`
        )
        .run(
          orderNumber,
          req.authUser?.id ?? null,
          req.authUser ? '' : req.guestKey || '',
          cleanName,
          cleanPhone,
          cleanEmail || req.authUser?.email || '',
          cleanProvince,
          cleanCity,
          cleanAddress,
          cleanPostal,
          subtotal,
          discountToman,
          shippingToman,
          totalToman,
          appliedCode,
          method,
          reservedUntilSql
        );

      const orderId = Number(orderRes.lastInsertRowid);
      const insertItem = db.prepare(
        `INSERT INTO order_items (
           order_id, product_id, variant_id, product_name_fa, size, color_name_fa,
           unit_price_toman, quantity, line_total_toman
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      for (const item of verifiedItems) {
        insertItem.run(
          orderId,
          item.productId,
          item.variantId,
          item.nameFa,
          item.size,
          item.colorNameFa,
          item.unitPriceToman,
          item.quantity,
          item.lineTotalToman
        );

        // Atomic stock deduction/reservation preventing concurrent oversell
        const deductRes = db
          .prepare(
            `UPDATE product_variants SET stock_qty = stock_qty - ? WHERE id = ? AND stock_qty >= ?`
          )
          .run(item.quantity, item.variantId, item.quantity);

        if (deductRes.changes === 0) {
          throw new Error(
            `موجودی «${item.nameFa}» (${item.size} - ${item.colorNameFa}) هم‌اکنون کافی نیست.`
          );
        }

        const updatedStock = item.currentStock - item.quantity;
        db.prepare(
          `INSERT INTO inventory_movements (
             variant_id, product_id, delta_qty, previous_qty, new_qty, reason, reference_id, actor_user_id
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          item.variantId,
          item.productId,
          -item.quantity,
          item.currentStock,
          updatedStock,
          method === 'cod' ? 'cod_order' : 'online_reservation',
          orderNumber,
          req.authUser?.id ?? null
        );
      }

      db.prepare(
        `INSERT INTO order_status_history (order_id, status, note_fa, changed_by)
         VALUES (?, 'pending', ?, ?)`
      ).run(
        orderId,
        method === 'cod'
          ? 'سفارش با روش پرداخت در محل ثبت و موجودی رزرو شد'
          : `سفارش ایجاد شد و موجودی به مدت ${RESERVATION_TTL_MINUTES} دقیقه برای پرداخت آنلاین زرین‌پال رزرو گردید`,
        req.authUser?.id ?? null
      );

      // Clear cart immediately for COD or unconfigured gateway fallback; for live Zarinpal keep cart until verify (or clear on verify)
      if (method === 'cod' || !zp.configured) {
        db.prepare(`DELETE FROM cart_items WHERE cart_id = ?`).run(cartId);
      }

      return {
        orderId,
        orderNumber,
        totalToman,
        itemCount: verifiedItems.reduce((s, i) => s + i.quantity, 0),
        appliedCode,
        customerEmail: cleanEmail || req.authUser?.email || '',
      };
    });

    if (method === 'cod') {
      res.status(201).json({
        mode: 'cod',
        orderNumber: orderCreated.orderNumber,
        totalToman: orderCreated.totalToman,
        itemCount: orderCreated.itemCount,
        paymentGatewayConfigured: zp.configured,
      });
      return;
    }

    if (!zp.configured) {
      db.prepare(
        `INSERT INTO payments (order_id, gateway, amount_toman, status, raw_message)
         VALUES (?, 'zarinpal', ?, 'pending', 'ZARINPAL_MERCHANT_ID not configured')`
      ).run(orderCreated.orderId, orderCreated.totalToman);

      res.status(201).json({
        mode: 'zarinpal_unconfigured',
        paymentGatewayConfigured: false,
        orderNumber: orderCreated.orderNumber,
        totalToman: orderCreated.totalToman,
        itemCount: orderCreated.itemCount,
        messageFa:
          'سفارش شما با وضعیت «در انتظار پرداخت» ثبت شد، اما شناسه پذیرنده زرین‌پال (ZARINPAL_MERCHANT_ID) در سرور پیکربندی نشده است.',
      });
      return;
    }

    const appBase = buildSafeCallbackBaseUrl(req);
    let zpRes: globalThis.Response;
    let zpJson: {
      data?: { code?: number; authority?: string; message?: string };
      errors?: unknown;
    } = {};

    try {
      zpRes = await fetch(zp.requestUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          merchant_id: zp.merchantId,
          amount: orderCreated.totalToman,
          currency: 'IRT',
          callback_url: `${appBase}/payment/callback`,
          description: `پرداخت سفارش شماره ${orderCreated.orderNumber} - فروشگاه غلامیان`,
          metadata: {
            mobile: cleanPhone,
            email: orderCreated.customerEmail || undefined,
            order_id: orderCreated.orderNumber,
          },
        }),
      });
      zpJson = (await zpRes.json()) as typeof zpJson;
    } catch {
      zpRes = { ok: false } as globalThis.Response;
    }

    if (!zpRes.ok || zpJson?.data?.code !== 100 || !zpJson.data?.authority) {
      // Gateway failed before payment could start -> immediately release stock reservation & coupon
      runInTransaction(() => {
        releaseOrderInventoryInCurrentTx({
          orderId: orderCreated.orderId,
          reason: 'gateway_request_failed',
          actorUserId: req.authUser?.id ?? null,
        });
        db.prepare(
          `UPDATE orders SET status = 'cancelled', payment_status = 'failed', updated_at = datetime('now') WHERE id = ?`
        ).run(orderCreated.orderId);
        db.prepare(
          `INSERT INTO payments (order_id, gateway, amount_toman, status, raw_message)
           VALUES (?, 'zarinpal', ?, 'failed', ?)`
        ).run(
          orderCreated.orderId,
          orderCreated.totalToman,
          JSON.stringify(zpJson?.errors || zpJson?.data || 'Gateway request failed').slice(0, 500)
        );
        db.prepare(
          `INSERT INTO order_status_history (order_id, status, note_fa)
           VALUES (?, 'cancelled', 'درخواست اتصال به درگاه زرین‌پال ناموفق بود و موجودی آزاد شد')`
        ).run(orderCreated.orderId);
      });

      res.status(502).json({
        error: 'ارتباط با درگاه پرداخت زرین‌پال برقرار نشد. موجودی به انبار بازگردانده شد.',
        orderNumber: orderCreated.orderNumber,
      });
      return;
    }

    const authority = zpJson.data.authority;
    db.prepare(
      `INSERT INTO payments (order_id, gateway, amount_toman, authority, status, raw_message)
       VALUES (?, 'zarinpal', ?, ?, 'pending', 'redirected')`
    ).run(orderCreated.orderId, orderCreated.totalToman, authority);

    res.status(201).json({
      mode: 'zarinpal_redirect',
      paymentGatewayConfigured: true,
      orderNumber: orderCreated.orderNumber,
      totalToman: orderCreated.totalToman,
      authority,
      redirectUrl: `${zp.startPayPrefix}${authority}`,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'خطا در ثبت سفارش.';
    res.status(400).json({ error: msg });
  }
});

// Server-side Zarinpal Verification Callback (Idempotent, Concurrency-Safe & Reservation-Aware)
storeRouter.post('/payments/zarinpal/verify', verifyRateLimiter, async (req: AuthedRequest, res) => {
  const { authority, status } = req.body ?? {};
  if (typeof authority !== 'string' || !authority.trim() || authority.trim().length > 128) {
    res.status(400).json({ error: 'کد پیگیری درگاه (Authority) معتبر نیست.' });
    return;
  }

  const cleanAuthority = authority.trim();
  const paymentRow = db
    .prepare(
      `SELECT p.*, o.order_number, o.user_id, o.guest_key, o.discount_code,
              o.stock_reserved, o.stock_restored
       FROM payments p
       JOIN orders o ON o.id = p.order_id
       WHERE p.authority = ?`
    )
    .get(cleanAuthority) as
    | {
        id: number;
        order_id: number;
        amount_toman: number;
        authority: string;
        ref_id: string;
        status: string;
        order_number: string;
        user_id: number | null;
        guest_key: string;
        discount_code: string;
        stock_reserved: number;
        stock_restored: number;
      }
    | undefined;

  if (!paymentRow) {
    res.status(404).json({ error: 'تراکنش مربوطه در سیستم یافت نشد.' });
    return;
  }

  // Idempotent guard: prevent duplicate verification and duplicate stock deduction
  if (paymentRow.status === 'verified') {
    res.json({
      ok: true,
      alreadyVerified: true,
      orderNumber: paymentRow.order_number,
      refId: paymentRow.ref_id,
      amountToman: paymentRow.amount_toman,
    });
    return;
  }

  if (status !== 'OK') {
    runInTransaction(() => {
      const latest = db
        .prepare(`SELECT status FROM payments WHERE id = ?`)
        .get(paymentRow.id) as { status: string };
      if (latest.status === 'verified') return;

      releaseOrderInventoryInCurrentTx({
        orderId: paymentRow.order_id,
        reason: 'payment_cancelled',
      });

      db.prepare(
        `UPDATE payments SET status = 'cancelled', raw_message = ? WHERE id = ? AND status != 'verified'`
      ).run(`Gateway status: ${String(status || 'NOK').slice(0, 80)}`, paymentRow.id);
      db.prepare(
        `UPDATE orders SET status = 'cancelled', payment_status = 'failed', updated_at = datetime('now')
         WHERE id = ? AND payment_status != 'paid'`
      ).run(paymentRow.order_id);
      db.prepare(
        `INSERT INTO order_status_history (order_id, status, note_fa)
         VALUES (?, 'cancelled', 'پرداخت توسط کاربر لغو شد یا ناموفق بود و موجودی رزرو شده آزاد گردید')`
      ).run(paymentRow.order_id);
    });

    res.status(400).json({
      ok: false,
      orderNumber: paymentRow.order_number,
      error: 'پرداخت لغو شد یا توسط درگاه بانکی تایید نگردید.',
    });
    return;
  }

  const zp = getZarinpalEnv();
  if (!zp.configured) {
    res.status(503).json({
      ok: false,
      error: 'تنظیمات درگاه زرین‌پال در سرور موجود نیست.',
    });
    return;
  }

  try {
    const verifyRes = await fetch(zp.verifyUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        merchant_id: zp.merchantId,
        amount: paymentRow.amount_toman,
        authority: cleanAuthority,
      }),
    });

    const verifyJson = (await verifyRes.json()) as {
      data?: { code?: number; ref_id?: number | string; card_pan?: string; message?: string };
      errors?: unknown;
    };

    const code = verifyJson?.data?.code;
    if (code !== 100 && code !== 101) {
      runInTransaction(() => {
        const latest = db
          .prepare(`SELECT status FROM payments WHERE id = ?`)
          .get(paymentRow.id) as { status: string };
        if (latest.status === 'verified') return;

        releaseOrderInventoryInCurrentTx({
          orderId: paymentRow.order_id,
          reason: 'payment_verify_failed',
        });
        db.prepare(
          `UPDATE payments SET status = 'failed', raw_message = ? WHERE id = ? AND status != 'verified'`
        ).run(JSON.stringify(verifyJson).slice(0, 500), paymentRow.id);
        db.prepare(
          `UPDATE orders SET status = 'cancelled', payment_status = 'failed', updated_at = datetime('now')
           WHERE id = ? AND payment_status != 'paid'`
        ).run(paymentRow.order_id);
        db.prepare(
          `INSERT INTO order_status_history (order_id, status, note_fa)
           VALUES (?, 'cancelled', 'تایید تراکنش از سوی زرین‌پال ناموفق بود و موجودی آزاد شد')`
        ).run(paymentRow.order_id);
      });

      res.status(400).json({
        ok: false,
        orderNumber: paymentRow.order_number,
        error: 'تایید تراکنش از سوی زرین‌پال با خطا مواجه شد.',
      });
      return;
    }

    const refId = String(verifyJson.data?.ref_id ?? '');
    const cardPan = String(verifyJson.data?.card_pan ?? '');

    const finalizeResult = runInTransaction(() => {
      const latest = db
        .prepare(`SELECT status, ref_id FROM payments WHERE id = ?`)
        .get(paymentRow.id) as { status: string; ref_id: string };
      if (latest.status === 'verified') {
        return { alreadyVerified: true, refId: latest.ref_id };
      }

      const freshOrder = db
        .prepare(
          `SELECT id, user_id, guest_key, stock_reserved, stock_restored, discount_code
           FROM orders WHERE id = ?`
        )
        .get(paymentRow.order_id) as {
        id: number;
        user_id: number | null;
        guest_key: string;
        stock_reserved: number;
        stock_restored: number;
        discount_code: string;
      };

      let stockIssueNote = '';
      // If reservation was NOT active (e.g., expired right before late bank callback), try to deduct now
      if (freshOrder.stock_reserved === 0 || freshOrder.stock_restored === 1) {
        const items = db
          .prepare(`SELECT * FROM order_items WHERE order_id = ?`)
          .all(paymentRow.order_id) as Array<{
          product_id: string;
          variant_id: number;
          quantity: number;
          product_name_fa: string;
        }>;

        for (const item of items) {
          const variant = db
            .prepare(`SELECT stock_qty FROM product_variants WHERE id = ?`)
            .get(item.variant_id) as { stock_qty: number } | undefined;

          if (!variant || variant.stock_qty < item.quantity) {
            stockIssueNote = `موجودی «${item.product_name_fa}» پس از انقضای رزرو کمتر از تعداد سفارش بود.`;
            continue;
          }

          const nextStock = variant.stock_qty - item.quantity;
          db.prepare(`UPDATE product_variants SET stock_qty = ? WHERE id = ?`).run(
            nextStock,
            item.variant_id
          );
          db.prepare(
            `INSERT INTO inventory_movements (
               variant_id, product_id, delta_qty, previous_qty, new_qty, reason, reference_id
             ) VALUES (?, ?, ?, ?, ?, 'sale', ?)`
          ).run(
            item.variant_id,
            item.product_id,
            -item.quantity,
            variant.stock_qty,
            nextStock,
            paymentRow.order_number
          );
        }

        if (freshOrder.stock_restored === 1 && freshOrder.discount_code) {
          db.prepare(
            `UPDATE discount_codes SET used_count = used_count + 1 WHERE code = ? AND used_count < max_uses`
          ).run(freshOrder.discount_code);
        }
      }

      db.prepare(
        `UPDATE payments SET status = 'verified', ref_id = ?, card_pan = ?, verified_at = datetime('now'), raw_message = 'verified'
         WHERE id = ?`
      ).run(refId, cardPan, paymentRow.id);

      db.prepare(
        `UPDATE orders
         SET payment_status = 'paid', status = 'paid', stock_reserved = 1, stock_restored = 0,
             reserved_until = NULL, updated_at = datetime('now')
         WHERE id = ?`
      ).run(paymentRow.order_id);

      // Clear BOTH authenticated user cart OR guest cart so guest checkouts clear properly
      if (freshOrder.user_id) {
        const userCart = db
          .prepare(`SELECT id FROM carts WHERE user_id = ?`)
          .get(freshOrder.user_id) as { id: number } | undefined;
        if (userCart) {
          db.prepare(`DELETE FROM cart_items WHERE cart_id = ?`).run(userCart.id);
        }
      }
      if (freshOrder.guest_key) {
        const guestCart = db
          .prepare(`SELECT id FROM carts WHERE guest_key = ?`)
          .get(freshOrder.guest_key) as { id: number } | undefined;
        if (guestCart) {
          db.prepare(`DELETE FROM cart_items WHERE cart_id = ?`).run(guestCart.id);
        }
      }

      db.prepare(
        `INSERT INTO order_status_history (order_id, status, note_fa)
         VALUES (?, 'paid', ?)`
      ).run(
        paymentRow.order_id,
        stockIssueNote
          ? `پرداخت تایید شد (کد مرجع ${refId}) — هشدار انبار: ${stockIssueNote}`
          : `پرداخت آنلاین زرین‌پال با موفقیت تایید شد (شماره مرجع: ${refId})`
      );

      return { alreadyVerified: false, refId };
    });

    res.json({
      ok: true,
      alreadyVerified: finalizeResult.alreadyVerified,
      orderNumber: paymentRow.order_number,
      refId: finalizeResult.refId,
      amountToman: paymentRow.amount_toman,
    });
  } catch (err) {
    console.error('Zarinpal verify error:', err);
    res.status(502).json({
      ok: false,
      orderNumber: paymentRow.order_number,
      error: 'خطا در برقراری ارتباط با سرور تایید زرین‌پال.',
    });
  }
});
