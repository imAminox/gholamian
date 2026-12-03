import crypto from 'node:crypto';
import { Router } from 'express';
import {
  attachAuthContext,
  type AuthedRequest,
  clearSessionCookie,
  createRateLimiter,
  createUserSession,
  extractRawToken,
  hashPassword,
  requireAuth,
  revokeAllUserSessions,
  revokeSessionToken,
  setSessionCookie,
  verifyPassword,
} from '../auth.ts';
import { db, runInTransaction } from '../db.ts';
import { getEnvAuditSummary } from '../env.ts';
import { deliverPasswordRecoveryCode } from '../notifications.ts';
import { getOrCreateCartId, sanitizePlainText } from '../storeService.ts';

export const authRouter = Router();
authRouter.use(attachAuthContext);

const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxAttempts: 20,
  errorMessage: 'تعداد تلاش‌های ورود بیش از حد مجاز است. لطفاً دقایقی دیگر مجدداً تلاش کنید.',
});

const registerLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  maxAttempts: 12,
  errorMessage: 'تعداد درخواست‌های ثبت‌نام بیش از حد مجاز است. لطفاً بعداً تلاش کنید.',
});

const recoveryLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxAttempts: 8,
  errorMessage: 'تعداد درخواست‌های بازیابی رمز بیش از حد مجاز است. لطفاً ۱۵ دقیقه صبر کنید.',
});

function mergeGuestCartIntoUserCart(userId: number, guestKey?: string) {
  if (!guestKey) return;
  const guestCart = db
    .prepare(`SELECT id FROM carts WHERE guest_key = ?`)
    .get(guestKey) as { id: number } | undefined;
  if (!guestCart) return;

  const userCartId = getOrCreateCartId(userId);
  if (!userCartId) return;

  const guestItems = db
    .prepare(
      `SELECT ci.product_id, ci.variant_id, ci.quantity, v.stock_qty, v.is_active as v_active,
              p.is_active as p_active, p.is_archived as p_archived
       FROM cart_items ci
       JOIN product_variants v ON v.id = ci.variant_id
       JOIN products p ON p.id = ci.product_id
       WHERE ci.cart_id = ?`
    )
    .all(guestCart.id) as Array<{
    product_id: string;
    variant_id: number;
    quantity: number;
    stock_qty: number;
    v_active: number;
    p_active: number;
    p_archived: number;
  }>;

  runInTransaction(() => {
    for (const item of guestItems) {
      if (item.v_active !== 1 || item.p_active !== 1 || item.p_archived !== 0 || item.stock_qty <= 0) {
        continue;
      }
      const existing = db
        .prepare(`SELECT id, quantity FROM cart_items WHERE cart_id = ? AND variant_id = ?`)
        .get(userCartId, item.variant_id) as { id: number; quantity: number } | undefined;

      const maxAllowed = Math.min(20, item.stock_qty);
      const mergedQty = Math.min(maxAllowed, (existing?.quantity ?? 0) + item.quantity);
      if (mergedQty <= 0) continue;

      if (existing) {
        db.prepare(`UPDATE cart_items SET quantity = ? WHERE id = ?`).run(
          mergedQty,
          existing.id
        );
      } else {
        db.prepare(
          `INSERT INTO cart_items (cart_id, product_id, variant_id, quantity) VALUES (?, ?, ?, ?)`
        ).run(userCartId, item.product_id, item.variant_id, mergedQty);
      }
    }
    db.prepare(`DELETE FROM carts WHERE id = ?`).run(guestCart.id);
  });
}

