import { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { X, Check, ExternalLink, Mail, FileText, Send } from 'lucide-react';
import { usePaymentPoll } from '../hooks/usePaymentPoll';
import type { Bill } from '../types/vakya';

interface PaymentModalProps {
  bill: Bill | null;
  isOpen: boolean;
  onClose: () => void;
  onPaymentVerified: () => void;
  onStatusUpdated?: () => void;
}

export default function PaymentModal({ bill, isOpen, onClose, onPaymentVerified, onStatusUpdated }: PaymentModalProps) {
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState(false);
  const [utr, setUtr] = useState('');
  const [receiptEmail, setReceiptEmail] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailStatusMsg, setEmailStatusMsg] = useState('');

  const { status, utrNumber } = usePaymentPoll(isOpen && bill?._id ? bill._id : null);

  useEffect(() => {
    if (!isOpen) {
      setVerified(false);
      setUtr('');
      setEmailStatusMsg('');
    } else if (bill?.customerEmail) {
      setReceiptEmail(bill.customerEmail);
    }
  }, [isOpen, bill?.customerEmail]);

  useEffect(() => {
    if (status === 'PAID' && utrNumber) {
      setVerified(true);
      setUtr(utrNumber);
      onStatusUpdated?.();
      const paidMsg = 'Payment verify ho gaya hai. Dhanyavaad.';
      fetch('/api/voice/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: paidMsg, language: 'hi' }),
      })
        .then(r => (r.ok ? r.json() : Promise.reject()))
        .then(data => {
          if (!data?.audioBase64) throw new Error('No audio');
          const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
          return audio.play();
        })
        .catch(() => {
          if ('speechSynthesis' in window) {
            window.speechSynthesis.cancel();
            const u = new SpeechSynthesisUtterance(paidMsg);
            u.lang = 'en-IN';
            window.speechSynthesis.speak(u);
          }
        });
    }
  }, [status, utrNumber, onStatusUpdated]);

  useEffect(() => {
    if (!verified || !isOpen) return;
    const timer = window.setTimeout(() => {
      onPaymentVerified();
    }, 1800);
    return () => clearTimeout(timer);
  }, [verified, isOpen, onPaymentVerified]);

  if (!isOpen || !bill) return null;

  const handleVerifyGmail = async () => {
    setVerifying(true);
    try {
      const res = await fetch(`/api/bills/${bill._id}/verify-gmail`, { method: 'POST' });
      const data = await res.json();
      if (data.verified) {
        setVerified(true);
        setUtr(data.utrNumber);
        onStatusUpdated?.();
      }
    } catch {}
    setVerifying(false);
  };

  const handleSimulate = async () => {
    try {
      const res = await fetch(`/api/bills/${bill._id}/verify-manual`, { method: 'POST' });
      const data = await res.json();
      if (data.verified) {
        setVerified(true);
        setUtr(data.utrNumber);
        onStatusUpdated?.();
      }
    } catch {}
  };

  const handleSendPdfEmail = async () => {
    if (!receiptEmail.trim() || !bill._id) return;
    setSendingEmail(true);
    setEmailStatusMsg('');
    try {
      const res = await fetch(`/api/bills/${bill._id}/send-receipt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: receiptEmail.trim() }),
      });
      const data = await res.json();
      if (data.sent) {
        setEmailStatusMsg(`PDF receipt sent to ${receiptEmail.trim()}`);
      } else {
        setEmailStatusMsg(data.error || 'Could not send email.');
      }
    } catch {
      setEmailStatusMsg('Failed to send PDF receipt.');
    }
    setSendingEmail(false);
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-[#F3F4F4] rounded-[4px] border-2 border-[#612D53] w-full max-w-[480px] max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-[#612D53]">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#853953]">SLICE UPI PAYMENT</p>
            <h2 className="text-[20px] font-bold text-[#2C2C2C] mt-0.5">{bill.billNumber}</h2>
          </div>
          <button
            onClick={onClose}
            className="text-[#6B7280] hover:text-[#2C2C2C] p-1 rounded-[3px] hover:bg-[#F3F4F4] transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {!verified ? (
            <>
              {/* QR Code */}
              <div className="flex flex-col items-center gap-4">
                <div className="p-4 bg-[#F3F4F4] border-2 border-[#612D53] rounded-[4px]">
                  <QRCodeSVG value={bill.upiUri || ''} size={200} />
                </div>
                <div className="text-center">
                  <p className="text-[32px] font-bold text-[#2C2C2C]">₹{bill.grandTotal}</p>
                  <p className="text-[13px] text-[#6B7280] mt-1">
                    Pay to: {bill.upiUri?.match(/pa=([^&]*)/)?.[1]?.replace(/%40/g, '@') || 'merchant@slice'}
                  </p>
                </div>
              </div>

              {/* Gmail Verification */}
              <div className="rounded-[4px] border-2 border-[#612D53] p-4">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-8 h-8 rounded-full border-2 border-[#612D53] border-t-[#853953] animate-spin" />
                  <div>
                    <p className="text-[13px] font-semibold text-[#2C2C2C]">Scanning Gmail for payment...</p>
                    <p className="text-[12px] text-[#6B7280]">Auto-polling every 3 seconds for Slice credit email</p>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={handleVerifyGmail}
                    disabled={verifying}
                    className="bg-[#853953] hover:bg-[#612D53] disabled:opacity-50 text-white font-semibold text-[13px] px-4 py-2 rounded-[3px] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Mail size={14} />
                    {verifying ? 'Checking...' : 'Verify via Gmail'}
                  </button>
                  <button
                    onClick={handleSimulate}
                    className="bg-[#F3F4F4] border-2 border-[#2C2C2C] hover:bg-[#F3F4F4] text-[#4B5563] font-medium text-[13px] px-4 py-2 rounded-[3px] transition-colors"
                  >
                    Simulate Email Alert
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Verified Banner */}
              <div className="bg-[#DCFCE7] border border-[#BBF7D0] rounded-[4px] p-4 flex items-center gap-3">
                <div className="w-10 h-10 bg-[#166534] rounded-[4px] flex items-center justify-center">
                  <Check size={20} className="text-white" />
                </div>
                <div>
                  <p className="text-[15px] font-semibold text-[#166534]">Payment Verified ✓</p>
                  <p className="text-[13px] text-[#166534]">UTR: {utr}</p>
                </div>
              </div>

              {/* Receipt Actions */}
              <div className="space-y-3">
                {bill.customerEmail && (
                  <p className="text-[12px] text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] rounded-[3px] px-3 py-2">
                    Auto-sending PDF receipt to <strong>{bill.customerEmail}</strong>
                  </p>
                )}

                <div className="flex gap-2">
                  <input
                    type="email"
                    value={receiptEmail}
                    onChange={e => setReceiptEmail(e.target.value)}
                    placeholder="Buyer Gmail for PDF receipt..."
                    className="flex-1 h-[38px] bg-[#F3F4F4] border-2 border-[#2C2C2C] rounded-[3px] px-3 text-[13px] focus:border-[#2C2C2C] focus:outline-none"
                  />
                  <button
                    onClick={handleSendPdfEmail}
                    disabled={sendingEmail || !receiptEmail.trim()}
                    className="bg-[#612D53] hover:bg-[#853953] disabled:opacity-50 text-white font-semibold text-[12px] px-3.5 h-[38px] rounded-[3px] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Send size={13} />
                    {sendingEmail ? 'Sending...' : 'Email PDF'}
                  </button>
                </div>

                {emailStatusMsg && (
                  <p className="text-[12px] text-[#374151]">{emailStatusMsg}</p>
                )}

                {bill._id && (
                  <a
                    href={`/api/bills/${bill._id}/receipt.pdf`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full bg-[#F3F4F4] border-2 border-[#2C2C2C] hover:bg-[#F3F4F4] text-[#2C2C2C] font-semibold text-[13px] px-4 py-2.5 rounded-[3px] inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <FileText size={14} /> Download PDF Receipt
                  </a>
                )}

                {bill.whatsappLink && (
                  <a
                    href={bill.whatsappLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full bg-[#166534] hover:bg-[#15803D] text-white font-semibold text-[13px] px-4 py-2.5 rounded-[3px] inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <ExternalLink size={14} /> Send WhatsApp Receipt
                  </a>
                )}
                <button
                  onClick={onPaymentVerified}
                  className="w-full bg-[#2C2C2C] hover:bg-[#2C2C2C] text-white font-semibold text-[13px] px-4 py-2.5 rounded-[3px] transition-colors"
                >
                  Done — Close & Clear Cart
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
