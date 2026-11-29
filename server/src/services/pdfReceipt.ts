import PDFDocument from 'pdfkit';

export function generateBillPdfBuffer(bill: any): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: 'A4', margin: 48 });
      const chunks: Buffer[] = [];

      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const storeName = process.env.STORE_NAME || 'Vakya — MandiLens FPO';
      const createdAt = bill.createdAt ? new Date(bill.createdAt) : new Date();
      const dateStr = createdAt.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

      // Header
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#DC2626').text('VAKYA • MANDILENS COLLECTIVE RECEIPT');
      doc.moveDown(0.2);
      doc.font('Helvetica-Bold').fontSize(20).fillColor('#0A0A0A').text(storeName);
      doc.font('Helvetica').fontSize(10).fillColor('#6B7280').text(`Bill No: ${bill.billNumber}   |   Date: ${dateStr}`);

      doc.moveDown(0.8);
      doc.moveTo(48, doc.y).lineTo(547, doc.y).strokeColor('#E5E7EB').lineWidth(1).stroke();
      doc.moveDown(0.8);

      // Buyer & Payment Info
      const statusLabel =
        bill.status === 'PAID'
          ? 'PAID'
          : bill.status === 'KHATA_LOGGED'
            ? 'KHATA (CREDIT)'
            : 'PENDING PAYMENT';

      doc.font('Helvetica-Bold').fontSize(10).fillColor('#64748B').text('BUYER DETAILS');
      doc.moveDown(0.2);
      doc.font('Helvetica-Bold').fontSize(12).fillColor('#0A0A0A').text(bill.customerName || 'Walk-in Buyer');
      if (bill.customerPhone) {
        doc.font('Helvetica').fontSize(10).fillColor('#374151').text(`Phone: ${bill.customerPhone}`);
      }
      if (bill.customerEmail) {
        doc.font('Helvetica').fontSize(10).fillColor('#374151').text(`Email: ${bill.customerEmail}`);
      }

      doc.moveDown(0.6);
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#64748B').text('PAYMENT STATUS');
      doc.moveDown(0.2);
      doc
        .font('Helvetica-Bold')
        .fontSize(11)
        .fillColor(bill.status === 'PAID' ? '#166534' : '#92400E')
        .text(`${statusLabel}  (${bill.paymentMode || 'CASH'})`);
      if (bill.utrNumber) {
        doc.font('Helvetica').fontSize(10).fillColor('#374151').text(`UTR / Reference: ${bill.utrNumber}`);
      }

      doc.moveDown(1);

      // Items Table Header
      const tableTop = doc.y;
      doc.rect(48, tableTop, 499, 24).fill('#F8FAFC');
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#64748B');
      doc.text('PRODUCE LOT', 56, tableTop + 7, { width: 210 });
      doc.text('QTY', 270, tableTop + 7, { width: 70, align: 'right' });
      doc.text('RATE', 350, tableTop + 7, { width: 80, align: 'right' });
      doc.text('TOTAL', 440, tableTop + 7, { width: 98, align: 'right' });

      let y = tableTop + 30;
      const items = Array.isArray(bill.items) ? bill.items : [];

      for (const item of items) {
        if (item.qty <= 0) continue;
        doc.font('Helvetica').fontSize(10).fillColor('#0A0A0A');
        doc.text(item.name || item.sku, 56, y, { width: 210 });
        doc.text(`${item.qty} ${item.unit || 'kg'}`, 270, y, { width: 70, align: 'right' });
        doc.text(`Rs. ${Number(item.unitPrice || 0).toFixed(2)}`, 350, y, { width: 80, align: 'right' });
        doc.font('Helvetica-Bold').text(`Rs. ${Number(item.total || 0).toFixed(2)}`, 440, y, { width: 98, align: 'right' });

        y += 22;
        doc.moveTo(48, y - 4).lineTo(547, y - 4).strokeColor('#F3F4F6').lineWidth(0.5).stroke();
      }

      doc.y = y + 10;

      // Totals
      doc.moveTo(320, doc.y).lineTo(547, doc.y).strokeColor('#E5E7EB').lineWidth(1).stroke();
      doc.moveDown(0.5);

      const subtotal = Number(bill.billSubtotal || 0);
      const prevKhata = Number(bill.previousKhata || 0);
      const grandTotal = Number(bill.grandTotal || subtotal + prevKhata);

      doc.font('Helvetica').fontSize(10).fillColor('#4B5563');
      doc.text(`Subtotal:`, 320, doc.y, { width: 110, align: 'right', continued: false });
      doc.text(`Rs. ${subtotal.toFixed(2)}`, 440, doc.y - 12, { width: 98, align: 'right' });

      if (prevKhata > 0) {
        doc.moveDown(0.3);
        doc.fillColor('#92400E').text(`Previous Khata:`, 320, doc.y, { width: 110, align: 'right' });
        doc.text(`+ Rs. ${prevKhata.toFixed(2)}`, 440, doc.y - 12, { width: 98, align: 'right' });
      }

      doc.moveDown(0.5);
      doc.moveTo(320, doc.y).lineTo(547, doc.y).strokeColor('#0A0A0A').lineWidth(1).stroke();
      doc.moveDown(0.4);
      doc.font('Helvetica-Bold').fontSize(13).fillColor('#0A0A0A');
      doc.text(`Grand Total:`, 320, doc.y, { width: 110, align: 'right' });
      doc.text(`Rs. ${grandTotal.toFixed(2)}`, 440, doc.y - 15, { width: 98, align: 'right' });

      doc.moveDown(2);
      doc.font('Helvetica').fontSize(9).fillColor('#9CA3AF').text(
        'Generated automatically by Vakya — MandiLens FPO Market Intelligence & Collective Selling Platform.',
        48,
        doc.y,
        { align: 'center', width: 499 }
      );

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
