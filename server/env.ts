import crypto from 'node:crypto';

const PLACEHOLDER_PATTERNS = [
  /^your_/i,
  /^my_/i,
  /^change_me/i,
  /^replace_me/i,
  /^example/i,
  /^placeholder/i,
  /^xxxx/i,
  /^00000000-0000-0000-0000-000000000000$/,
];

export function isPlaceholderValue(raw: string | undefined | null): boolean {
  if (!raw) return true;
  const trimmed = raw.trim().replace(/^["']|["']$/g, '');
  if (!trimmed) return true;
  return PLACEHOLDER_PATTERNS.some((re) => re.test(trimmed));
}

export function getCleanEnv(name: string): string {
  const raw = process.env[name];
  if (!raw) return '';
  const trimmed = raw.trim().replace(/^["']|["']$/g, '');
  if (isPlaceholderValue(trimmed)) return '';
  return trimmed;
}

export function isValidHttpsWebhookUrl(rawUrl: string): string | null {
  if (!rawUrl || isPlaceholderValue(rawUrl)) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.startsWith('169.254.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.')
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

// Ephemeral fallback ONLY for local dev/test when SESSION_SECRET isn't configured
const FALLBACK_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

export function getSessionSecret(): { secret: string; configured: boolean } {
  const configuredVal = getCleanEnv('SESSION_SECRET');
  if (configuredVal && configuredVal.length >= 16) {
    return { secret: configuredVal, configured: true };
  }
  return { secret: FALLBACK_SESSION_SECRET, configured: false };
}

export function getAdminPasscode(): string {
  return getCleanEnv('ADMIN_PASSCODE');
}

export function getZarinpalEnv() {
  const merchantId = getCleanEnv('ZARINPAL_MERCHANT_ID');
  const sandbox = process.env.ZARINPAL_SANDBOX !== 'false';
  const baseHost = sandbox
    ? 'https://sandbox.zarinpal.com'
    : 'https://payment.zarinpal.com';

  // Zarinpal merchant ID is a 36-char UUID; in sandbox/testing allow >= 8 chars if explicitly provided
  const configured = merchantId.length >= 8;

  return {
    configured,
    merchantId,
    sandbox,
    requestUrl: `${baseHost}/pg/v4/payment/request.json`,
    verifyUrl: `${baseHost}/pg/v4/payment/verify.json`,
    startPayPrefix: `${baseHost}/pg/StartPay/`,
  };
}

export function getConfiguredAppUrl(): string {
  const raw = getCleanEnv('APP_URL');
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    // ignore invalid URL
  }
  return '';
}

export interface EnvAuditSummary {
  nodeEnv: string;
  sessionSecretConfigured: boolean;
  adminPasscodeConfigured: boolean;
  zarinpalConfigured: boolean;
  zarinpalSandbox: boolean;
  appUrlConfigured: boolean;
  appUrl: string;
  dataDirConfigured: boolean;
  recoveryProviderConfigured: boolean;
  recoveryChannel: 'smtp' | 'resend' | 'webhook' | 'sms' | 'none';
  warnings: string[];
}

export function getEnvAuditSummary(): EnvAuditSummary {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const sessionSecretConfigured = getSessionSecret().configured;
  const adminPasscodeConfigured = getAdminPasscode().length > 0;
  const zp = getZarinpalEnv();
  const appUrl = getConfiguredAppUrl();
  const appUrlConfigured = appUrl.length > 0;
  const dataDirConfigured = getCleanEnv('DATA_DIR').length > 0 || getCleanEnv('DB_PATH').length > 0;

  let recoveryChannel: EnvAuditSummary['recoveryChannel'] = 'none';
  if (getCleanEnv('RESEND_API_KEY')) recoveryChannel = 'resend';
  else if (getCleanEnv('SMTP_HOST')) recoveryChannel = 'smtp';
  else if (isValidHttpsWebhookUrl(getCleanEnv('RECOVERY_WEBHOOK_URL'))) recoveryChannel = 'webhook';
  else if (isValidHttpsWebhookUrl(getCleanEnv('SMS_WEBHOOK_URL'))) recoveryChannel = 'sms';

  const warnings: string[] = [];
  if (!sessionSecretConfigured) {
    warnings.push(
      'SESSION_SECRET is missing or uses a placeholder; sessions will reset across server restarts.'
    );
  }
  if (!zp.configured) {
    warnings.push(
      'ZARINPAL_MERCHANT_ID is not configured; online payments run in pending-only fallback mode.'
    );
  }
  if (!appUrlConfigured && nodeEnv === 'production') {
    warnings.push(
      'APP_URL is not configured with a valid origin for production payment callbacks.'
    );
  }
  if (!dataDirConfigured) {
    warnings.push(
      'DATA_DIR / DB_PATH is not pinned to an external persistent volume (using local ./data directory).'
    );
  }
  if (recoveryChannel === 'none') {
    warnings.push(
      'No email or SMS provider (SMTP_HOST / RESEND_API_KEY / RECOVERY_WEBHOOK_URL / SMS_WEBHOOK_URL) is configured for password recovery.'
    );
  }

  return {
    nodeEnv,
    sessionSecretConfigured,
    adminPasscodeConfigured,
    zarinpalConfigured: zp.configured,
    zarinpalSandbox: zp.sandbox,
    appUrlConfigured,
    appUrl,
    dataDirConfigured,
    recoveryProviderConfigured: recoveryChannel !== 'none',
    recoveryChannel,
    warnings,
  };
}

export function logStartupEnvironmentDiagnostics() {
  const audit = getEnvAuditSummary();
  if (audit.warnings.length > 0) {
    console.warn('[GHOLAMIAN ENV DIAGNOSTICS]');
    for (const w of audit.warnings) {
      console.warn(` - ${w}`);
    }
  }
}
