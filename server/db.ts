import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { getCleanEnv } from './env.ts';

const DEFAULT_DATA_DIR = path.resolve(process.cwd(), 'data');
const CONFIGURED_DATA_DIR = getCleanEnv('DATA_DIR');
const DATA_DIR = CONFIGURED_DATA_DIR
  ? path.resolve(CONFIGURED_DATA_DIR)
  : DEFAULT_DATA_DIR;

const CONFIGURED_DB_PATH = getCleanEnv('DB_PATH');
const RESOLVED_DB_PATH = CONFIGURED_DB_PATH
  ? path.resolve(CONFIGURED_DB_PATH)
  : path.join(DATA_DIR, 'gholamian.db');

const CONFIGURED_UPLOAD_DIR = getCleanEnv('UPLOAD_DIR');
const UPLOAD_DIR = CONFIGURED_UPLOAD_DIR
  ? path.resolve(CONFIGURED_UPLOAD_DIR)
  : path.join(DATA_DIR, 'uploads');

for (const dir of [path.dirname(RESOLVED_DB_PATH), UPLOAD_DIR]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export const DATA_DIRECTORY = DATA_DIR;
export const DB_PATH = RESOLVED_DB_PATH;
export const UPLOADS_DIRECTORY = UPLOAD_DIR;

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    phone TEXT DEFAULT '',
    full_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS password_resets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS shipping_addresses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    label TEXT NOT NULL DEFAULT 'منزل',
    recipient_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    province TEXT NOT NULL DEFAULT 'تهران',
    city TEXT NOT NULL,
    address_line TEXT NOT NULL,
    postal_code TEXT DEFAULT '',
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    chapter_number TEXT NOT NULL,
    label_en TEXT NOT NULL,
    label_fa TEXT NOT NULL,
    tagline_en TEXT NOT NULL,
    description_en TEXT NOT NULL,
    showcase_image TEXT NOT NULL,
    material_note TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    category_id TEXT NOT NULL REFERENCES categories(id),
    sub_type_en TEXT NOT NULL,
    sub_type_fa TEXT NOT NULL,
    name_en TEXT NOT NULL,
    name_fa TEXT NOT NULL,
    description_en TEXT NOT NULL,
    fabric_fa TEXT NOT NULL,
    fit_fa TEXT NOT NULL,
    price_toman INTEGER NOT NULL CHECK (price_toman >= 0),
    discount_price_toman INTEGER DEFAULT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    is_featured INTEGER NOT NULL DEFAULT 0,
    is_archived INTEGER NOT NULL DEFAULT 0,
    stock_note_fa TEXT NOT NULL DEFAULT 'موجود',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS product_images (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    focus_class TEXT NOT NULL DEFAULT 'origin-center scale-100',
    is_primary INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS product_variants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    size TEXT NOT NULL,
    color_name_fa TEXT NOT NULL,
    color_hex TEXT NOT NULL DEFAULT '#171614',
    sku TEXT NOT NULL UNIQUE,
    stock_qty INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
    low_stock_threshold INTEGER NOT NULL DEFAULT 3,
    is_active INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS inventory_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    variant_id INTEGER NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    delta_qty INTEGER NOT NULL,
    previous_qty INTEGER NOT NULL,
    new_qty INTEGER NOT NULL,
    reason TEXT NOT NULL,
    reference_id TEXT DEFAULT '',
    actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS carts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    guest_key TEXT UNIQUE,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS cart_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cart_id INTEGER NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    variant_id INTEGER NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(cart_id, variant_id)
  );

  CREATE TABLE IF NOT EXISTS discount_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    percent_off INTEGER NOT NULL CHECK (percent_off > 0 AND percent_off <= 90),
    max_uses INTEGER NOT NULL DEFAULT 1000,
    used_count INTEGER NOT NULL DEFAULT 0,
    min_order_toman INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    expires_at TEXT DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_number TEXT NOT NULL UNIQUE,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    guest_key TEXT DEFAULT '',
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    customer_email TEXT DEFAULT '',
    shipping_province TEXT NOT NULL DEFAULT 'تهران',
    shipping_city TEXT NOT NULL,
    shipping_address TEXT NOT NULL,
    postal_code TEXT DEFAULT '',
    subtotal_toman INTEGER NOT NULL,
    discount_toman INTEGER NOT NULL DEFAULT 0,
    shipping_toman INTEGER NOT NULL DEFAULT 0,
    total_toman INTEGER NOT NULL,
    discount_code TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (
      status IN ('pending', 'paid', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded')
    ),
    payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (
      payment_status IN ('pending', 'paid', 'failed', 'refunded')
    ),
    payment_method TEXT NOT NULL DEFAULT 'zarinpal',
    tracking_code TEXT DEFAULT '',
    stock_reserved INTEGER NOT NULL DEFAULT 0,
    stock_restored INTEGER NOT NULL DEFAULT 0,
    reserved_until TEXT DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL,
    variant_id INTEGER NOT NULL,
    product_name_fa TEXT NOT NULL,
    size TEXT NOT NULL,
    color_name_fa TEXT NOT NULL,
    unit_price_toman INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    line_total_toman INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    gateway TEXT NOT NULL DEFAULT 'zarinpal',
    amount_toman INTEGER NOT NULL,
    authority TEXT UNIQUE,
    ref_id TEXT DEFAULT '',
    card_pan TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (
      status IN ('pending', 'verified', 'failed', 'cancelled')
    ),
    raw_message TEXT DEFAULT '',
    verified_at TEXT DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS order_status_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    status TEXT NOT NULL,
    note_fa TEXT NOT NULL,
    changed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS contact_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT DEFAULT '',
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'read', 'in_progress', 'resolved')),
    is_read INTEGER NOT NULL DEFAULT 0,
    admin_note TEXT DEFAULT '',
    sender_ip_hash TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS store_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// Safe additive schema migrations preserving all existing data
