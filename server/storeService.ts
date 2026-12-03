import { db, runInTransaction } from './db.ts';

export const FREE_SHIPPING_THRESHOLD = 10_000_000;
export const STANDARD_SHIPPING_COST = 250_000;
export const RESERVATION_TTL_MINUTES = 20;

export interface ProductVariantDto {
  id: number;
  productId: string;
  size: string;
  colorNameFa: string;
  colorHex: string;
  sku: string;
  stockQty: number;
  lowStockThreshold: number;
  isActive: boolean;
}

export interface ProductImageDto {
  id: number;
  url: string;
  focusClass: string;
  isPrimary: boolean;
}

export interface ProductDto {
  id: string;
  categoryId: string;
  subTypeEn: string;
  subTypeFa: string;
  nameEn: string;
  nameFa: string;
  descriptionEn: string;
  fabricFa: string;
  fitFa: string;
  priceToman: number;
  discountPriceToman: number | null;
  effectivePriceToman: number;
  isActive: boolean;
  isFeatured: boolean;
  isArchived: boolean;
  stockNoteFa: string;
  imageUrl: string;
  imageFocusClass: string;
  images: ProductImageDto[];
  variants: ProductVariantDto[];
  totalStock: number;
}

export interface CategoryDto {
  id: string;
  chapterNumber: string;
  labelEn: string;
  labelFa: string;
  taglineEn: string;
  descriptionEn: string;
  showcaseImage: string;
  materialNote: string;
}

export function getCategoriesFromDb(): CategoryDto[] {
  const rows = db
    .prepare(
      `SELECT id, chapter_number, label_en, label_fa, tagline_en, description_en, showcase_image, material_note
       FROM categories ORDER BY sort_order ASC, id ASC`
    )
    .all() as Array<{
    id: string;
    chapter_number: string;
    label_en: string;
    label_fa: string;
    tagline_en: string;
    description_en: string;
    showcase_image: string;
    material_note: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    chapterNumber: r.chapter_number,
    labelEn: r.label_en,
    labelFa: r.label_fa,
    taglineEn: r.tagline_en,
    descriptionEn: r.description_en,
    showcaseImage: r.showcase_image,
    materialNote: r.material_note,
  }));
}

export function getProductsFromDb(includeInactive = false): ProductDto[] {
  const productRows = db
    .prepare(
      includeInactive
        ? `SELECT * FROM products WHERE is_archived = 0 ORDER BY sort_order ASC, created_at DESC`
        : `SELECT * FROM products WHERE is_archived = 0 AND is_active = 1 ORDER BY sort_order ASC, created_at DESC`
    )
    .all() as Array<{
    id: string;
    category_id: string;
    sub_type_en: string;
    sub_type_fa: string;
    name_en: string;
    name_fa: string;
    description_en: string;
    fabric_fa: string;
    fit_fa: string;
    price_toman: number;
    discount_price_toman: number | null;
    is_active: number;
    is_featured: number;
    is_archived: number;
    stock_note_fa: string;
  }>;

  const imageRows = db
    .prepare(
      `SELECT id, product_id, url, focus_class, is_primary FROM product_images ORDER BY is_primary DESC, sort_order ASC, id ASC`
    )
    .all() as Array<{
    id: number;
    product_id: string;
    url: string;
    focus_class: string;
    is_primary: number;
  }>;

  const variantRows = db
    .prepare(
      includeInactive
        ? `SELECT * FROM product_variants ORDER BY id ASC`
        : `SELECT * FROM product_variants WHERE is_active = 1 ORDER BY id ASC`
    )
    .all() as Array<{
    id: number;
    product_id: string;
    size: string;
    color_name_fa: string;
    color_hex: string;
    sku: string;
    stock_qty: number;
    low_stock_threshold: number;
    is_active: number;
  }>;

  const imagesByProduct = new Map<string, ProductImageDto[]>();
  for (const img of imageRows) {
    const list = imagesByProduct.get(img.product_id) ?? [];
    list.push({
      id: img.id,
      url: img.url,
      focusClass: img.focus_class,
      isPrimary: img.is_primary === 1,
    });
    imagesByProduct.set(img.product_id, list);
  }

  const variantsByProduct = new Map<string, ProductVariantDto[]>();
  for (const v of variantRows) {
    const list = variantsByProduct.get(v.product_id) ?? [];
    list.push({
      id: v.id,
      productId: v.product_id,
      size: v.size,
      colorNameFa: v.color_name_fa,
      colorHex: v.color_hex,
      sku: v.sku,
      stockQty: v.stock_qty,
      lowStockThreshold: v.low_stock_threshold,
      isActive: v.is_active === 1,
    });
    variantsByProduct.set(v.product_id, list);
  }

  return productRows.map((p) => {
    const images = imagesByProduct.get(p.id) ?? [];
    const primary = images.find((i) => i.isPrimary) ?? images[0];
    const variants = variantsByProduct.get(p.id) ?? [];
    const totalStock = variants
      .filter((v) => v.isActive)
      .reduce((sum, v) => sum + v.stockQty, 0);
    const effectivePriceToman =
      p.discount_price_toman !== null && p.discount_price_toman > 0 && p.discount_price_toman < p.price_toman
        ? p.discount_price_toman
        : p.price_toman;

    return {
      id: p.id,
      categoryId: p.category_id,
      subTypeEn: p.sub_type_en,
      subTypeFa: p.sub_type_fa,
      nameEn: p.name_en,
      nameFa: p.name_fa,
      descriptionEn: p.description_en,
      fabricFa: p.fabric_fa,
      fitFa: p.fit_fa,
      priceToman: p.price_toman,
      discountPriceToman: p.discount_price_toman,
      effectivePriceToman,
      isActive: p.is_active === 1,
      isFeatured: p.is_featured === 1,
      isArchived: p.is_archived === 1,
      stockNoteFa: totalStock > 0 ? p.stock_note_fa : 'ناموجود',
      imageUrl: primary?.url ?? '',
      imageFocusClass: primary?.focusClass ?? 'origin-center scale-100',
      images,
      variants,
      totalStock,
    };
  });
}