authRouter.post('/register', registerLimiter, (req: AuthedRequest, res) => {
  const { email, phone, fullName, password } = req.body ?? {};
  if (
    typeof email !== 'string' ||
    typeof fullName !== 'string' ||
    typeof password !== 'string'
  ) {
    res.status(400).json({ error: 'لطفاً تمام فیلدهای الزامی را وارد کنید.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const cleanName = sanitizePlainText(fullName, 120);
  const cleanPhone = sanitizePlainText(phone, 32);

  if (normalizedEmail.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    res.status(400).json({ error: 'فرمت ایمیل معتبر نیست.' });
    return;
  }
  if (cleanName.length < 2 || cleanName.length > 120) {
    res.status(400).json({ error: 'نام و نام خانوادگی باید بین ۲ تا ۱۲۰ کاراکتر باشد.' });
    return;
  }
  if (cleanPhone && !/^[0-9+\-\s()]{5,32}$/.test(cleanPhone)) {
    res.status(400).json({ error: 'شماره تماس معتبر نیست.' });
    return;
  }
  if (password.length < 6 || password.length > 128) {
    res.status(400).json({ error: 'رمز عبور باید بین ۶ تا ۱۲۸ کاراکتر باشد.' });
    return;
  }

  const existing = db
    .prepare(`SELECT id FROM users WHERE email = ?`)
    .get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'این ایمیل قبلاً ثبت‌نام شده است.' });
    return;
  }

  const passwordHash = hashPassword(password);
  const result = db
    .prepare(
      `INSERT INTO users (email, phone, full_name, password_hash, role) VALUES (?, ?, ?, ?, 'customer')`
    )
    .run(normalizedEmail, cleanPhone, cleanName, passwordHash);

  const userId = Number(result.lastInsertRowid);
  mergeGuestCartIntoUserCart(userId, req.guestKey);
  const session = createUserSession(userId);
  setSessionCookie(res, session.token, session.expiresAt);

  res.status(201).json({
    token: session.token,
    user: {
      id: userId,
      email: normalizedEmail,
      phone: cleanPhone,
      fullName: cleanName,
      role: 'customer',
    },
  });
});

authRouter.post('/login', loginLimiter, (req: AuthedRequest, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'ایمیل و رمز عبور الزامی است.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const row = db
    .prepare(
      `SELECT id, email, phone, full_name, password_hash, role FROM users WHERE email = ?`
    )
    .get(normalizedEmail) as
    | {
        id: number;
        email: string;
        phone: string;
        full_name: string;
        password_hash: string;
        role: 'customer' | 'admin';
      }
    | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'ایمیل یا رمز عبور نادرست است.' });
    return;
  }

  mergeGuestCartIntoUserCart(row.id, req.guestKey);
  const session = createUserSession(row.id);
  setSessionCookie(res, session.token, session.expiresAt);

  res.json({
    token: session.token,
    user: {
      id: row.id,
      email: row.email,
      phone: row.phone,
      fullName: row.full_name,
      role: row.role,
    },
  });
});

authRouter.post('/logout', (req: AuthedRequest, res) => {
  const { token } = extractRawToken(req);
  if (token) {
    revokeSessionToken(token);
  }
  clearSessionCookie(res);
  res.json({ ok: true });
});

authRouter.get('/me', (req: AuthedRequest, res) => {
  if (!req.authUser) {
    res.json({ user: null });
    return;
  }
  res.json({ user: req.authUser });
});

