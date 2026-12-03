import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import {
  attachAuthContext,
  type AuthedRequest,
  createRateLimiter,
  createUserSession,
  hasEnvAdminPasscode,
  hashPassword,
  isAdminBootstrapped,
  isValidSafeImageUrl,
  requireAdmin,
  setSessionCookie,
  verifyEnvAdminPasscode,
  verifyPassword,
} from '../auth.ts';
import {
  createDatabaseBackupFile,
  db,
  getDatabaseHealthInfo,
  runInTransaction,
  UPLOADS_DIRECTORY,
} from '../db.ts';
import { getEnvAuditSummary, getZarinpalEnv } from '../env.ts';
import {
  getCategoriesFromDb,
  getProductsFromDb,
  getStoreContactInfoFromDb,
  releaseOrderInventoryInCurrentTx,
  sanitizePlainText,
  saveStoreContactInfoInDb,
  sweepExpiredReservations,
} from '../storeService.ts';

export const adminRouter = Router();
adminRouter.use(attachAuthContext);

const adminAuthLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxAttempts: 15,
  errorMessage: 'تعداد تلاش‌های ورود مدیر بیش از حد مجاز است. لطفاً دقایقی دیگر تلاش کنید.',
});

const ALLOWED_IMAGE_MIMES = new Map<string, string>([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIRECTORY),
    filename: (_req, file, cb) => {
      const ext = ALLOWED_IMAGE_MIMES.get(file.mimetype) ?? '.jpg';
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 6 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      cb(new Error('فرمت تصویر باید JPG، PNG یا WebP باشد.'));
      return;
    }
    cb(null, true);
  },
});

// Check admin auth & bootstrap state
adminRouter.get('/status', (req: AuthedRequest, res) => {
  const zp = getZarinpalEnv();
  const envSummary = getEnvAuditSummary();
  res.json({
    authenticated: req.authUser?.role === 'admin',
    adminUser: req.authUser?.role === 'admin' ? req.authUser : null,
    bootstrapped: isAdminBootstrapped(),
    envPasscodeConfigured: hasEnvAdminPasscode(),
    zarinpalConfigured: zp.configured,
    zarinpalSandbox: zp.sandbox,
    recoveryProviderConfigured: envSummary.recoveryProviderConfigured,
    recoveryChannel: envSummary.recoveryChannel,
  });
});