export function getProductByIdFromDb(productId: string): {
  product: ProductDto | null;
  category: CategoryDto | null;
} {
  const all = getProductsFromDb(false);
  const product = all.find((p) => p.id === productId) ?? null;
  if (!product) return { product: null, category: null };
  const category =
    getCategoriesFromDb().find((c) => c.id === product.categoryId) ?? null;
  return { product, category };
}

export type ShopSortOption = 'featured' | 'price-asc' | 'price-desc' | 'newest';

export interface ShopQueryOptions {
  q?: string;
  category?: string;
  minPrice?: number | null;
  maxPrice?: number | null;
  inStockOnly?: boolean;
  featuredOnly?: boolean;
  sort?: ShopSortOption;
  page?: number;
  limit?: number;
}

export function getShopProductsFromDb(options: ShopQueryOptions) {
  const categories = getCategoriesFromDb();
  const activeProducts = getProductsFromDb(false);

  let minCatalogPrice = 0;
  let maxCatalogPrice = 0;
  if (activeProducts.length > 0) {
    minCatalogPrice = Math.min(...activeProducts.map((p) => p.effectivePriceToman));
    maxCatalogPrice = Math.max(...activeProducts.map((p) => p.effectivePriceToman));
  }

  const normalizedQuery = (options.q ?? '').trim().toLowerCase();
  const normalizedCat = (options.category ?? 'all').trim();

  const createdOrderRows = db
    .prepare(`SELECT id, created_at FROM products WHERE is_archived = 0 AND is_active = 1`)
    .all() as Array<{ id: string; created_at: string }>;
  const createdAtMap = new Map<string, string>();
  for (const r of createdOrderRows) {
    createdAtMap.set(r.id, r.created_at);
  }

  const filtered = activeProducts.filter((p) => {
    if (normalizedCat && normalizedCat !== 'all' && p.categoryId !== normalizedCat) {
      return false;
    }
    if (options.inStockOnly && p.totalStock <= 0) {
      return false;
    }
    if (options.featuredOnly && !p.isFeatured) {
      return false;
    }
    if (
      typeof options.minPrice === 'number' &&
      Number.isFinite(options.minPrice) &&
      options.minPrice > 0 &&
      p.effectivePriceToman < options.minPrice
    ) {
      return false;
    }
    if (
      typeof options.maxPrice === 'number' &&
      Number.isFinite(options.maxPrice) &&
      options.maxPrice > 0 &&
      p.effectivePriceToman > options.maxPrice
    ) {
      return false;
    }
    if (normalizedQuery) {
      const haystack = [
        p.nameEn,
        p.nameFa,
        p.subTypeEn,
        p.subTypeFa,
        p.descriptionEn,
        p.fabricFa,
        p.fitFa,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(normalizedQuery)) {
        return false;
      }
    }
    return true;
  });

  const sort = options.sort ?? 'featured';
  const sorted = [...filtered].sort((a, b) => {
    if (sort === 'price-asc') {
      return a.effectivePriceToman - b.effectivePriceToman;
    }
    if (sort === 'price-desc') {
      return b.effectivePriceToman - a.effectivePriceToman;
    }
    if (sort === 'newest') {
      const dateA = createdAtMap.get(a.id) ?? '';
      const dateB = createdAtMap.get(b.id) ?? '';
      return dateB.localeCompare(dateA);
    }
    return Number(b.isFeatured) - Number(a.isFeatured);
  });

  const limit = Math.min(48, Math.max(1, Math.floor(options.limit ?? 9)));
  const totalCount = sorted.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const page = Math.min(totalPages, Math.max(1, Math.floor(options.page ?? 1)));
  const offset = (page - 1) * limit;
  const items = sorted.slice(offset, offset + limit);

  return {
    categories,
    products: items,
    totalCount,
    page,
    limit,
    totalPages,
    priceBounds: {
      minToman: minCatalogPrice,
      maxToman: maxCatalogPrice,
    },
  };
}