authRouter.put('/profile', requireAuth, (req: AuthedRequest, res) => {
  const userId = req.authUser!.id;
  const { fullName, phone, email } = req.body ?? {};
  const cleanName = sanitizePlainText(fullName, 120);
  if (cleanName.length < 2) {
    res.status(400).json({ error: 'نام و نام خانوادگی معتبر وارد کنید.' });
    return;
  }
  const cleanEmail =
    typeof email === 'string' && email.trim()
      ? email.trim().toLowerCase()
      : req.authUser!.email;
  if (cleanEmail.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    res.status(400).json({ error: 'ایمیل وارد شده معتبر نیست.' });
    return;
  }
  const duplicate = db
    .prepare(`SELECT id FROM users WHERE email = ? AND id != ?`)
    .get(cleanEmail, userId);
  if (duplicate) {
    res.status(409).json({ error: 'این ایمیل برای کاربر دیگری ثبت شده است.' });
    return;
  }

  const cleanPhone = typeof phone === 'string' ? sanitizePlainText(phone, 32) : req.authUser!.phone;
  if (cleanPhone && !/^[0-9+\-\s()]{5,32}$/.test(cleanPhone)) {
    res.status(400).json({ error: 'شماره تماس معتبر نیست.' });
    return;
  }

  db.prepare(
    `UPDATE users SET full_name = ?, phone = ?, email = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(cleanName, cleanPhone, cleanEmail, userId);

  res.json({
    user: {
      ...req.authUser!,
      fullName: cleanName,
      phone: cleanPhone,
      email: cleanEmail,
    },
  });
});

authRouter.post('/change-password', requireAuth, (req: AuthedRequest, res) => {
  const userId = req.authUser!.id;
  const { currentPassword, newPassword } = req.body ?? {};
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
    res.status(400).json({ error: 'رمز فعلی و رمز جدید الزامی است.' });
    return;
  }
  if (newPassword.length < 6 || newPassword.length > 128) {
    res.status(400).json({ error: 'رمز عبور جدید باید بین ۶ تا ۱۲۸ کاراکتر باشد.' });
    return;
  }

  const userRow = db
    .prepare(`SELECT password_hash FROM users WHERE id = ?`)
    .get(userId) as { password_hash: string } | undefined;

  if (!userRow || !verifyPassword(currentPassword, userRow.password_hash)) {
    res.status(400).json({ error: 'رمز عبور فعلی صحیح نیست.' });
    return;
  }

  db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
    hashPassword(newPassword),
    userId
  );
  // Revoke any other active sessions on password rotation
  revokeAllUserSessions(userId, extractRawToken(req).token);

  res.json({ ok: true, messageFa: 'رمز عبور با موفقیت تغییر یافت.' });
});

authRouter.post('/recover-request', recoveryLimiter, async (req, res) => {
  const { email } = req.body ?? {};
  if (typeof email !== 'string' || !email.trim()) {
    res.status(400).json({ error: 'لطفاً ایمیل حساب خود را وارد کنید.' });
    return;
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    res.status(400).json({ error: 'فرمت ایمیل معتبر نیست.' });
    return;
  }

  const envSummary = getEnvAuditSummary();
  const userRow = db
    .prepare(`SELECT id, email, phone, full_name FROM users WHERE email = ?`)
    .get(normalizedEmail) as
    | { id: number; email: string; phone: string; full_name: string }
    | undefined;

  if (userRow) {
    const rawCode = String(crypto.randomInt(100000, 999999));
    const codeHash = crypto.createHash('sha256').update(rawCode).digest('hex');
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    runInTransaction(() => {
      db.prepare(`UPDATE password_resets SET used = 1 WHERE user_id = ? AND used = 0`).run(
        userRow.id
      );
      db.prepare(
        `INSERT INTO password_resets (user_id, code_hash, attempts, expires_at) VALUES (?, ?, 0, ?)`
      ).run(userRow.id, codeHash, expiresAt);
    });

    if (envSummary.recoveryProviderConfigured) {
      await deliverPasswordRecoveryCode({
        email: userRow.email,
        phone: userRow.phone,
        fullName: userRow.full_name,
        code: rawCode,
      });
    }
  }

  res.json({
    ok: true,
    emailProviderConfigured: envSummary.recoveryProviderConfigured,
    recoveryChannel: envSummary.recoveryChannel,
    messageFa: envSummary.recoveryProviderConfigured
      ? 'در صورت وجود حساب کاربری، کد تایید ۶ رقمی بازیابی ارسال شد.'
      : 'درخواست بازیابی ثبت شد. سرویس ارسال ایمیل یا پیامک (SMTP / Resend / Webhook) هنوز روی سرور پیکربندی نشده است؛ برای دریافت کد تایید با پشتیبانی فروشگاه تماس بگیرید.',
  });
});

authRouter.post('/recover-confirm', recoveryLimiter, (req, res) => {
  const { email, code, newPassword } = req.body ?? {};
  if (
    typeof email !== 'string' ||
    typeof code !== 'string' ||
    typeof newPassword !== 'string' ||
    newPassword.length < 6 ||
    newPassword.length > 128
  ) {
    res.status(400).json({ error: 'ایمیل، کد بازیابی و رمز عبور جدید (۶ تا ۱۲۸ کاراکتر) الزامی است.' });
    return;
  }

  const userRow = db
    .prepare(`SELECT id FROM users WHERE email = ?`)
    .get(email.trim().toLowerCase()) as { id: number } | undefined;

  if (!userRow) {
    res.status(400).json({ error: 'کد بازیابی معتبر نیست یا منقضی شده است.' });
    return;
  }

  const resetRow = db
    .prepare(
      `SELECT id, code_hash, attempts, expires_at FROM password_resets
       WHERE user_id = ? AND used = 0
       ORDER BY id DESC LIMIT 1`
    )
    .get(userRow.id) as
    | { id: number; code_hash: string; attempts: number; expires_at: string }
    | undefined;

  if (!resetRow || resetRow.attempts >= 5 || new Date(resetRow.expires_at).getTime() <= Date.now()) {
    if (resetRow && resetRow.attempts >= 5) {
      db.prepare(`UPDATE password_resets SET used = 1 WHERE id = ?`).run(resetRow.id);
    }
    res.status(400).json({ error: 'کد بازیابی معتبر نیست یا منقضی شده است.' });
    return;
  }

  const submittedHash = crypto.createHash('sha256').update(code.trim()).digest('hex');
  const match = crypto.timingSafeEqual(
    Buffer.from(submittedHash, 'hex'),
    Buffer.from(resetRow.code_hash, 'hex')
  );

  if (!match) {
    const nextAttempts = resetRow.attempts + 1;
    db.prepare(
      `UPDATE password_resets SET attempts = ?, used = CASE WHEN ? >= 5 THEN 1 ELSE used END WHERE id = ?`
    ).run(nextAttempts, nextAttempts, resetRow.id);
    res.status(400).json({ error: 'کد بازیابی معتبر نیست یا منقضی شده است.' });
    return;
  }

  runInTransaction(() => {
    db.prepare(`UPDATE password_resets SET used = 1 WHERE id = ?`).run(resetRow.id);
    db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
      hashPassword(newPassword),
      userRow.id
    );
    revokeAllUserSessions(userRow.id);
  });

  res.json({ ok: true, messageFa: 'رمز عبور جدید ثبت شد. اکنون می‌توانید وارد شوید.' });
});

// Customer Shipping Addresses (Strict ownership check)
authRouter.get('/addresses', requireAuth, (req: AuthedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT id, label, recipient_name, phone, province, city, address_line, postal_code, is_default
       FROM shipping_addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC`
    )
    .all(req.authUser!.id);
  res.json({ addresses: rows });
});