// One-time first-run admin bootstrap (only works when no admin exists & ADMIN_PASSCODE is unset)
adminRouter.post('/bootstrap', adminAuthLimiter, (req, res) => {
  if (hasEnvAdminPasscode()) {
    res.status(403).json({
      error: 'رمز عبور مدیر در متغیر محیطی سرور (ADMIN_PASSCODE) تنظیم شده است.',
    });
    return;
  }
  if (isAdminBootstrapped()) {
    res.status(409).json({
      error: 'حساب مدیر قبلاً راه‌اندازی شده است. لطفاً با ایمیل و رمز عبور وارد شوید.',
    });
    return;
  }

  const { email, fullName, password } = req.body ?? {};
  if (
    typeof email !== 'string' ||
    typeof fullName !== 'string' ||
    typeof password !== 'string' ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    password.length < 8
  ) {
    res.status(400).json({
      error: 'ایمیل معتبر، نام کامل و رمز عبور حداقل ۸ کاراکتری الزامی است.',
    });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const passwordHash = hashPassword(password);

  const adminUser = runInTransaction(() => {
    if (isAdminBootstrapped()) {
      throw new Error('حساب مدیر قبلاً ایجاد شده است.');
    }

    const existing = db
      .prepare(`SELECT id FROM users WHERE email = ?`)
      .get(normalizedEmail) as { id: number } | undefined;

    let userId: number;
    if (existing) {
      db.prepare(
        `UPDATE users SET role = 'admin', full_name = ?, password_hash = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(fullName.trim(), passwordHash, existing.id);
      userId = existing.id;
    } else {
      const r = db
        .prepare(
          `INSERT INTO users (email, full_name, password_hash, role) VALUES (?, ?, ?, 'admin')`
        )
        .run(normalizedEmail, fullName.trim(), passwordHash);
      userId = Number(r.lastInsertRowid);
    }

    return {
      id: userId,
      email: normalizedEmail,
      phone: '',
      fullName: fullName.trim(),
      role: 'admin' as const,
    };
  });

  const session = createUserSession(adminUser.id);
  setSessionCookie(res, session.token, session.expiresAt);
  res.status(201).json({ token: session.token, user: adminUser });
});

// Admin login (supports DB admin email+password OR ADMIN_PASSCODE env override)
adminRouter.post('/login', adminAuthLimiter, (req, res) => {
  const { email, password, passcode } = req.body ?? {};

  if (typeof passcode === 'string' && passcode.trim()) {
    if (!verifyEnvAdminPasscode(passcode.trim())) {
      res.status(401).json({ error: 'کد عبور مدیر نادرست است.' });
      return;
    }
    let adminRow = db
      .prepare(`SELECT id, email, phone, full_name, role FROM users WHERE role = 'admin' LIMIT 1`)
      .get() as
      | { id: number; email: string; phone: string; full_name: string; role: 'admin' }
      | undefined;

    if (!adminRow) {
      const r = db
        .prepare(
          `INSERT INTO users (email, full_name, password_hash, role) VALUES (?, ?, ?, 'admin')`
        )
        .run('admin@gholamian.local', 'Gholamian Store Admin', hashPassword(crypto.randomBytes(16).toString('hex')));
      adminRow = {
        id: Number(r.lastInsertRowid),
        email: 'admin@gholamian.local',
        phone: '',
        full_name: 'Gholamian Store Admin',
        role: 'admin',
      };
    }

    const session = createUserSession(adminRow.id);
    setSessionCookie(res, session.token, session.expiresAt);
    res.json({
      token: session.token,
      user: {
        id: adminRow.id,
        email: adminRow.email,
        phone: adminRow.phone,
        fullName: adminRow.full_name,
        role: 'admin',
      },
    });
    return;
  }

  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'ایمیل و رمز عبور مدیر الزامی است.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT id, email, phone, full_name, password_hash, role FROM users WHERE email = ? AND role = 'admin'`
    )
    .get(email.trim().toLowerCase()) as
    | {
        id: number;
        email: string;
        phone: string;
        full_name: string;
        password_hash: string;
        role: 'admin';
      }
    | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'اطلاعات ورود مدیر صحیح نیست.' });
    return;
  }

  const session = createUserSession(row.id);
  setSessionCookie(res, session.token, session.expiresAt);
  res.json({
    token: session.token,
    user: {
      id: row.id,
      email: row.email,
      phone: row.phone,
      fullName: row.full_name,
      role: 'admin',
    },
  });
});

// All routes below require verified Admin role
adminRouter.use(requireAdmin);

adminRouter.get('/overview', (_req, res) => {
  sweepExpiredReservations();

  const orderStats = db
    .prepare(
      `SELECT
         COUNT(*) as total_orders,
         COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN total_toman ELSE 0 END), 0) as total_revenue,
         COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) as pending_orders,
         COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN 1 ELSE 0 END), 0) as paid_orders
       FROM orders`
    )
    .get() as {
    total_orders: number;
    total_revenue: number;
    pending_orders: number;
    paid_orders: number;
  };

  const unitsSoldRow = db
    .prepare(
      `SELECT COALESCE(SUM(oi.quantity), 0) as total_units
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.status NOT IN ('cancelled', 'refunded')
         AND (o.payment_status = 'paid' OR o.payment_method = 'cod')`
    )
    .get() as { total_units: number };

  const lowStockVariants = db
    .prepare(
      `SELECT v.id, v.product_id, v.size, v.color_name_fa, v.sku, v.stock_qty, v.low_stock_threshold, p.name_fa
       FROM product_variants v
       JOIN products p ON p.id = v.product_id
       WHERE p.is_archived = 0 AND v.is_active = 1 AND v.stock_qty <= v.low_stock_threshold
       ORDER BY v.stock_qty ASC LIMIT 25`
    )
    .all();

  const recentTransactions = db
    .prepare(
      `SELECT pay.id, pay.gateway, pay.amount_toman, pay.authority, pay.ref_id, pay.status, pay.created_at,
              o.order_number, o.customer_name
       FROM payments pay
       JOIN orders o ON o.id = pay.order_id
       ORDER BY pay.id DESC LIMIT 12`
    )
    .all();

  res.json({
    metrics: {
      totalSalesUnits: unitsSoldRow.total_units,
      totalRevenueToman: orderStats.total_revenue,
      totalOrders: orderStats.total_orders,
      pendingOrders: orderStats.pending_orders,
      paidOrders: orderStats.paid_orders,
      lowStockCount: lowStockVariants.length,
    },
    lowStockVariants,
    recentTransactions,
  });
});

adminRouter.post('/upload', (req, res) => {
  upload.array('images', 6)(req, res, (err: unknown) => {
    if (err) {
      const msg =
        err instanceof Error ? err.message : 'خطا در آپلود فایل تصویر.';
      res.status(400).json({ error: msg });
      return;
    }
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    const uploadedUrls = files.map((file) => {
      const safeName = path.basename(file.filename);
      return `/uploads/${safeName}`;
    });
    res.status(201).json({ urls: uploadedUrls });
  });
});

// Category Management (CRUD)
adminRouter.get('/categories', (_req, res) => {
  const categories = getCategoriesFromDb();
  const countsRows = db
    .prepare(
      `SELECT category_id, COUNT(*) as product_count
       FROM products WHERE is_archived = 0
       GROUP BY category_id`
    )
    .all() as Array<{ category_id: string; product_count: number }>;

  const countMap = new Map<string, number>();
  for (const r of countsRows) {
    countMap.set(r.category_id, r.product_count);
  }

  res.json({
    categories: categories.map((c) => ({
      ...c,
      productCount: countMap.get(c.id) ?? 0,
    })),
  });
});

adminRouter.post('/categories', (req, res) => {
  const {
    id,
    chapterNumber,
    labelEn,
    labelFa,
    taglineEn,
    descriptionEn,
    showcaseImage,
    materialNote,
    sortOrder,
  } = req.body ?? {};

  const rawId = typeof id === 'string' ? id.trim().toLowerCase() : '';
  const cleanId = rawId
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);

  const cleanLabelEn = sanitizePlainText(labelEn, 80);
  const cleanLabelFa = sanitizePlainText(labelFa, 80);
  const cleanImage =
    typeof showcaseImage === 'string' && showcaseImage.trim()
      ? showcaseImage.trim()
      : '/src/assets/images/gholamian_suits_studio_1796145653416.jpg';

  if (!cleanId || !cleanLabelEn || !cleanLabelFa) {
    res.status(400).json({ error: 'شناسه (انگلیسی)، نام انگلیسی و نام فارسی دسته‌بندی الزامی است.' });
    return;
  }
  if (!isValidSafeImageUrl(cleanImage)) {
    res.status(400).json({ error: 'آدرس تصویر دسته‌بندی معتبر یا ایمن نیست.' });
    return;
  }

  const existing = db.prepare(`SELECT id FROM categories WHERE id = ?`).get(cleanId);
  if (existing) {
    res.status(409).json({ error: 'دسته‌بندی با این شناسه قبلاً ثبت شده است.' });
    return;
  }

  const orderVal = Number.isFinite(Number(sortOrder)) ? Math.round(Number(sortOrder)) : 99;
  const chVal = sanitizePlainText(chapterNumber, 16) || '07';

  db.prepare(
    `INSERT INTO categories (id, chapter_number, label_en, label_fa, tagline_en, description_en, showcase_image, material_note, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    cleanId,
    chVal,
    cleanLabelEn,
    cleanLabelFa,
    sanitizePlainText(taglineEn, 200) || cleanLabelEn,
    sanitizePlainText(descriptionEn, 600) || '',
    cleanImage,
    sanitizePlainText(materialNote, 160) || '',
    orderVal
  );

  res.status(201).json({ id: cleanId });
});

adminRouter.put('/categories/:id', (req, res) => {
  const categoryId = sanitizePlainText(req.params.id, 64);
  const existing = db.prepare(`SELECT * FROM categories WHERE id = ?`).get(categoryId) as
    | {
        id: string;
        chapter_number: string;
        label_en: string;
        label_fa: string;
        tagline_en: string;
        description_en: string;
        showcase_image: string;
        material_note: string;
        sort_order: number;
      }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'دسته‌بندی یافت نشد.' });
    return;
  }

  const {
    chapterNumber,
    labelEn,
    labelFa,
    taglineEn,
    descriptionEn,
    showcaseImage,
    materialNote,
    sortOrder,
  } = req.body ?? {};

  const nextImage =
    typeof showcaseImage === 'string' && showcaseImage.trim()
      ? showcaseImage.trim()
      : existing.showcase_image;
  if (!isValidSafeImageUrl(nextImage)) {
    res.status(400).json({ error: 'آدرس تصویر دسته‌بندی معتبر یا ایمن نیست.' });
    return;
  }

  const nextLabelEn =
    typeof labelEn === 'string' && labelEn.trim() ? sanitizePlainText(labelEn, 80) : existing.label_en;
  const nextLabelFa =
    typeof labelFa === 'string' && labelFa.trim() ? sanitizePlainText(labelFa, 80) : existing.label_fa;

  db.prepare(
    `UPDATE categories SET
       chapter_number = ?,
       label_en = ?,
       label_fa = ?,
       tagline_en = ?,
       description_en = ?,
       showcase_image = ?,
       material_note = ?,
       sort_order = ?
     WHERE id = ?`
  ).run(
    typeof chapterNumber === 'string' ? sanitizePlainText(chapterNumber, 16) || existing.chapter_number : existing.chapter_number,
    nextLabelEn,
    nextLabelFa,
    typeof taglineEn === 'string' ? sanitizePlainText(taglineEn, 200) : existing.tagline_en,
    typeof descriptionEn === 'string' ? sanitizePlainText(descriptionEn, 600) : existing.description_en,
    nextImage,
    typeof materialNote === 'string' ? sanitizePlainText(materialNote, 160) : existing.material_note,
    Number.isFinite(Number(sortOrder)) ? Math.round(Number(sortOrder)) : existing.sort_order,
    categoryId
  );

  res.json({ ok: true });
});

adminRouter.delete('/categories/:id', (req, res) => {
  const categoryId = sanitizePlainText(req.params.id, 64);
  const existing = db.prepare(`SELECT id FROM categories WHERE id = ?`).get(categoryId);
  if (!existing) {
    res.status(404).json({ error: 'دسته‌بندی یافت نشد.' });
    return;
  }

  const refCount = (
    db.prepare(`SELECT COUNT(*) as cnt FROM products WHERE category_id = ?`).get(categoryId) as {
      cnt: number;
    }
  ).cnt;

  if (refCount > 0) {
    res.status(409).json({
      error: `امکان حذف این دسته‌بندی وجود ندارد؛ ${refCount} محصول به آن متصل است. ابتدا دسته‌بندی محصولات مرتبط را تغییر دهید.`,
    });
    return;
  }

  db.prepare(`DELETE FROM categories WHERE id = ?`).run(categoryId);
  res.json({ ok: true });
});

// Products Management
adminRouter.get('/products', (_req, res) => {
  res.json({
    categories: getCategoriesFromDb(),
    products: getProductsFromDb(true),
  });
});

adminRouter.post('/products', (req: AuthedRequest, res) => {
  const {
    categoryId,
    subTypeEn,
    subTypeFa,
    nameEn,
    nameFa,
    descriptionEn,
    fabricFa,
    fitFa,
    priceToman,
    discountPriceToman,
    isActive,
    isFeatured,
    stockNoteFa,
    images,
    variants,
  } = req.body ?? {};

  if (
    typeof categoryId !== 'string' ||
    typeof nameFa !== 'string' ||
    typeof nameEn !== 'string' ||
    !Number.isFinite(Number(priceToman)) ||
    Number(priceToman) <= 0
  ) {
    res.status(400).json({ error: 'دسته‌بندی، نام فارسی، نام انگلیسی و قیمت معتبر الزامی است.' });
    return;
  }

  const categoryExists = db
    .prepare(`SELECT id FROM categories WHERE id = ?`)
    .get(categoryId.trim());
  if (!categoryExists) {
    res.status(400).json({ error: 'دسته‌بندی انتخاب‌شده معتبر نیست.' });
    return;
  }

  const rawImages = Array.isArray(images) && images.length > 0
    ? images
    : ['/src/assets/images/gholamian_suits_studio_1796145653416.jpg'];
  const validatedImages: string[] = [];
  for (const imgUrl of rawImages) {
    if (typeof imgUrl !== 'string' || !isValidSafeImageUrl(imgUrl)) {
      res.status(400).json({ error: 'آدرس یکی از تصاویر معتبر یا ایمن نیست.' });
      return;
    }
    validatedImages.push(imgUrl.trim());
  }

  const productId = `prod-${crypto.randomBytes(4).toString('hex')}`;
  const cleanPrice = Math.round(Number(priceToman));
  const cleanDiscount =
    discountPriceToman && Number(discountPriceToman) > 0 && Number(discountPriceToman) < cleanPrice
      ? Math.round(Number(discountPriceToman))
      : null;

  runInTransaction(() => {
    db.prepare(
      `INSERT INTO products (
         id, category_id, sub_type_en, sub_type_fa, name_en, name_fa, description_en,
         fabric_fa, fit_fa, price_toman, discount_price_toman, is_active, is_featured,
         is_archived, stock_note_fa, sort_order
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 0)`
    ).run(
      productId,
      categoryId.trim(),
      typeof subTypeEn === 'string' && subTypeEn.trim() ? subTypeEn.trim() : 'Menswear Piece',
      typeof subTypeFa === 'string' && subTypeFa.trim() ? subTypeFa.trim() : 'پوشاک مردانه',
      nameEn.trim(),
      nameFa.trim(),
      typeof descriptionEn === 'string' ? descriptionEn.trim() : '',
      typeof fabricFa === 'string' ? fabricFa.trim() : 'پارچه طبیعی ممتاز',
      typeof fitFa === 'string' ? fitFa.trim() : 'برش استاندارد',
      cleanPrice,
      cleanDiscount,
      isActive === false ? 0 : 1,
      isFeatured ? 1 : 0,
      typeof stockNoteFa === 'string' && stockNoteFa.trim() ? stockNoteFa.trim() : 'موجود'
    );

    validatedImages.forEach((safeUrl, idx) => {
      db.prepare(
        `INSERT INTO product_images (product_id, url, focus_class, is_primary, sort_order)
         VALUES (?, ?, 'origin-center scale-100', ?, ?)`
      ).run(productId, safeUrl, idx === 0 ? 1 : 0, idx);
    });

    const variantList = Array.isArray(variants) && variants.length > 0
      ? variants
      : [{ size: 'L', colorNameFa: 'مشکی', colorHex: '#171614', stockQty: 5 }];

    variantList.forEach((v: { size?: string; colorNameFa?: string; colorHex?: string; stockQty?: number }, idx: number) => {
      const size = typeof v.size === 'string' && v.size.trim() ? v.size.trim() : 'L';
      const colorNameFa =
        typeof v.colorNameFa === 'string' && v.colorNameFa.trim() ? v.colorNameFa.trim() : 'مشکی';
      const colorHex = typeof v.colorHex === 'string' && v.colorHex.trim() ? v.colorHex.trim() : '#171614';
      const stockQty = Math.max(0, Math.floor(Number(v.stockQty) || 0));
      const sku = `GH-${productId.toUpperCase()}-${idx + 1}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

      const vr = db
        .prepare(
          `INSERT INTO product_variants (product_id, size, color_name_fa, color_hex, sku, stock_qty, low_stock_threshold, is_active)
           VALUES (?, ?, ?, ?, ?, ?, 3, 1)`
        )
        .run(productId, size, colorNameFa, colorHex, sku, stockQty);

      if (stockQty > 0) {
        db.prepare(
          `INSERT INTO inventory_movements (variant_id, product_id, delta_qty, previous_qty, new_qty, reason, reference_id, actor_user_id)
           VALUES (?, ?, ?, 0, ?, 'initial_create', ?, ?)`
        ).run(Number(vr.lastInsertRowid), productId, stockQty, stockQty, productId, req.authUser!.id);
      }
    });
  });

  res.status(201).json({ id: productId });
});

