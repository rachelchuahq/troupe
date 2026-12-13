import nodemailer from 'nodemailer';

interface InviteRequestBody {
  to?: string;
  recipientName?: string;
  inviterName?: string;
  tripTitle?: string;
  destination?: string;
  dateRange?: string;
  inviteCode?: string;
  inviteLink?: string;
}

export default async function handler(
  req: { method?: string; body?: InviteRequestBody },
  res: {
    status: (code: number) => { json: (body: unknown) => void };
  }
) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailAppPassword = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '');
  const resendKey = process.env.RESEND_API_KEY?.trim();

  if (!((gmailUser && gmailAppPassword) || resendKey)) {
    res.status(503).json({
      ok: false,
      error: 'Email sender not configured (set GMAIL_USER + GMAIL_APP_PASSWORD or RESEND_API_KEY)',
    });
    return;
  }

  const {
    to,
    recipientName,
    inviterName,
    tripTitle,
    destination,
    dateRange,
    inviteCode,
    inviteLink,
  } = req.body ?? {};

  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim())) {
    res.status(400).json({ ok: false, error: 'Valid recipient email is required' });
    return;
  }

  const safeName = recipientName?.trim() || 'there';
  const safeInviter = inviterName?.trim() || 'A friend';
  const safeTrip = tripTitle?.trim() || 'a group trip';
  const safeDest = destination?.trim() ? ` · ${destination.trim()}` : '';
  const safeDates = dateRange?.trim() ? ` (${dateRange.trim()})` : '';
  const safeLink = inviteLink?.trim() || 'https://troupe-mocha.vercel.app/auth';
  const subject = `${safeInviter} invited you to ${safeTrip} on Troupe`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #FAF6EE; padding: 32px 16px; color: #1B4332;">
      <div style="max-width: 480px; margin: 0 auto; background: #FFFFFF; border: 1px solid #D6CCB8; border-radius: 20px; padding: 28px;">
        <p style="margin: 0 0 8px; font-size: 13px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #2D6A4F;">Troupe Invite</p>
        <h1 style="margin: 0 0 12px; font-size: 24px; line-height: 1.25; color: #1B4332;">You're invited to ${safeTrip}</h1>
        <p style="margin: 0 0 20px; font-size: 15px; line-height: 1.5; color: #455A4F;">
          Hi ${safeName}, ${safeInviter} added you to <strong>${safeTrip}${safeDest}${safeDates}</strong> on Troupe.
        </p>
        ${
          inviteCode
            ? `<div style="background: #F4EFE4; border-radius: 12px; padding: 12px 16px; margin-bottom: 20px;">
                 <div style="font-size: 12px; color: #524A3E; margin-bottom: 4px;">Invite code</div>
                 <div style="font-family: monospace; font-size: 18px; font-weight: 700; color: #1B4332;">${inviteCode}</div>
               </div>`
            : ''
        }
        <a href="${safeLink}" style="display: inline-block; background: #1B4332; color: #FAF6EE; text-decoration: none; font-weight: 600; font-size: 15px; padding: 14px 22px; border-radius: 12px;">
          Join trip on Troupe
        </a>
      </div>
    </div>
  `;

  try {
    if (resendKey) {
      const from = process.env.RESEND_FROM_EMAIL?.trim() || 'Troupe <onboarding@resend.dev>';
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [to.trim()],
          subject,
          html,
        }),
      });

      const data = (await response.json()) as { id?: string; message?: string };
      if (!response.ok) {
        console.error('Resend send-invite error:', response.status, data);
        res.status(response.status).json({ ok: false, error: data.message || 'Resend API error' });
        return;
      }

      res.status(200).json({ ok: true, id: data.id, provider: 'resend' });
      return;
    }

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

      const info = await transporter.sendMail({
        from: `Troupe <${gmailUser}>`,
        to: to.trim(),
        subject,
        html,
      });

      res.status(200).json({ ok: true, id: info.messageId, provider: 'gmail' });
      return;
    }
  } catch (err) {
    console.error('send-invite error:', err);
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to send invite email',
    });
  }
}