export interface StoreContactInfo {
  phone: string;
  email: string;
  address: string;
  instagram: string;
  hours: string;
  responseNote: string;
}

const CONTACT_SETTING_KEYS: Array<{ dbKey: string; field: keyof StoreContactInfo }> = [
  { dbKey: 'contact_phone', field: 'phone' },
  { dbKey: 'contact_email', field: 'email' },
  { dbKey: 'contact_address', field: 'address' },
  { dbKey: 'contact_instagram', field: 'instagram' },
  { dbKey: 'contact_hours', field: 'hours' },
  { dbKey: 'contact_response_note', field: 'responseNote' },
];

export function sanitizePlainText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function getStoreContactInfoFromDb(): StoreContactInfo {
  const rows = db
    .prepare(
      `SELECT key, value FROM store_settings
       WHERE key IN ('contact_phone','contact_email','contact_address','contact_instagram','contact_hours','contact_response_note')`
    )
    .all() as Array<{ key: string; value: string }>;

  const map = new Map<string, string>();
  for (const r of rows) {
    map.set(r.key, r.value);
  }

  return {
    phone: map.get('contact_phone') ?? '',
    email: map.get('contact_email') ?? '',
    address: map.get('contact_address') ?? '',
    instagram: map.get('contact_instagram') ?? '',
    hours: map.get('contact_hours') ?? '',
    responseNote: map.get('contact_response_note') ?? '',
  };
}

