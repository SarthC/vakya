export interface BillForReceipt {
  billNumber: string;
  customerName: string;
  customerPhone?: string;
  items: Array<{ name: string; qty: number; unit: string; unitPrice: number; total: number }>;
  billSubtotal: number;
  previousKhata: number;
  grandTotal: number;
  paymentMode: string;
  status: string;
  utrNumber?: string;
}

export function buildReceiptText(bill: BillForReceipt): string {
  const lines: string[] = [
    `🧾 *${process.env.STORE_NAME || 'Vakya General Store'}*`,
    `Bill: ${bill.billNumber}`,
    `Customer: ${bill.customerName}`,
    '',
    '*Items:*',
  ];

  for (const item of bill.items) {
    lines.push(`▸ ${item.name} × ${item.qty} ${item.unit} = ₹${item.total}`);
  }

  lines.push('');
  lines.push(`Subtotal: ₹${bill.billSubtotal}`);
  if (bill.previousKhata > 0) {
    lines.push(`Previous Khata: ₹${bill.previousKhata}`);
  }
  lines.push(`*Grand Total: ₹${bill.grandTotal}*`);
  lines.push(`Payment: ${bill.paymentMode}`);
  lines.push(`Status: ${bill.status}`);
  if (bill.utrNumber) {
    lines.push(`UTR: ${bill.utrNumber}`);
  }
  lines.push('');
  lines.push('Thank you! 🙏');

  return lines.join('\n');
}

export function buildWhatsAppReceiptLink(bill: BillForReceipt): string {
  const phone = bill.customerPhone || '';
  const text = encodeURIComponent(buildReceiptText(bill));
  return `https://wa.me/${phone.startsWith('+') ? phone.slice(1) : `91${phone}`}?text=${text}`;
}
