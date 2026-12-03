import net from 'node:net';
import tls from 'node:tls';
import { getCleanEnv, isValidHttpsWebhookUrl } from './env.ts';

export interface RecoveryDeliveryResult {
  providerConfigured: boolean;
  delivered: boolean;
  channel: 'resend' | 'smtp' | 'webhook' | 'sms' | 'none';
  error?: string;
}

async function sendViaResend(toEmail: string, fullName: string, code: string): Promise<RecoveryDeliveryResult> {
  const apiKey = getCleanEnv('RESEND_API_KEY');
  const from = getCleanEnv('RESEND_FROM') || 'Gholamian Atelier <no-reply@gholamian.ir>';
  if (!apiKey) {
    return { providerConfigured: false, delivered: false, channel: 'none' };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [toEmail],
        subject: 'کد بازیابی رمز عبور — خانه پوشاک غلامیان',
        text: `سلام ${fullName || 'کاربر گرامی'}،\n\nکد تایید ۶ رقمی بازیابی رمز عبور شما در فروشگاه غلامیان: ${code}\nاین کد به مدت ۱۵ دقیقه معتبر است.\n\nاگر شما این درخواست را ثبت نکرده‌اید، این پیام را نادیده بگیرید.`,
      }),
    });
    if (!res.ok) {
      return {
        providerConfigured: true,
        delivered: false,
        channel: 'resend',
        error: `Resend responded with status ${res.status}`,
      };
    }
    return { providerConfigured: true, delivered: true, channel: 'resend' };
  } catch (err) {
    return {
      providerConfigured: true,
      delivered: false,
      channel: 'resend',
      error: err instanceof Error ? err.message : 'Resend request failed',
    };
  }
}

function sendViaSmtpSocket(
  host: string,
  port: number,
  user: string,
  pass: string,
  from: string,
  to: string,
  subject: string,
  textBody: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    const useImplicitTls = port === 465;
    let settled = false;
    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      try {
        socket?.destroy();
      } catch {
        // ignore
      }
      if (err) reject(err);
      else resolve();
    };

    let socket: net.Socket | tls.TLSSocket = useImplicitTls
      ? tls.connect({ host, port, servername: host, timeout: 6000 })
      : net.connect({ host, port, timeout: 6000 });

    const steps: Array<{ expectPrefix: string; command: string | null }> = [
      { expectPrefix: '220', command: `EHLO gholamian.local` },
      ...(user && pass
        ? [
            { expectPrefix: '250', command: `AUTH LOGIN` },
            { expectPrefix: '334', command: Buffer.from(user).toString('base64') },
            { expectPrefix: '334', command: Buffer.from(pass).toString('base64') },
            { expectPrefix: '235', command: `MAIL FROM:<${from}>` },
          ]
        : [{ expectPrefix: '250', command: `MAIL FROM:<${from}>` }]),
      { expectPrefix: '250', command: `RCPT TO:<${to}>` },
      { expectPrefix: '250', command: `DATA` },
      {
        expectPrefix: '354',
        command: [
          `From: ${from}`,
          `To: ${to}`,
          `Subject: =?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`,
          `MIME-Version: 1.0`,
          `Content-Type: text/plain; charset=UTF-8`,
          `Content-Transfer-Encoding: base64`,
          ``,
          Buffer.from(textBody, 'utf8').toString('base64'),
          `.`,
        ].join('\r\n'),
      },
      { expectPrefix: '250', command: `QUIT` },
      { expectPrefix: '221', command: null },
    ];

    let stepIdx = 0;
    let buffer = '';

    const handleData = (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        if (!line) continue;
        // Wait for final line of multi-line SMTP response (space after 3-digit code)
        if (/^\d{3}-/.test(line)) continue;
        const step = steps[stepIdx];
        if (!step) {
          finish();
          return;
        }
        if (!line.startsWith(step.expectPrefix)) {
          finish(new Error(`SMTP unexpected response at step ${stepIdx}: ${line}`));
          return;
        }
        stepIdx += 1;
        if (step.command === null) {
          finish();
          return;
        }
        socket.write(`${step.command}\r\n`);
      }
    };

    socket.on('data', handleData);
    socket.on('timeout', () => finish(new Error('SMTP connection timed out')));
    socket.on('error', (err) => finish(err));
  });
}

async function sendViaSmtp(toEmail: string, fullName: string, code: string): Promise<RecoveryDeliveryResult> {
  const host = getCleanEnv('SMTP_HOST');
  if (!host) return { providerConfigured: false, delivered: false, channel: 'none' };

  const port = Number(getCleanEnv('SMTP_PORT') || '465') || 465;
  const user = getCleanEnv('SMTP_USER');
  const pass = getCleanEnv('SMTP_PASS');
  const from = getCleanEnv('SMTP_FROM') || user || 'no-reply@gholamian.ir';

  try {
    await sendViaSmtpSocket(
      host,
      port,
      user,
      pass,
      from,
      toEmail,
      'کد بازیابی رمز عبور — فروشگاه غلامیان',
      `سلام ${fullName || 'کاربر گرامی'}،\n\nکد تایید ۶ رقمی بازیابی رمز عبور شما: ${code}\nمدت اعتبار: ۱۵ دقیقه`
    );
    return { providerConfigured: true, delivered: true, channel: 'smtp' };
  } catch (err) {
    return {
      providerConfigured: true,
      delivered: false,
      channel: 'smtp',
      error: err instanceof Error ? err.message : 'SMTP delivery error',
    };
  }
}

export async function deliverPasswordRecoveryCode(params: {
  email: string;
  phone: string;
  fullName: string;
  code: string;
}): Promise<RecoveryDeliveryResult> {
  if (getCleanEnv('RESEND_API_KEY')) {
    return sendViaResend(params.email, params.fullName, params.code);
  }

  if (getCleanEnv('SMTP_HOST')) {
    return sendViaSmtp(params.email, params.fullName, params.code);
  }

  const emailWebhook = isValidHttpsWebhookUrl(getCleanEnv('RECOVERY_WEBHOOK_URL'));
  if (emailWebhook) {
    try {
      const res = await fetch(emailWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'password_recovery',
          email: params.email,
          fullName: params.fullName,
          code: params.code,
          expiresInMinutes: 15,
        }),
      });
      return {
        providerConfigured: true,
        delivered: res.ok,
        channel: 'webhook',
        error: res.ok ? undefined : `Webhook returned ${res.status}`,
      };
    } catch (err) {
      return {
        providerConfigured: true,
        delivered: false,
        channel: 'webhook',
        error: err instanceof Error ? err.message : 'Webhook request failed',
      };
    }
  }

  const smsWebhook = isValidHttpsWebhookUrl(getCleanEnv('SMS_WEBHOOK_URL'));
  if (smsWebhook && params.phone) {
    try {
      const res = await fetch(smsWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'password_recovery_sms',
          phone: params.phone,
          fullName: params.fullName,
          code: params.code,
          expiresInMinutes: 15,
        }),
      });
      return {
        providerConfigured: true,
        delivered: res.ok,
        channel: 'sms',
        error: res.ok ? undefined : `SMS webhook returned ${res.status}`,
      };
    } catch (err) {
      return {
        providerConfigured: true,
        delivered: false,
        channel: 'sms',
        error: err instanceof Error ? err.message : 'SMS webhook failed',
      };
    }
  }

  return {
    providerConfigured: false,
    delivered: false,
    channel: 'none',
  };
}