export function saveStoreContactInfoInDb(info: Partial<StoreContactInfo>): StoreContactInfo {
  const upsert = db.prepare(
    `INSERT INTO store_settings (key, value, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  );

  for (const mapping of CONTACT_SETTING_KEYS) {
    if (mapping.field in info) {
      const clean = sanitizePlainText(info[mapping.field], 400);
      upsert.run(mapping.dbKey, clean);
    }
  }

  return getStoreContactInfoFromDb();
}

export function getOrCreateCartId(userId?: number, guestKey?: string): number | null {
  if (userId) {
    const existing = db
      .prepare(`SELECT id FROM carts WHERE user_id = ?`)
      .get(userId) as { id: number } | undefined;
    if (existing) return existing.id;
    const res = db.prepare(`INSERT INTO carts (user_id) VALUES (?)`).run(userId);
    return Number(res.lastInsertRowid);
  }
  if (guestKey) {
    const existing = db
      .prepare(`SELECT id FROM carts WHERE guest_key = ?`)
      .get(guestKey) as { id: number } | undefined;
    if (existing) return existing.id;
    const res = db.prepare(`INSERT INTO carts (guest_key) VALUES (?)`).run(guestKey);
    return Number(res.lastInsertRowid);
  }
  return null;
}

export function getDetailedCart(cartId: number | null) {
  if (!cartId) {
    return { items: [], subtotalToman: 0, itemCount: 0 };
  }

  const rows = db
    .prepare(
      `
      SELECT
        ci.id as cart_item_id,
        ci.quantity,
        p.id as product_id,
        p.name_fa,
        p.name_en,
        p.price_toman,
        p.discount_price_toman,
        p.is_active as product_active,
        p.is_archived as product_archived,
        v.id as variant_id,
        v.size,
        v.color_name_fa,
        v.color_hex,
        v.stock_qty,
        v.is_active as variant_active,
        (
          SELECT url FROM product_images pi
          WHERE pi.product_id = p.id
          ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC LIMIT 1
        ) as image_url,
        (
          SELECT focus_class FROM product_images pi
          WHERE pi.product_id = p.id
          ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC LIMIT 1
        ) as focus_class
      FROM cart_items ci
      JOIN products p ON p.id = ci.product_id
      JOIN product_variants v ON v.id = ci.variant_id
      WHERE ci.cart_id = ?
      ORDER BY ci.id ASC
    `
    )
    .all(cartId) as Array<{
    cart_item_id: number;
    quantity: number;
    product_id: string;
    name_fa: string;
    name_en: string;
    price_toman: number;
    discount_price_toman: number | null;
    product_active: number;
    product_archived: number;
    variant_id: number;
    size: string;
    color_name_fa: string;
    color_hex: string;
    stock_qty: number;
    variant_active: number;
    image_url: string | null;
    focus_class: string | null;
  }>;

  let subtotalToman = 0;
  let itemCount = 0;

  const items = rows.map((r) => {
    const unitPriceToman =
      r.discount_price_toman !== null && r.discount_price_toman > 0 && r.discount_price_toman < r.price_toman
        ? r.discount_price_toman
        : r.price_toman;
    const lineTotalToman = unitPriceToman * r.quantity;
    subtotalToman += lineTotalToman;
    itemCount += r.quantity;

    return {
      cartItemId: r.cart_item_id,
      productId: r.product_id,
      variantId: r.variant_id,
      nameFa: r.name_fa,
      nameEn: r.name_en,
      size: r.size,
      colorNameFa: r.color_name_fa,
      colorHex: r.color_hex,
      unitPriceToman,
      originalPriceToman: r.price_toman,
      quantity: r.quantity,
      lineTotalToman,
      stockQty: r.stock_qty,
      isAvailable: r.product_active === 1 && r.product_archived === 0 && r.variant_active === 1 && r.stock_qty >= r.quantity,
      imageUrl: r.image_url ?? '',
      imageFocusClass: r.focus_class ?? 'origin-center scale-100',
    };
  });

  return { items, subtotalToman, itemCount };
}

export function validateDiscountCodeServer(code: string, subtotalToman: number) {
  const normalized = code.trim().toUpperCase();
  if (!normalized) {
    return { valid: false, percentOff: 0, discountToman: 0, messageFa: 'کد تخفیف وارد نشده است.' };
  }
  const row = db
    .prepare(`SELECT * FROM discount_codes WHERE code = ? AND is_active = 1`)
    .get(normalized) as
    | {
        id: number;
        code: string;
        percent_off: number;
        max_uses: number;
        used_count: number;
        min_order_toman: number;
        expires_at: string | null;
      }
    | undefined;

  if (!row) {
    return { valid: false, percentOff: 0, discountToman: 0, messageFa: 'کد تخفیف معتبر نیست.' };
  }
  if (row.used_count >= row.max_uses) {
    return { valid: false, percentOff: 0, discountToman: 0, messageFa: 'ظرفیت استفاده از این کد تخفیف تکمیل شده است.' };
  }
  if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) {
    return { valid: false, percentOff: 0, discountToman: 0, messageFa: 'مهلت استفاده از این کد تخفیف به پایان رسیده است.' };
  }
  if (subtotalToman < row.min_order_toman) {
    return {
      valid: false,
      percentOff: 0,
      discountToman: 0,
      messageFa: `حداقل مبلغ سفارش برای این کد ${row.min_order_toman.toLocaleString('fa-IR')} تومان است.`,
    };
  }

  const discountToman = Math.round((subtotalToman * row.percent_off) / 100);
  return {
    valid: true,
    code: row.code,
    percentOff: row.percent_off,
    discountToman,
    messageFa: `کد تخفیف ${row.percent_off} درصدی با موفقیت اعمال شد.`,
  };
}

/**
 * Idempotently restores reserved/sold stock for an order INSIDE an already-open SQLite transaction.
 * Releases discount usage as well when cancelled/failed/expired.
 */
export function releaseOrderInventoryInCurrentTx(params: {
  orderId: number;
  reason: string;
  actorUserId?: number | null;
}): { restoredUnits: number; alreadyRestored: boolean } {
  const order = db
    .prepare(
      `SELECT id, order_number, payment_method, payment_status, stock_reserved, stock_restored, discount_code
       FROM orders WHERE id = ?`
    )
    .get(params.orderId) as
    | {
        id: number;
        order_number: string;
        payment_method: string;
        payment_status: string;
        stock_reserved: number;
        stock_restored: number;
        discount_code: string;
      }
    | undefined;

  if (!order) return { restoredUnits: 0, alreadyRestored: true };
  if (order.stock_restored === 1) {
    return { restoredUnits: 0, alreadyRestored: true };
  }

  // Only restore stock if stock was actually deducted/reserved (new reservation flag or legacy COD/paid order)
  const hadStockDeducted =
    order.stock_reserved === 1 ||
    order.payment_method === 'cod' ||
    order.payment_status === 'paid';

  let restoredUnits = 0;

  if (hadStockDeducted) {
    const items = db
      .prepare(`SELECT product_id, variant_id, quantity FROM order_items WHERE order_id = ?`)
      .all(order.id) as Array<{ product_id: string; variant_id: number; quantity: number }>;

    for (const item of items) {
      const variant = db
        .prepare(`SELECT id, stock_qty FROM product_variants WHERE id = ?`)
        .get(item.variant_id) as { id: number; stock_qty: number } | undefined;
      if (!variant) continue;

      const nextQty = variant.stock_qty + item.quantity;
      db.prepare(`UPDATE product_variants SET stock_qty = ? WHERE id = ?`).run(nextQty, variant.id);
      db.prepare(
        `INSERT INTO inventory_movements (
           variant_id, product_id, delta_qty, previous_qty, new_qty, reason, reference_id, actor_user_id
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        variant.id,
        item.product_id,
        item.quantity,
        variant.stock_qty,
        nextQty,
        params.reason,
        order.order_number,
        params.actorUserId ?? null
      );
      restoredUnits += item.quantity;
    }

    if (order.discount_code) {
      db.prepare(
        `UPDATE discount_codes SET used_count = MAX(0, used_count - 1) WHERE code = ?`
      ).run(order.discount_code);
    }
  }

  db.prepare(
    `UPDATE orders SET stock_restored = 1, reserved_until = NULL, updated_at = datetime('now') WHERE id = ?`
  ).run(order.id);

  return { restoredUnits, alreadyRestored: false };
}

