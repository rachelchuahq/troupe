export interface SignupRecord {
  firstName: string;
  lastName: string;
  email: string;
  signedUpAt?: string;
}

const SHEETS_WEBHOOK_URL = import.meta.env.VITE_GOOGLE_SHEETS_WEBHOOK_URL as string | undefined;

/**
 * Appends a verified sign-up row (First Name, Last Name, Email, Timestamp)
 * to the configured Google Apps Script Web App / webhook URL.
 * Never throws so authentication flow is never blocked.
 */
export async function recordSignupToGoogleSheet(record: SignupRecord): Promise<boolean> {
  if (!SHEETS_WEBHOOK_URL) return false;

  try {
    await fetch(SHEETS_WEBHOOK_URL, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        firstName: record.firstName.trim(),
        lastName: record.lastName.trim(),
        email: record.email.trim(),
        signedUpAt: record.signedUpAt ?? new Date().toISOString(),
      }),
    });
    return true;
  } catch {
    return false;
  }
}
