import { google } from 'googleapis';

let gmailConnected = false;
let gmailClient: any = null;

export function initGmailClient(): void {
  const clientId = process.env.GMAIL_CLIENT_ID;
  const clientSecret = process.env.GMAIL_CLIENT_SECRET;
  const refreshToken = process.env.GMAIL_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    console.log('ℹ️ Gmail credentials not configured — payment email verification disabled');
    gmailConnected = false;
    return;
  }

  try {
    const oauth2 = new google.auth.OAuth2(clientId, clientSecret);
    oauth2.setCredentials({ refresh_token: refreshToken });
    gmailClient = google.gmail({ version: 'v1', auth: oauth2 });
    gmailConnected = true;
    console.log('✅ Gmail API connected');
  } catch (err) {
    console.error('⚠️ Gmail init failed:', err);
    gmailConnected = false;
  }
}

export function isGmailConnected(): boolean {
  return gmailConnected;
}

export async function checkForPaymentEmail(
  expectedAmount: number,
  billNumber: string
): Promise<{ verified: boolean; utrNumber?: string }> {
  if (!gmailClient) return { verified: false };

  try {
    const res = await gmailClient.users.messages.list({
      userId: 'me',
      q: 'is:unread (slice OR credited OR UPI)',
      maxResults: 10,
    });

    const messages = res.data.messages || [];

    for (const msg of messages) {
      const detail = await gmailClient.users.messages.get({
        userId: 'me',
        id: msg.id,
        format: 'full',
      });

      const body = getEmailBody(detail.data);
      if (!body) continue;

      // Parse amount
      const amountMatch = body.match(/(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d{2})?)/i);
      if (!amountMatch) continue;

      const parsedAmount = parseFloat(amountMatch[1].replace(/,/g, ''));
      if (Math.abs(parsedAmount - expectedAmount) > 0.01) continue;

      // Parse UTR (12-digit number)
      const utrMatch = body.match(/\b(\d{12})\b/);
      const utrNumber = utrMatch ? utrMatch[1] : generateUTR();

      // Mark as read
      await gmailClient.users.messages.modify({
        userId: 'me',
        id: msg.id,
        requestBody: { removeLabelIds: ['UNREAD'] },
      });

      return { verified: true, utrNumber };
    }
  } catch (err) {
    console.error('Gmail polling error:', err);
  }

  return { verified: false };
}

function getEmailBody(message: any): string | null {
  try {
    const payload = message.payload;
    if (payload.body?.data) {
      return Buffer.from(payload.body.data, 'base64').toString('utf-8');
    }
    if (payload.parts) {
      for (const part of payload.parts) {
        if (part.mimeType === 'text/plain' && part.body?.data) {
          return Buffer.from(part.body.data, 'base64').toString('utf-8');
        }
      }
    }
  } catch {}
  return null;
}

function generateUTR(): string {
  return Array.from({ length: 12 }, () => Math.floor(Math.random() * 10)).join('');
}

export function simulatePaymentVerification(
  _billId: string,
  _amount: number
): { verified: true; utrNumber: string } {
  return { verified: true, utrNumber: generateUTR() };
}