const resetCols = db.prepare(`PRAGMA table_info(password_resets)`).all() as Array<{ name: string }>;
if (!resetCols.some((c) => c.name === 'attempts')) {
  db.exec(`ALTER TABLE password_resets ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0`);
}

const orderCols = db.prepare(`PRAGMA table_info(orders)`).all() as Array<{ name: string }>;
const orderColNames = new Set(orderCols.map((c) => c.name));
if (!orderColNames.has('guest_key')) {
  db.exec(`ALTER TABLE orders ADD COLUMN guest_key TEXT DEFAULT ''`);
}
if (!orderColNames.has('stock_reserved')) {
  db.exec(`ALTER TABLE orders ADD COLUMN stock_reserved INTEGER NOT NULL DEFAULT 0`);
}
if (!orderColNames.has('stock_restored')) {
  db.exec(`ALTER TABLE orders ADD COLUMN stock_restored INTEGER NOT NULL DEFAULT 0`);
}
if (!orderColNames.has('reserved_until')) {
  db.exec(`ALTER TABLE orders ADD COLUMN reserved_until TEXT DEFAULT NULL`);
}

// Helpful indices for checkout concurrency sweeps and admin filters
db.exec(`
  CREATE INDEX IF NOT EXISTS idx_orders_reservation ON orders(status, payment_method, stock_reserved, stock_restored, reserved_until);
  CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, id DESC);
  CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id, id DESC);
  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
`);

export function runInTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback error if transaction already aborted
    }
    throw err;
  }
}

export function createDatabaseBackupFile(): string {
  const backupName = `gholamian-backup-${new Date().toISOString().replace(/[:.]/g, '-')}-${crypto.randomBytes(3).toString('hex')}.db`;
  const targetPath = path.join(os.tmpdir(), backupName);
  if (fs.existsSync(targetPath)) {
    fs.unlinkSync(targetPath);
  }
  const escaped = targetPath.replace(/'/g, "''");
  try {
    db.exec(`VACUUM INTO '${escaped}'`);
  } catch {
    db.exec(`PRAGMA wal_checkpoint(TRUNCATE)`);
    fs.copyFileSync(DB_PATH, targetPath);
  }
  return targetPath;
}

export function getDatabaseHealthInfo() {
  let dbSizeBytes = 0;
  try {
    dbSizeBytes = fs.statSync(DB_PATH).size;
  } catch {
    dbSizeBytes = 0;
  }

  let uploadedFilesCount = 0;
  try {
    uploadedFilesCount = fs.readdirSync(UPLOADS_DIRECTORY).length;
  } catch {
    uploadedFilesCount = 0;
  }

  const counts = {
    users: (db.prepare(`SELECT COUNT(*) as c FROM users`).get() as { c: number }).c,
    categories: (db.prepare(`SELECT COUNT(*) as c FROM categories`).get() as { c: number }).c,
    products: (db.prepare(`SELECT COUNT(*) as c FROM products WHERE is_archived = 0`).get() as { c: number }).c,
    variants: (db.prepare(`SELECT COUNT(*) as c FROM product_variants`).get() as { c: number }).c,
    orders: (db.prepare(`SELECT COUNT(*) as c FROM orders`).get() as { c: number }).c,
    payments: (db.prepare(`SELECT COUNT(*) as c FROM payments`).get() as { c: number }).c,
  };

  return {
    dbPath: DB_PATH,
    uploadsDirectory: UPLOADS_DIRECTORY,
    dbSizeBytes,
    uploadedFilesCount,
    customDataDirConfigured: Boolean(getCleanEnv('DATA_DIR') || getCleanEnv('DB_PATH')),
    ephemeralWarning: !(getCleanEnv('DATA_DIR') || getCleanEnv('DB_PATH')),
    counts,
  };
}