/**
 * Releases any expired online checkout stock reservations (MUST be called inside a transaction OR standalone).
 */
export function sweepExpiredReservationsInCurrentTx(): number {
  const expiredOrders = db
    .prepare(
      `SELECT id FROM orders
       WHERE status = 'pending'
         AND payment_method = 'zarinpal'
         AND stock_reserved = 1
         AND stock_restored = 0
         AND reserved_until IS NOT NULL
         AND reserved_until <= datetime('now')`
    )
    .all() as Array<{ id: number }>;

  if (expiredOrders.length === 0) return 0;

  let swept = 0;
  for (const row of expiredOrders) {
    const res = releaseOrderInventoryInCurrentTx({
      orderId: row.id,
      reason: 'reservation_expired',
    });
    if (!res.alreadyRestored) {
      db.prepare(
        `UPDATE orders SET status = 'cancelled', payment_status = 'failed', updated_at = datetime('now') WHERE id = ?`
      ).run(row.id);
      db.prepare(
        `UPDATE payments SET status = 'failed', raw_message = 'Reservation TTL expired'
         WHERE order_id = ? AND status = 'pending'`
      ).run(row.id);
      db.prepare(
        `INSERT INTO order_status_history (order_id, status, note_fa)
         VALUES (?, 'cancelled', 'زمان رزرو پرداخت آنلاین به پایان رسید و موجودی به انبار بازگشت')`
      ).run(row.id);
      swept += 1;
    }
  }
  return swept;
}

export function sweepExpiredReservations(): number {
  // Fast non-locking pre-check before taking an immediate write lock
  const hasExpired = db
    .prepare(
      `SELECT 1 FROM orders
       WHERE status = 'pending'
         AND payment_method = 'zarinpal'
         AND stock_reserved = 1
         AND stock_restored = 0
         AND reserved_until IS NOT NULL
         AND reserved_until <= datetime('now')
       LIMIT 1`
    )
    .get();

  if (!hasExpired) return 0;
  return runInTransaction(() => sweepExpiredReservationsInCurrentTx());
}