adminRouter.put('/products/:id', (req: AuthedRequest, res) => {
  const productId = req.params.id;
  const existing = db.prepare(`SELECT id FROM products WHERE id = ?`).get(productId);
  if (!existing) {
    res.status(404).json({ error: 'محصول یافت نشد.' });
    return;
  }

  const {
    categoryId,
    subTypeEn,
    subTypeFa,
    nameEn,
    nameFa,
    descriptionEn,
    fabricFa,
    fitFa,
    priceToman,
    discountPriceToman,
    isActive,
    isFeatured,
    stockNoteFa,
    images,
  } = req.body ?? {};

  if (typeof categoryId === 'string' && categoryId.trim()) {
    const catOk = db.prepare(`SELECT id FROM categories WHERE id = ?`).get(categoryId.trim());
    if (!catOk) {
      res.status(400).json({ error: 'دسته‌بندی انتخاب‌شده معتبر نیست.' });
      return;
    }
  }

  let validatedImages: string[] | null = null;
  if (Array.isArray(images) && images.length > 0) {
    validatedImages = [];
    for (const imgUrl of images) {
      if (typeof imgUrl !== 'string' || !isValidSafeImageUrl(imgUrl)) {
        res.status(400).json({ error: 'آدرس یکی از تصاویر معتبر یا ایمن نیست.' });
        return;
      }
      validatedImages.push(imgUrl.trim());
    }
  }

  const cleanPrice = Math.max(1000, Math.round(Number(priceToman) || 0));
  const cleanDiscount =
    discountPriceToman && Number(discountPriceToman) > 0 && Number(discountPriceToman) < cleanPrice
      ? Math.round(Number(discountPriceToman))
      : null;

  runInTransaction(() => {
    db.prepare(
      `UPDATE products SET
         category_id = COALESCE(?, category_id),
         sub_type_en = COALESCE(?, sub_type_en),
         sub_type_fa = COALESCE(?, sub_type_fa),
         name_en = COALESCE(?, name_en),
         name_fa = COALESCE(?, name_fa),
         description_en = COALESCE(?, description_en),
         fabric_fa = COALESCE(?, fabric_fa),
         fit_fa = COALESCE(?, fit_fa),
         price_toman = ?,
         discount_price_toman = ?,
         is_active = ?,
         is_featured = ?,
         stock_note_fa = COALESCE(?, stock_note_fa),
         updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      typeof categoryId === 'string' && categoryId.trim() ? categoryId.trim() : null,
      typeof subTypeEn === 'string' ? subTypeEn : null,
      typeof subTypeFa === 'string' ? subTypeFa : null,
      typeof nameEn === 'string' ? nameEn : null,
      typeof nameFa === 'string' ? nameFa : null,
      typeof descriptionEn === 'string' ? descriptionEn : null,
      typeof fabricFa === 'string' ? fabricFa : null,
      typeof fitFa === 'string' ? fitFa : null,
      cleanPrice,
      cleanDiscount,
      isActive === false ? 0 : 1,
      isFeatured ? 1 : 0,
      typeof stockNoteFa === 'string' && stockNoteFa.trim() ? stockNoteFa.trim() : null,
      productId
    );

    if (validatedImages && validatedImages.length > 0) {
      // Preserve custom editorial focus classes per URL across reorders/additions
      const prevImgs = db
        .prepare(`SELECT url, focus_class FROM product_images WHERE product_id = ?`)
        .all(productId) as Array<{ url: string; focus_class: string }>;
      const focusMap = new Map<string, string>();
      for (const row of prevImgs) {
        focusMap.set(row.url, row.focus_class);
      }

      db.prepare(`DELETE FROM product_images WHERE product_id = ?`).run(productId);
      validatedImages.forEach((safeUrl, idx) => {
        const focus = focusMap.get(safeUrl) ?? 'origin-center scale-100';
        db.prepare(
          `INSERT INTO product_images (product_id, url, focus_class, is_primary, sort_order)
           VALUES (?, ?, ?, ?, ?)`
        ).run(productId, safeUrl, focus, idx === 0 ? 1 : 0, idx);
      });
    }
  });

  res.json({ ok: true });
});

adminRouter.delete('/products/:id', (req, res) => {
  const existing = db.prepare(`SELECT id FROM products WHERE id = ?`).get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'محصول یافت نشد.' });
    return;
  }
  const hardDelete = req.query.hard === 'true';
  if (hardDelete) {
    const used = db
      .prepare(`SELECT COUNT(*) as cnt FROM order_items WHERE product_id = ?`)
      .get(req.params.id) as { cnt: number };
    if (used.cnt === 0) {
      db.prepare(`DELETE FROM products WHERE id = ?`).run(req.params.id);
      res.json({ ok: true, archived: false });
      return;
    }
  }

  db.prepare(`UPDATE products SET is_archived = 1, is_active = 0, updated_at = datetime('now') WHERE id = ?`).run(
    req.params.id
  );
  res.json({ ok: true, archived: true });
});

// Add new size/color variant to existing product
adminRouter.post('/products/:id/variants', (req: AuthedRequest, res) => {
  const productId = req.params.id;
  const prodExists = db.prepare(`SELECT id FROM products WHERE id = ?`).get(productId);
  if (!prodExists) {
    res.status(404).json({ error: 'محصول یافت نشد.' });
    return;
  }

  const { size, colorNameFa, colorHex, stockQty, lowStockThreshold } = req.body ?? {};
  if (typeof size !== 'string' || !size.trim() || typeof colorNameFa !== 'string' || !colorNameFa.trim()) {
    res.status(400).json({ error: 'سایز و نام رنگ الزامی است.' });
    return;
  }

  const qty = Math.max(0, Math.floor(Number(stockQty) || 0));
  const threshold = Math.max(1, Math.floor(Number(lowStockThreshold) || 3));
  const sku = `GH-${productId.toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const variantId = runInTransaction(() => {
    const r = db
      .prepare(
        `INSERT INTO product_variants (product_id, size, color_name_fa, color_hex, sku, stock_qty, low_stock_threshold, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
      )
      .run(
        productId,
        size.trim(),
        colorNameFa.trim(),
        typeof colorHex === 'string' && colorHex.trim() ? colorHex.trim() : '#171614',
        sku,
        qty,
        threshold
      );
    const id = Number(r.lastInsertRowid);
    if (qty > 0) {
      db.prepare(
        `INSERT INTO inventory_movements (variant_id, product_id, delta_qty, previous_qty, new_qty, reason, reference_id, actor_user_id)
         VALUES (?, ?, ?, 0, ?, 'variant_added', ?, ?)`
      ).run(id, productId, qty, qty, sku, req.authUser!.id);
    }
    return id;
  });

  res.status(201).json({ id: variantId });
});

// Edit or deactivate/reactivate an existing variant
adminRouter.put('/variants/:id', (req: AuthedRequest, res) => {
  const variantId = Number(req.params.id);
  if (!Number.isInteger(variantId) || variantId <= 0) {
    res.status(400).json({ error: 'شناسه تنوع معتبر نیست.' });
    return;
  }

  const existing = db
    .prepare(`SELECT * FROM product_variants WHERE id = ?`)
    .get(variantId) as
    | {
        id: number;
        product_id: string;
        size: string;
        color_name_fa: string;
        color_hex: string;
        sku: string;
        stock_qty: number;
        low_stock_threshold: number;
        is_active: number;
      }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'تنوع محصول یافت نشد.' });
    return;
  }

  const { size, colorNameFa, colorHex, stockQty, lowStockThreshold, isActive } = req.body ?? {};
  const nextSize =
    typeof size === 'string' && size.trim() ? sanitizePlainText(size, 32) : existing.size;
  const nextColor =
    typeof colorNameFa === 'string' && colorNameFa.trim()
      ? sanitizePlainText(colorNameFa, 64)
      : existing.color_name_fa;
  const nextHex =
    typeof colorHex === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(colorHex.trim())
      ? colorHex.trim()
      : existing.color_hex;
  const nextStock =
    stockQty !== undefined && Number.isFinite(Number(stockQty))
      ? Math.max(0, Math.floor(Number(stockQty)))
      : existing.stock_qty;
  const nextThreshold =
    lowStockThreshold !== undefined && Number.isFinite(Number(lowStockThreshold))
      ? Math.max(1, Math.floor(Number(lowStockThreshold)))
      : existing.low_stock_threshold;
  const nextActive = typeof isActive === 'boolean' ? (isActive ? 1 : 0) : existing.is_active;

  runInTransaction(() => {
    db.prepare(
      `UPDATE product_variants
       SET size = ?, color_name_fa = ?, color_hex = ?, stock_qty = ?, low_stock_threshold = ?, is_active = ?
       WHERE id = ?`
    ).run(nextSize, nextColor, nextHex, nextStock, nextThreshold, nextActive, variantId);

    const delta = nextStock - existing.stock_qty;
    if (delta !== 0) {
      db.prepare(
        `INSERT INTO inventory_movements (
           variant_id, product_id, delta_qty, previous_qty, new_qty, reason, reference_id, actor_user_id
         ) VALUES (?, ?, ?, ?, ?, 'admin_variant_edit', ?, ?)`
      ).run(
        variantId,
        existing.product_id,
        delta,
        existing.stock_qty,
        nextStock,
        existing.sku,
        req.authUser!.id
      );
    }
  });

  res.json({ ok: true });
});

// Manual inventory adjustment with movement audit log
adminRouter.post('/inventory/adjust', (req: AuthedRequest, res) => {
  const { variantId, deltaQty, reason } = req.body ?? {};
  const id = Number(variantId);
  const delta = Math.trunc(Number(deltaQty));
  if (!Number.isInteger(id) || !Number.isFinite(delta) || delta === 0) {
    res.status(400).json({ error: 'شناسه تنوع و مقدار تغییر موجودی معتبر نیست.' });
    return;
  }

  try {
    const result = runInTransaction(() => {
      const row = db
        .prepare(`SELECT id, product_id, stock_qty FROM product_variants WHERE id = ?`)
        .get(id) as { id: number; product_id: string; stock_qty: number } | undefined;
      if (!row) {
        throw new Error('تنوع محصول یافت نشد.');
      }
      const nextQty = row.stock_qty + delta;
      if (nextQty < 0) {
        throw new Error('موجودی نمی‌تواند منفی شود.');
      }

      db.prepare(`UPDATE product_variants SET stock_qty = ? WHERE id = ?`).run(nextQty, id);
      db.prepare(
        `INSERT INTO inventory_movements (variant_id, product_id, delta_qty, previous_qty, new_qty, reason, reference_id, actor_user_id)
         VALUES (?, ?, ?, ?, ?, ?, 'ADMIN', ?)`
      ).run(
        id,
        row.product_id,
        delta,
        row.stock_qty,
        nextQty,
        typeof reason === 'string' && reason.trim() ? reason.trim() : 'manual_adjustment',
        req.authUser!.id
      );

      return { previousQty: row.stock_qty, newQty: nextQty };
    });

    res.json(result);
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'خطا در بروزرسانی انبار' });
  }
});

adminRouter.get('/inventory/movements', (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const rawPage = Number(req.query.page || '1');
  const rawLimit = Number(req.query.limit || '40');
  const limit = Math.min(100, Math.max(5, Number.isFinite(rawLimit) ? Math.floor(rawLimit) : 40));

  let whereSql = ` WHERE 1=1`;
  const params: Array<string | number> = [];
  if (query) {
    whereSql += ` AND (p.name_fa LIKE ? OR v.sku LIKE ? OR m.reason LIKE ? OR m.reference_id LIKE ?)`;
    const like = `%${query}%`;
    params.push(like, like, like, like);
  }

  const totalCount = (
    db
      .prepare(
        `SELECT COUNT(*) as cnt
         FROM inventory_movements m
         JOIN products p ON p.id = m.product_id
         JOIN product_variants v ON v.id = m.variant_id
         ${whereSql}`
      )
      .get(...params) as { cnt: number }
  ).cnt;

  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const page = Math.min(totalPages, Math.max(1, Number.isFinite(rawPage) ? Math.floor(rawPage) : 1));
  const offset = (page - 1) * limit;

  const movements = db
    .prepare(
      `SELECT m.*, p.name_fa, v.size, v.color_name_fa, v.sku
       FROM inventory_movements m
       JOIN products p ON p.id = m.product_id
       JOIN product_variants v ON v.id = m.variant_id
       ${whereSql}
       ORDER BY m.id DESC LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  res.json({ movements, totalCount, page, totalPages });
});

// Order Management (with search, status filter, pagination, and auto stock restore)
adminRouter.get('/orders', (req, res) => {
  sweepExpiredReservations();

  const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : 'all';
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const rawPage = Number(req.query.page || '1');
  const rawLimit = Number(req.query.limit || '25');
  const limit = Math.min(100, Math.max(5, Number.isFinite(rawLimit) ? Math.floor(rawLimit) : 25));

  let whereSql = ` WHERE 1=1`;
  const params: Array<string | number> = [];
  if (statusFilter && statusFilter !== 'all') {
    whereSql += ` AND status = ?`;
    params.push(statusFilter);
  }
  if (query) {
    whereSql += ` AND (order_number LIKE ? OR customer_name LIKE ? OR customer_phone LIKE ? OR customer_email LIKE ?)`;
    const like = `%${query}%`;
    params.push(like, like, like, like);
  }

  const totalCount = (
    db.prepare(`SELECT COUNT(*) as cnt FROM orders ${whereSql}`).get(...params) as {
      cnt: number;
    }
  ).cnt;

  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const page = Math.min(totalPages, Math.max(1, Number.isFinite(rawPage) ? Math.floor(rawPage) : 1));
  const offset = (page - 1) * limit;

  const orders = db
    .prepare(`SELECT * FROM orders ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`)
    .all(...params, limit, offset);

  res.json({ orders, totalCount, page, totalPages });
});

adminRouter.get('/orders/:id', (req, res) => {
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    res.status(400).json({ error: 'شناسه سفارش معتبر نیست.' });
    return;
  }
  const order = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(orderId);
  if (!order) {
    res.status(404).json({ error: 'سفارش یافت نشد.' });
    return;
  }
  const items = db.prepare(`SELECT * FROM order_items WHERE order_id = ?`).all(orderId);
  const payments = db.prepare(`SELECT * FROM payments WHERE order_id = ? ORDER BY id DESC`).all(orderId);
  const history = db
    .prepare(`SELECT * FROM order_status_history WHERE order_id = ? ORDER BY id DESC`)
    .all(orderId);

  res.json({ order, items, payments, history });
});

adminRouter.patch('/orders/:id', (req: AuthedRequest, res) => {
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    res.status(400).json({ error: 'شناسه سفارش معتبر نیست.' });
    return;
  }
  const { status, trackingCode, noteFa, paymentStatus } = req.body ?? {};
  const allowedStatuses = new Set([
    'pending',
    'paid',
    'processing',
    'shipped',
    'delivered',
    'cancelled',
    'refunded',
  ]);
  const allowedPaymentStatuses = new Set(['pending', 'paid', 'failed', 'refunded']);

  const existing = db
    .prepare(
      `SELECT id, status, payment_status, tracking_code, stock_restored FROM orders WHERE id = ?`
    )
    .get(orderId) as
    | {
        id: number;
        status: string;
        payment_status: string;
        tracking_code: string;
        stock_restored: number;
      }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'سفارش یافت نشد.' });
    return;
  }

  const nextStatus =
    typeof status === 'string' && allowedStatuses.has(status) ? status : existing.status;
  const nextPayStatus =
    typeof paymentStatus === 'string' && allowedPaymentStatuses.has(paymentStatus)
      ? paymentStatus
      : nextStatus === 'refunded'
      ? 'refunded'
      : existing.payment_status;
  const nextTracking =
    typeof trackingCode === 'string' ? trackingCode.trim() : existing.tracking_code;

  const restoreSummary = runInTransaction(() => {
    let restoredUnits = 0;

    if ((nextStatus === 'cancelled' || nextStatus === 'refunded') && existing.stock_restored === 0) {
      const resInv = releaseOrderInventoryInCurrentTx({
        orderId,
        reason: nextStatus === 'refunded' ? 'order_refunded_restore' : 'order_cancelled_restore',
        actorUserId: req.authUser!.id,
      });
      restoredUnits = resInv.restoredUnits;
    }

    db.prepare(
      `UPDATE orders SET status = ?, payment_status = ?, tracking_code = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(nextStatus, nextPayStatus, nextTracking, orderId);

    const baseNote =
      typeof noteFa === 'string' && noteFa.trim()
        ? noteFa.trim()
        : `تغییر وضعیت سفارش به ${nextStatus}${nextTracking ? ` · کد رهگیری: ${nextTracking}` : ''}`;

    const fullNote =
      restoredUnits > 0 ? `${baseNote} · (${restoredUnits} عدد کالا به موجودی انبار بازگردانده شد)` : baseNote;

    db.prepare(
      `INSERT INTO order_status_history (order_id, status, note_fa, changed_by) VALUES (?, ?, ?, ?)`
    ).run(orderId, nextStatus, fullNote, req.authUser!.id);

    return { restoredUnits };
  });

  res.json({
    ok: true,
    stockRestored: restoreSummary.restoredUnits > 0,
    restoredUnits: restoreSummary.restoredUnits,
  });
});

// Customer Directory (Searchable + Paginated + Individual Order History)
adminRouter.get('/customers', (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const rawPage = Number(req.query.page || '1');
  const rawLimit = Number(req.query.limit || '25');
  const limit = Math.min(100, Math.max(5, Number.isFinite(rawLimit) ? Math.floor(rawLimit) : 25));

  let whereSql = ` WHERE u.role = 'customer'`;
  const params: Array<string | number> = [];
  if (query) {
    whereSql += ` AND (u.full_name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)`;
    const like = `%${query}%`;
    params.push(like, like, like);
  }

  const totalCount = (
    db.prepare(`SELECT COUNT(*) as cnt FROM users u ${whereSql}`).get(...params) as { cnt: number }
  ).cnt;

  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const page = Math.min(totalPages, Math.max(1, Number.isFinite(rawPage) ? Math.floor(rawPage) : 1));
  const offset = (page - 1) * limit;

  const customers = db
    .prepare(
      `SELECT u.id, u.email, u.phone, u.full_name, u.role, u.created_at,
              COUNT(o.id) as order_count,
              COALESCE(SUM(CASE WHEN o.payment_status = 'paid' THEN o.total_toman ELSE 0 END), 0) as total_spent_toman,
              MAX(o.created_at) as last_order_at
       FROM users u
       LEFT JOIN orders o ON o.user_id = u.id
       ${whereSql}
       GROUP BY u.id
       ORDER BY u.id DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  res.json({ customers, totalCount, page, totalPages });
});

adminRouter.get('/customers/:id', (req, res) => {
  const userId = Number(req.params.id);
  if (!Number.isInteger(userId) || userId <= 0) {
    res.status(400).json({ error: 'شناسه مشتری معتبر نیست.' });
    return;
  }

  const customer = db
    .prepare(`SELECT id, email, phone, full_name, role, created_at FROM users WHERE id = ?`)
    .get(userId);
  if (!customer) {
    res.status(404).json({ error: 'مشتری یافت نشد.' });
    return;
  }

  const addresses = db
    .prepare(
      `SELECT id, label, recipient_name, phone, province, city, address_line, postal_code, is_default
       FROM shipping_addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC`
    )
    .all(userId);

  const orders = db
    .prepare(
      `SELECT id, order_number, total_toman, status, payment_status, payment_method, tracking_code, created_at
       FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 50`
    )
    .all(userId);

  res.json({ customer, addresses, orders });
});

// Payment Ledger Directory
adminRouter.get('/payments', (req, res) => {
  const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : 'all';
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const rawPage = Number(req.query.page || '1');
  const rawLimit = Number(req.query.limit || '25');
  const limit = Math.min(100, Math.max(5, Number.isFinite(rawLimit) ? Math.floor(rawLimit) : 25));

  let whereSql = ` WHERE 1=1`;
  const params: Array<string | number> = [];
  if (statusFilter && statusFilter !== 'all') {
    whereSql += ` AND pay.status = ?`;
    params.push(statusFilter);
  }
  if (query) {
    whereSql += ` AND (o.order_number LIKE ? OR COALESCE(pay.authority, '') LIKE ? OR pay.ref_id LIKE ? OR o.customer_name LIKE ? OR o.customer_phone LIKE ?)`;
    const like = `%${query}%`;
    params.push(like, like, like, like, like);
  }

  const totalCount = (
    db
      .prepare(
        `SELECT COUNT(*) as cnt
         FROM payments pay
         JOIN orders o ON o.id = pay.order_id
         ${whereSql}`
      )
      .get(...params) as { cnt: number }
  ).cnt;

  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const page = Math.min(totalPages, Math.max(1, Number.isFinite(rawPage) ? Math.floor(rawPage) : 1));
  const offset = (page - 1) * limit;

  const payments = db
    .prepare(
      `SELECT pay.id, pay.order_id, pay.gateway, pay.amount_toman, pay.authority, pay.ref_id,
              pay.card_pan, pay.status, pay.raw_message, pay.verified_at, pay.created_at,
              o.order_number, o.customer_name, o.customer_phone, o.payment_method
       FROM payments pay
       JOIN orders o ON o.id = pay.order_id
       ${whereSql}
       ORDER BY pay.id DESC LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  res.json({ payments, totalCount, page, totalPages });
});

// Discount Codes Management
adminRouter.get('/discounts', (_req, res) => {
  const discounts = db.prepare(`SELECT * FROM discount_codes ORDER BY id DESC`).all();
  res.json({ discounts });
});

adminRouter.post('/discounts', (req, res) => {
  const { code, percentOff, maxUses, minOrderToman } = req.body ?? {};
  if (typeof code !== 'string' || !code.trim()) {
    res.status(400).json({ error: 'کد تخفیف الزامی است.' });
    return;
  }
  const pct = Math.min(90, Math.max(1, Math.round(Number(percentOff) || 10)));
  const uses = Math.max(1, Math.round(Number(maxUses) || 100));
  const minOrd = Math.max(0, Math.round(Number(minOrderToman) || 0));

  try {
    db.prepare(
      `INSERT INTO discount_codes (code, percent_off, max_uses, min_order_toman, is_active) VALUES (?, ?, ?, ?, 1)`
    ).run(code.trim().toUpperCase(), pct, uses, minOrd);
    res.status(201).json({ ok: true });
  } catch {
    res.status(409).json({ error: 'این کد تخفیف قبلاً ثبت شده است.' });
  }
});

adminRouter.patch('/discounts/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'شناسه کد تخفیف معتبر نیست.' });
    return;
  }
  const isActive = req.body?.isActive ? 1 : 0;
  const result = db.prepare(`UPDATE discount_codes SET is_active = ? WHERE id = ?`).run(isActive, id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'کد تخفیف یافت نشد.' });
    return;
  }
  res.json({ ok: true });
});

// Contact Messages Management (Admin Protected)
adminRouter.get('/contact-messages', (req, res) => {
  const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : 'all';
  const unreadOnly = req.query.unread === 'true' || req.query.unread === '1';
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  let sql = `SELECT id, full_name, email, phone, subject, message, status, is_read, admin_note, created_at, updated_at FROM contact_messages WHERE 1=1`;
  const params: Array<string> = [];

  if (statusFilter && statusFilter !== 'all') {
    sql += ` AND status = ?`;
    params.push(statusFilter);
  }
  if (unreadOnly) {
    sql += ` AND is_read = 0`;
  }
  if (query) {
    sql += ` AND (full_name LIKE ? OR email LIKE ? OR subject LIKE ? OR message LIKE ?)`;
    const like = `%${query}%`;
    params.push(like, like, like, like);
  }
  sql += ` ORDER BY id DESC LIMIT 150`;

  const messages = db.prepare(sql).all(...params);
  const unreadRow = db
    .prepare(`SELECT COUNT(*) as cnt FROM contact_messages WHERE is_read = 0`)
    .get() as { cnt: number };

  res.json({
    messages,
    unreadCount: unreadRow?.cnt ?? 0,
  });
});

adminRouter.patch('/contact-messages/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'شناسه پیام معتبر نیست.' });
    return;
  }

  const existing = db
    .prepare(`SELECT id, status, is_read, admin_note FROM contact_messages WHERE id = ?`)
    .get(id) as
    | { id: number; status: string; is_read: number; admin_note: string }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'پیام یافت نشد.' });
    return;
  }

  const allowedStatuses = new Set(['new', 'read', 'in_progress', 'resolved']);
  const nextStatus =
    typeof req.body?.status === 'string' && allowedStatuses.has(req.body.status)
      ? req.body.status
      : existing.status;

  const nextIsRead =
    typeof req.body?.isRead === 'boolean'
      ? req.body.isRead
        ? 1
        : 0
      : nextStatus !== 'new' && existing.is_read === 0
      ? 1
      : existing.is_read;

  const nextNote =
    typeof req.body?.adminNote === 'string'
      ? sanitizePlainText(req.body.adminNote, 1000)
      : existing.admin_note;

  db.prepare(
    `UPDATE contact_messages SET status = ?, is_read = ?, admin_note = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(nextStatus, nextIsRead, nextNote, id);

  const updated = db
    .prepare(
      `SELECT id, full_name, email, phone, subject, message, status, is_read, admin_note, created_at, updated_at
       FROM contact_messages WHERE id = ?`
    )
    .get(id);

  res.json({ message: updated });
});

adminRouter.delete('/contact-messages/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'شناسه پیام معتبر نیست.' });
    return;
  }
  const result = db.prepare(`DELETE FROM contact_messages WHERE id = ?`).run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'پیام یافت نشد.' });
    return;
  }
  res.json({ ok: true });
});

// Store Contact Settings
adminRouter.get('/contact-settings', (_req, res) => {
  res.json({ contactInfo: getStoreContactInfoFromDb() });
});

adminRouter.put('/contact-settings', (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const email = sanitizePlainText(body.email, 160);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'ایمیل تماس واردشده معتبر نیست.' });
    return;
  }

  const saved = saveStoreContactInfoInDb({
    phone: sanitizePlainText(body.phone, 120),
    email,
    address: sanitizePlainText(body.address, 400),
    instagram: sanitizePlainText(body.instagram, 160),
    hours: sanitizePlainText(body.hours, 200),
    responseNote: sanitizePlainText(body.responseNote, 300),
  });

  res.json({ contactInfo: saved });
});

// System Health & SQLite Backup Export
adminRouter.get('/system/health', (_req, res) => {
  res.json({
    db: getDatabaseHealthInfo(),
    env: getEnvAuditSummary(),
  });
});

adminRouter.get('/system/backup', (_req, res) => {
  let backupPath = '';
  try {
    backupPath = createDatabaseBackupFile();
    const downloadName = path.basename(backupPath);
    res.download(backupPath, downloadName, (err) => {
      if (backupPath && fs.existsSync(backupPath)) {
        try {
          fs.unlinkSync(backupPath);
        } catch {
          // ignore cleanup failure
        }
      }
      if (err && !res.headersSent) {
        res.status(500).json({ error: 'خطا در ارسال فایل پشتیبان.' });
      }
    });
  } catch {
    if (backupPath && fs.existsSync(backupPath)) {
      try {
        fs.unlinkSync(backupPath);
      } catch {
        // ignore
      }
    }
    res.status(500).json({ error: 'ایجاد فایل پشتیبان پایگاه داده با خطا مواجه شد.' });
  }
});
