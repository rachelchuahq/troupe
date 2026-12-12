import crypto from 'node:crypto';
import nodemailer from 'nodemailer';

interface OtpRequestBody {
  action?: 'send' | 'verify' | 'reset';
  email?: string;
  firstName?: string;
  code?: string;
  challengeToken?: string;
  newPassword?: string;
}

function getSigningSecret(): string {
  return (
    process.env.OTP_SECRET ||
    process.env.GMAIL_APP_PASSWORD ||
    process.env.RESEND_API_KEY ||
    'troupe-otp-dev-secret'
  );
}

function signChallenge(email: string, code: string, expiresAt: number): string {
  const payload = `${email.toLowerCase()}:${code}:${expiresAt}`;
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('hex');
  return `${expiresAt}.${sig}`;
}

function verifyChallenge(email: string, code: string, challengeToken: string): { ok: boolean; error?: string } {
  const parts = challengeToken.split('.');
  if (parts.length !== 2) {
    return { ok: false, error: 'Invalid verification session. Please request a new code.' };
  }
  const expiresAt = Number(parts[0]);
  if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) {
    return { ok: false, error: 'Verification code has expired. Please request a new code.' };
  }
  const expected = signChallenge(email, code, expiresAt);
  const expectedSig = expected.split('.')[1] ?? '';
  const providedSig = parts[1] ?? '';
  if (expectedSig.length !== providedSig.length) {
    return { ok: false, error: 'Invalid verification code.' };
  }
  const match = crypto.timingSafeEqual(Buffer.from(expectedSig), Buffer.from(providedSig));
  if (!match) {
    return { ok: false, error: 'Invalid verification code.' };
  }
  return { ok: true };
}

export default async function handler(
  req: { method?: string; body?: OtpRequestBody },
  res: {
    status: (code: number) => { json: (body: unknown) => void };
  }
) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  const { action, email, firstName, code, challengeToken, newPassword } = req.body ?? {};
  const trimmedEmail = (email ?? '').trim().toLowerCase();

  if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    res.status(400).json({ ok: false, error: 'Valid email address is required.' });
    return;
  }

  if (action === 'verify') {
    const trimmedCode = (code ?? '').trim();
    if (!trimmedCode || !challengeToken) {
      res.status(400).json({ ok: false, error: 'Verification code is required.' });
      return;
    }
    const check = verifyChallenge(trimmedEmail, trimmedCode, challengeToken);
    if (!check.ok) {
      res.status(400).json({ ok: false, error: check.error });
      return;
    }
    res.status(200).json({ ok: true });
    return;
  }

  if (action === 'reset') {
    const trimmedCode = (code ?? '').trim();
    if (!trimmedCode || !challengeToken) {
      res.status(400).json({ ok: false, error: 'Verification code is required.' });
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      res.status(400).json({ ok: false, error: 'New password must be at least 6 characters.' });
      return;
    }
    const check = verifyChallenge(trimmedEmail, trimmedCode, challengeToken);
    if (!check.ok) {
      res.status(400).json({ ok: false, error: check.error });
      return;
    }

    const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL)?.replace(/\/+$/, '');
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!supabaseUrl || !serviceRoleKey) {
      res.status(503).json({
        ok: false,
        error: 'Password reset requires SUPABASE_SERVICE_ROLE_KEY in Vercel environment variables.',
      });
      return;
    }

    try {
      const listRes = await fetch(
        `${supabaseUrl}/auth/v1/admin/users?email=${encodeURIComponent(trimmedEmail)}`,
        {
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
          },
        }
      );
      const listData = (await listRes.json()) as {
        users?: Array<{ id: string; email?: string }>;
        msg?: string;
      };
      const matchedUser = listData.users?.find(
        (u) => u.email?.toLowerCase() === trimmedEmail
      );
      if (!matchedUser) {
        res.status(404).json({ ok: false, error: 'No account found with that email.' });
        return;
      }

      const updateRes = await fetch(`${supabaseUrl}/auth/v1/admin/users/${matchedUser.id}`, {
        method: 'PUT',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ password: newPassword }),
      });
      if (!updateRes.ok) {
        const errData = (await updateRes.json().catch(() => ({}))) as { msg?: string; message?: string };
        res.status(updateRes.status).json({
          ok: false,
          error: errData.msg || errData.message || 'Could not update password.',
        });
        return;
      }

      res.status(200).json({ ok: true });
    } catch (err) {
      console.error('password reset error:', err);
      res.status(500).json({ ok: false, error: 'Failed to reset password.' });
    }
    return;
  }

  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailAppPassword = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '');
  const resendKey = process.env.RESEND_API_KEY?.trim();

  if (!((gmailUser && gmailAppPassword) || resendKey)) {
    res.status(503).json({
      ok: false,
      error: 'Email sender not configured on server (GMAIL_USER + GMAIL_APP_PASSWORD)',
    });
    return;
  }

  const otpCode = String(crypto.randomInt(100000, 1000000));
  const expiresAt = Date.now() + 10 * 60 * 1000;
  const token = signChallenge(trimmedEmail, otpCode, expiresAt);
  const safeName = firstName?.trim() || 'there';

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #FAF6EE; padding: 32px 16px; color: #1B4332;">
      <div style="max-width: 460px; margin: 0 auto; background: #FFFFFF; border: 1px solid #D6CCB8; border-radius: 20px; padding: 28px;">
        <p style="margin: 0 0 8px; font-size: 13px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #2D6A4F;">Troupe Verification</p>
        <h1 style="margin: 0 0 12px; font-size: 22px; color: #1B4332;">Hi ${safeName}, verify your email</h1>
        <p style="margin: 0 0 18px; font-size: 15px; line-height: 1.5; color: #455A4F;">
          Enter this 6-digit code in Troupe to finish creating your account. It expires in 10 minutes.
        </p>
        <div style="background: #F4EFE4; border-radius: 14px; padding: 16px; text-align: center; font-family: monospace; font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #1B4332;">
          ${otpCode}
        </div>
      </div>
    </div>
  `;

  try {
    if (gmailUser && gmailAppPassword) {
      const transporter = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 587,
        secure: false,
        auth: {
          user: gmailUser,
          pass: gmailAppPassword,
        },
      });
      await transporter.sendMail({
        from: `Troupe <${gmailUser}>`,
        to: trimmedEmail,
        subject: `${otpCode} is your Troupe verification code`,
        html,
      });
      res.status(200).json({ ok: true, challengeToken: token });
      return;
    }

    if (resendKey) {
      const from = process.env.RESEND_FROM_EMAIL || 'Troupe <onboarding@resend.dev>';
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [trimmedEmail],
          subject: `${otpCode} is your Troupe verification code`,
          html,
        }),
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        res.status(response.status).json({ ok: false, error: data.message || 'Resend API error' });
        return;
      }
      res.status(200).json({ ok: true, challengeToken: token });
      return;
    }
  } catch (err) {
    console.error('send-otp error:', err);
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to send verification code',
    });
  }
}
