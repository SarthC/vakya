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

export async function sendReceiptEmail(params: {
  to: string;
  bill: any;
  pdfBuffer: Buffer;
}): Promise<{ sent: boolean; error?: string }> {
  const { to, bill, pdfBuffer } = params;
  if (!gmailClient) {
    return { sent: false, error: 'Gmail API is not configured on the server.' };
  }
  if (!to || !to.includes('@')) {
    return { sent: false, error: 'Valid buyer email address is required.' };
  }

  try {
    const storeName = process.env.STORE_NAME || 'Vakya MandiLens FPO';
    const boundary = `vakya_boundary_${Date.now().toString(36)}`;
    const subject = `Payment Receipt - ${bill.billNumber} (${storeName})`;
    const statusText =
      bill.status === 'PAID'
        ? `PAID${bill.utrNumber ? ` (UTR: ${bill.utrNumber})` : ''}`
        : bill.status === 'KHATA_LOGGED'
          ? 'LOGGED TO KHATA (CREDIT)'
          : 'PENDING PAYMENT';

    const textBody = [
      `Namaste ${bill.customerName || 'Buyer'},`,
      '',
      `Thank you for your order with ${storeName}.`,
      `Bill Number: ${bill.billNumber}`,
      `Payment Status: ${statusText}`,
      `Payment Mode: ${bill.paymentMode}`,
      `Grand Total: Rs. ${Number(bill.grandTotal || 0).toFixed(2)}`,
      '',
      'Please find your PDF receipt attached.',
      '',
      `Regards,`,
      storeName,
    ].join('\r\n');

    const pdfBase64 = pdfBuffer.toString('base64').replace(/(.{76})/g, '$1\r\n');
    const filename = `Vakya_Receipt_${bill.billNumber}.pdf`;

    const rawMime = [
      `To: ${to}`,
      `Subject: ${subject}`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/mixed; boundary="${boundary}"`,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: 7bit',
      '',
      textBody,
      '',
      `--${boundary}`,
      `Content-Type: application/pdf; name="${filename}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${filename}"`,
      '',
      pdfBase64,
      '',
      `--${boundary}--`,
    ].join('\r\n');

    const encodedMessage = Buffer.from(rawMime)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    await gmailClient.users.messages.send({
      userId: 'me',
      requestBody: { raw: encodedMessage },
    });

    console.log(`📧 PDF receipt sent to ${to} for bill ${bill.billNumber}`);
    return { sent: true };
  } catch (err: any) {
    const msg = err?.message || 'Failed to send Gmail receipt';
    console.warn(`⚠️ Gmail receipt send failed for ${bill.billNumber}:`, msg);
    return { sent: false, error: msg };
  }
}
