import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';
import { getAdminPasscode, getConfiguredAppUrl, getSessionSecret } from './env.ts';

const SESSION_COOKIE_NAME = 'gholamian_session';
const SESSION_TTL_DAYS = 14;

export interface AuthUser {
  id: number;
  email: string;
  phone: string;
  fullName: string;
  role: 'customer' | 'admin';
}

export interface AuthedRequest extends Request {
  authUser?: AuthUser;
  guestKey?: string;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const originalBuf = Buffer.from(originalHex, 'hex');
  if (derivedBuf.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, originalBuf);
}

function hashSessionToken(rawToken: string): string {
  const { secret } = getSessionSecret();
  return crypto.createHmac('sha256', secret).update(rawToken).digest('hex');
}

export function createUserSession(userId: number): { token: string; expiresAt: string } {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(token);
  const expiresDate = new Date(Date.now() + SESSION_TTL_DAYS * 86400 * 1000);
  const expiresAt = expiresDate.toISOString();

  db.prepare(
    `INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (?, ?, ?)`
  ).run(userId, tokenHash, expiresAt);

  return { token, expiresAt };
}

export function revokeSessionToken(rawToken: string) {
  const tokenHash = hashSessionToken(rawToken);
  db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
}

export function revokeAllUserSessions(userId: number, keepRawToken?: string | null) {
  if (keepRawToken) {
    const keepHash = hashSessionToken(keepRawToken);
    db.prepare(`DELETE FROM sessions WHERE user_id = ? AND token_hash != ?`).run(
      userId,
      keepHash
    );
    return;
  }
  db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(userId);
}

export function setSessionCookie(res: Response, token: string, expiresAt: string) {
  const maxAgeSec = Math.max(
    60,
    Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)
  );
  // Emit HttpOnly; Secure; SameSite=None; Partitioned for iframe compatibility
  const cookieParts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
  ];
  res.append('Set-Cookie', cookieParts.join('; '));
}

export function clearSessionCookie(res: Response) {
  res.append(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function parseCookies(headerValue: string | undefined): Record<string, string> {
  if (!headerValue) return {};
  const result: Record<string, string> = {};
  for (const part of headerValue.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

export function extractRawToken(req: Request): { token: string | null; source: 'bearer' | 'cookie' | null } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, source: 'bearer' };
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return { token: cookies[SESSION_COOKIE_NAME], source: 'cookie' };
  }
  return { token: null, source: null };
}

function isSameOriginMutation(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }
  const origin = req.headers.origin;
  const forwardedHost =
    typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim()
      : '';
  const host = forwardedHost || (typeof req.headers.host === 'string' ? req.headers.host.trim() : '');
  if (origin && host) {
    try {
      const parsed = new URL(origin);
      return parsed.host === host;
    } catch {
      return false;
    }
  }
  if (req.headers.referer && host) {
    try {
      if (new URL(req.headers.referer).host !== host) return false;
    } catch {
      return false;
    }
  }
  return Boolean(req.headers['x-requested-with']);
}

export function resolveAuthUserFromRequest(req: Request): AuthUser | null {
  const { token, source } = extractRawToken(req);
  if (!token) return null;

  if (source === 'cookie' && !isSameOriginMutation(req)) {
    return null;
  }

  const tokenHash = hashSessionToken(token);
  const row = db
    .prepare(
      `
      SELECT u.id, u.email, u.phone, u.full_name, u.role, s.expires_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
    `
    )
    .get(tokenHash) as
    | {
        id: number;
        email: string;
        phone: string;
        full_name: string;
        role: 'customer' | 'admin';
        expires_at: string;
      }
    | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
    return null;
  }

  return {
    id: row.id,
    email: row.email,
    phone: row.phone,
    fullName: row.full_name,
    role: row.role,
  };
}

export function attachAuthContext(
  req: AuthedRequest,
  _res: Response,
  next: NextFunction
) {
  const user = resolveAuthUserFromRequest(req);
  if (user) {
    req.authUser = user;
  }
  const guestHeader = req.headers['x-guest-cart-key'];
  if (typeof guestHeader === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(guestHeader)) {
    req.guestKey = guestHeader;
  }
  next();
}

export function requireAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
) {
  if (!req.authUser) {
    res.status(401).json({ error: 'برای ادامه لازم است وارد حساب کاربری خود شوید.' });
    return;
  }
  next();
}

export function requireAdmin(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
) {
  if (!req.authUser || req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'دسترسی غیرمجاز: فقط مدیر فروشگاه مجاز است.' });
    return;
  }
  next();
}

export function isAdminBootstrapped(): boolean {
  const row = db
    .prepare(`SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'`)
    .get() as { cnt: number };
  return Boolean(row && row.cnt > 0);
}

export function hasEnvAdminPasscode(): boolean {
  return getAdminPasscode().length > 0;
}

export function verifyEnvAdminPasscode(input: string): boolean {
  const expected = getAdminPasscode();
  if (!expected) return false;
  const a = Buffer.from(input);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createRateLimiter(options: {
  windowMs: number;
  maxAttempts: number;
  errorMessage: string;
}) {
  const buckets = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${clientIp}:${req.baseUrl}${req.path}`;
    const cutoff = now - options.windowMs;
    const recent = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);

    if (recent.length >= options.maxAttempts) {
      res.status(429).json({ error: options.errorMessage });
      return;
    }

    recent.push(now);
    buckets.set(key, recent);

    if (buckets.size > 2000) {
      for (const [k, list] of buckets.entries()) {
        if (list.every((ts) => ts <= cutoff)) {
          buckets.delete(k);
        }
      }
    }
    next();
  };
}

export function isValidSafeImageUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 512) return false;
  if (/^\/uploads\/[a-zA-Z0-9._-]+$/.test(trimmed)) return true;
  if (/^\/src\/assets\/images\/[a-zA-Z0-9._-]+$/.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function buildSafeCallbackBaseUrl(req: Request): string {
  const configuredOrigin = getConfiguredAppUrl();
  if (configuredOrigin) {
    return configuredOrigin;
  }

  const forwardedHost =
    typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim()
      : '';
  const rawHost =
    forwardedHost || (typeof req.headers.host === 'string' ? req.headers.host.trim() : '');
  const safeHost = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(rawHost) ? rawHost : 'localhost:3000';

  const forwardedProto =
    typeof req.headers['x-forwarded-proto'] === 'string'
      ? req.headers['x-forwarded-proto'].split(',')[0].trim().toLowerCase()
      : '';
  const proto = forwardedProto === 'http' || forwardedProto === 'https'
    ? forwardedProto
    : req.protocol === 'https'
    ? 'https'
    : 'http';

  return `${proto}://${safeHost}`;
}