authRouter.post('/addresses', requireAuth, (req: AuthedRequest, res) => {
  const userId = req.authUser!.id;
  const { label, recipientName, phone, province, city, addressLine, postalCode, isDefault } =
    req.body ?? {};
  const cleanRecipient = sanitizePlainText(recipientName, 120);
  const cleanPhone = sanitizePlainText(phone, 32);
  const cleanCity = sanitizePlainText(city, 80);
  const cleanAddress = sanitizePlainText(addressLine, 400);

  if (!cleanRecipient || !cleanPhone || !cleanCity || !cleanAddress) {
    res.status(400).json({ error: 'نام تحویل‌گیرنده، شماره تماس، شهر و نشانی الزامی است.' });
    return;
  }

  const created = runInTransaction(() => {
    if (isDefault) {
      db.prepare(`UPDATE shipping_addresses SET is_default = 0 WHERE user_id = ?`).run(userId);
    }
    const r = db
      .prepare(
        `INSERT INTO shipping_addresses
         (user_id, label, recipient_name, phone, province, city, address_line, postal_code, is_default)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        userId,
        sanitizePlainText(label, 50) || 'منزل',
        cleanRecipient,
        cleanPhone,
        sanitizePlainText(province, 60) || 'تهران',
        cleanCity,
        cleanAddress,
        sanitizePlainText(postalCode, 20),
        isDefault ? 1 : 0
      );
    return Number(r.lastInsertRowid);
  });

  res.status(201).json({ id: created });
});

authRouter.put('/addresses/:id', requireAuth, (req: AuthedRequest, res) => {
  const userId = req.authUser!.id;
  const addrId = Number(req.params.id);
  if (!Number.isInteger(addrId) || addrId <= 0) {
    res.status(400).json({ error: 'شناسه آدرس معتبر نیست.' });
    return;
  }

  const existing = db
    .prepare(`SELECT id FROM shipping_addresses WHERE id = ? AND user_id = ?`)
    .get(addrId, userId);
  if (!existing) {
    res.status(404).json({ error: 'آدرس یافت نشد.' });
    return;
  }

  const { label, recipientName, phone, province, city, addressLine, postalCode, isDefault } =
    req.body ?? {};
  const cleanRecipient = sanitizePlainText(recipientName, 120);
  const cleanPhone = sanitizePlainText(phone, 32);
  const cleanCity = sanitizePlainText(city, 80);
  const cleanAddress = sanitizePlainText(addressLine, 400);

  if (!cleanRecipient || !cleanPhone || !cleanCity || !cleanAddress) {
    res.status(400).json({ error: 'نام تحویل‌گیرنده، شماره تماس، شهر و نشانی الزامی است.' });
    return;
  }

  runInTransaction(() => {
    if (isDefault === true) {
      db.prepare(`UPDATE shipping_addresses SET is_default = 0 WHERE user_id = ?`).run(userId);
    }
    db.prepare(
      `UPDATE shipping_addresses
       SET label = ?, recipient_name = ?, phone = ?, province = ?, city = ?, address_line = ?, postal_code = ?,
           is_default = CASE WHEN ? = 1 THEN 1 WHEN ? = 0 THEN 0 ELSE is_default END
       WHERE id = ? AND user_id = ?`
    ).run(
      sanitizePlainText(label, 50) || 'منزل',
      cleanRecipient,
      cleanPhone,
      sanitizePlainText(province, 60) || 'تهران',
      cleanCity,
      cleanAddress,
      sanitizePlainText(postalCode, 20),
      isDefault === true ? 1 : isDefault === false ? 0 : -1,
      isDefault === true ? 1 : isDefault === false ? 0 : -1,
      addrId,
      userId
    );
  });

  res.json({ ok: true });
});

authRouter.patch('/addresses/:id/default', requireAuth, (req: AuthedRequest, res) => {
  const userId = req.authUser!.id;
  const addrId = Number(req.params.id);
  if (!Number.isInteger(addrId) || addrId <= 0) {
    res.status(400).json({ error: 'شناسه آدرس معتبر نیست.' });
    return;
  }

  const existing = db
    .prepare(`SELECT id FROM shipping_addresses WHERE id = ? AND user_id = ?`)
    .get(addrId, userId);
  if (!existing) {
    res.status(404).json({ error: 'آدرس یافت نشد.' });
    return;
  }

  runInTransaction(() => {
    db.prepare(`UPDATE shipping_addresses SET is_default = 0 WHERE user_id = ?`).run(userId);
    db.prepare(`UPDATE shipping_addresses SET is_default = 1 WHERE id = ? AND user_id = ?`).run(
      addrId,
      userId
    );
  });

  res.json({ ok: true });
});

authRouter.delete('/addresses/:id', requireAuth, (req: AuthedRequest, res) => {
  const addrId = Number(req.params.id);
  if (!Number.isInteger(addrId) || addrId <= 0) {
    res.status(400).json({ error: 'شناسه آدرس معتبر نیست.' });
    return;
  }
  const resDel = db
    .prepare(`DELETE FROM shipping_addresses WHERE id = ? AND user_id = ?`)
    .run(addrId, req.authUser!.id);
  if (resDel.changes === 0) {
    res.status(404).json({ error: 'آدرس یافت نشد.' });
    return;
  }
  res.json({ ok: true });
});

// Customer's own order history & detail (Strict ownership check)
authRouter.get('/orders', requireAuth, (req: AuthedRequest, res) => {
  const orders = db
    .prepare(
      `SELECT id, order_number, customer_name, customer_phone, customer_email,
              shipping_province, shipping_city, shipping_address, postal_code,
              subtotal_toman, discount_toman, shipping_toman, total_toman, discount_code,
              status, payment_status, payment_method, tracking_code, created_at
       FROM orders WHERE user_id = ? ORDER BY id DESC`
    )
    .all(req.authUser!.id);
  res.json({ orders });
});

authRouter.get('/orders/:orderNumber', requireAuth, (req: AuthedRequest, res) => {
  const order = db
    .prepare(`SELECT * FROM orders WHERE order_number = ? AND user_id = ?`)
    .get(req.params.orderNumber, req.authUser!.id) as { id: number } | undefined;

  if (!order) {
    res.status(404).json({ error: 'سفارش یافت نشد.' });
    return;
  }

  const items = db
    .prepare(`SELECT * FROM order_items WHERE order_id = ?`)
    .all(order.id);
  const payments = db
    .prepare(
      `SELECT id, gateway, amount_toman, authority, ref_id, card_pan, status, verified_at, created_at
       FROM payments WHERE order_id = ? ORDER BY id DESC`
    )
    .all(order.id);
  const history = db
    .prepare(
      `SELECT status, note_fa, created_at FROM order_status_history WHERE order_id = ? ORDER BY id DESC`
    )
    .all(order.id);

  res.json({ order, items, payments, history });
});
