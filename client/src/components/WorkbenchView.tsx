import { useState, useCallback, useEffect, useRef } from 'react';
import { Mic, MicOff, Play, Volume2, ArrowRightLeft, ShoppingCart, Send, Plus, Trash2, UserCheck, Radio, Languages, RefreshCw, UserPlus, FileText } from 'lucide-react';
import PageHeader from './PageHeader';
import KpiStrip from './KpiStrip';
import PaymentModal from './PaymentModal';
import { useVoiceEngine } from '../hooks/useVoiceEngine';
import type { DashboardSummary, BillItem, Bill, AgentResponse, Product, AgentLanguage, MandiRateRecord } from '../types/vakya';

interface WorkbenchViewProps {
  dashboard: DashboardSummary | null;
  onRefresh: () => void;
  onOpenMandi?: () => void;
}

type InputMode = 'voice' | 'quick' | 'text';

const SCENARIOS_BY_LANG: Record<AgentLanguage, string[]> = {
  hi: [
    'FreshMart buyer ke liye 100 kilo pyaaz, 50 kilo tamatar, aur 20 kilo hapus aam',
    'Haan Kesar aam add kar do',
    '800 rupaye tempo bhada aur 150 rupaye mandi hamali kharch mein likh do',
    'Aaj ka net realization kitna hua?',
  ],
  en: [
    'Add 100 kg red onion, 50 kg tomato, and 20 kg alphonso mango for FreshMart buyer',
    'Yes add Kesar mango instead',
    'Log 800 rupees tempo transport and 150 rupees mandi hamali expense',
    'What is today net farmer realization?',
  ],
  mr: [
    'FreshMart buyer साठी १०० किलो कांदा, ५० किलो टोमॅटो आणि २० किलो हापूस आंबा द्या',
    'हो केसर आंबा जोडा',
    '८०० रुपये टेम्पो भाडे आणि १५० रुपये मंडी हमाली खर्च लिहा',
    'आजची शेतकऱ्यांची निव्वळ कमाई किती झाली?',
  ],
};

const LANGUAGE_OPTIONS: Array<{ id: AgentLanguage; label: string }> = [
  { id: 'en', label: 'English' },
  { id: 'hi', label: 'हिंदी' },
  { id: 'mr', label: 'मराठी' },
];

function detectPaymentModeFromText(text: string): 'UPI' | 'CASH' | 'KHATA' | null {
  const lower = text.toLowerCase().trim();
  const isKhata =
    /\b(khata|udhaar|udhar|credit)\b/i.test(lower) ||
    lower.includes('in khata') ||
    /उधार|उधारी|खाते|खात्यात|खता/.test(text);
  if (isKhata) return 'KHATA';

  // Marathi/Hindi STT often transcribes spoken "UPI" as "यूपीआय", "रुपया", or "रूपया"
  const isUpi =
    /\b(upi|qr|slice|online|rupya|rupyaa)\b/i.test(lower) ||
    /you\s*pay/i.test(lower) ||
    /यूपीआय|यूपीआई|यू\s*पी\s*आय|रुपया|रूपया|क्यू\s*आर|क्यूआर|स्लाईस|स्लाइस|ऑनलाईन|ऑनलाइन|स्कॅन/.test(text);
  if (isUpi) return 'UPI';

  const isCash =
    /\b(paid|cash|nagad|rokh)\b/i.test(lower) ||
    /रोख|रोकड|नगद|नकद|पेड|कॅश|कैश/.test(text);
  if (isCash) return 'CASH';

  return null;
}

export default function WorkbenchView({ dashboard, onRefresh, onOpenMandi }: WorkbenchViewProps) {
  const [inputMode, setInputMode] = useState<InputMode>('voice');
  const [language, setLanguage] = useState<AgentLanguage>('hi');
  const languageRef = useRef<AgentLanguage>(language);
  languageRef.current = language;
  const [handsFree, setHandsFree] = useState(true);
  const [textInput, setTextInput] = useState('');
  const [selectedScenario, setSelectedScenario] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [ttsReply, setTtsReply] = useState('');
  const [cart, setCart] = useState<BillItem[]>([]);
  const [previousKhata, setPreviousKhata] = useState(0);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [showManualBuyer, setShowManualBuyer] = useState(false);
  const [manualBuyerName, setManualBuyerName] = useState('');
  const [manualBuyerPhone, setManualBuyerPhone] = useState('');
  const [manualBuyerEmail, setManualBuyerEmail] = useState('');
  const [savingBuyer, setSavingBuyer] = useState(false);
  const [buyerFormError, setBuyerFormError] = useState('');
  const [lastReceiptBill, setLastReceiptBill] = useState<Bill | null>(null);
  const [bannerReceiptEmail, setBannerReceiptEmail] = useState('');
  const [sendingBannerEmail, setSendingBannerEmail] = useState(false);
  const [bannerEmailMsg, setBannerEmailMsg] = useState('');
  const [currentBill, setCurrentBill] = useState<Bill | null>(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [awaitingPaymentMode, setAwaitingPaymentMode] = useState(false);
  const awaitingPaymentRef = useRef(false);
  awaitingPaymentRef.current = awaitingPaymentMode;
  const [billStage, setBillStage] = useState<
    'IDLE' | 'AWAITING_CUSTOMER_NAME' | 'AWAITING_CUSTOMER_PHONE' | 'AWAITING_CUSTOMER_EMAIL' | 'ADDING_PRODUCTS' | 'AWAITING_PAYMENT_MODE'
  >('IDLE');
  const billStageRef = useRef(billStage);
  billStageRef.current = billStage;

  // Manual quick-add fallback state
  const [catalog, setCatalog] = useState<Product[]>([]);
  const [manualSku, setManualSku] = useState('');
  const [manualQty, setManualQty] = useState('1');
  const [mandiRates, setMandiRates] = useState<MandiRateRecord[]>([]);
  const [mandiSource, setMandiSource] = useState<'AGMARKNET_LIVE' | 'APMC_REFERENCE'>('APMC_REFERENCE');
  const [loadingMandi, setLoadingMandi] = useState(false);

  const loadMandiRates = useCallback(() => {
    setLoadingMandi(true);
    fetch('/api/mandi/prices')
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data.records)) setMandiRates(data.records);
        if (data.source) setMandiSource(data.source);
      })
      .catch(() => {})
      .finally(() => setLoadingMandi(false));
  }, []);

  useEffect(() => {
    fetch('/api/inventory')
      .then(r => r.json())
      .then((data: Product[]) => {
        setCatalog(data);
        if (data.length > 0) setManualSku(data[0].sku);
      })
      .catch(() => {});
    loadMandiRates();
  }, [loadMandiRates]);

  const cartRef = useRef<BillItem[]>([]);
  cartRef.current = cart;

  const customerRef = useRef({ customerName: '', customerPhone: '', customerEmail: '', previousKhata: 0 });
  customerRef.current = { customerName, customerPhone, customerEmail, previousKhata };

  const handleCheckoutRef = useRef<(mode: 'UPI' | 'CASH' | 'KHATA') => Promise<void>>(async () => {});

  const executeCommandRef = useRef<(cmd: string) => Promise<void>>(async () => {});

  const { isListening, isSpeaking, transcript, startListening, stopListening, speak } = useVoiceEngine({
    handsFree,
    language,
    onFinalTranscript: useCallback((finalText: string) => {
      executeCommandRef.current(finalText);
    }, []),
  });

  const handleCheckout = useCallback(
    async (paymentMode: 'UPI' | 'CASH' | 'KHATA') => {
      const activeCart = cartRef.current;
      const validItems = activeCart.filter(i => i.qty > 0);
      if (validItems.length === 0) {
        const msg = 'Cart khaali hai. Pehle items add karein.';
        setTtsReply(msg);
        speak(msg);
        return;
      }

      const billSubtotal = validItems.reduce((sum, item) => sum + item.total, 0);
      const prevKhata = customerRef.current.previousKhata || 0;
      const grandTotal = billSubtotal + prevKhata;

      try {
        const res = await fetch('/api/bills/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerName: customerRef.current.customerName || 'Walk-in',
            customerPhone: customerRef.current.customerPhone || undefined,
            customerEmail: customerRef.current.customerEmail || undefined,
            items: validItems,
            billSubtotal,
            previousKhata: prevKhata,
            grandTotal,
            paymentMode,
          }),
        });
        if (!res.ok) {
          throw new Error('Checkout failed');
        }
        const bill: Bill = await res.json();
        setCurrentBill(bill);

        if (paymentMode === 'UPI') {
          setShowPaymentModal(true);
          setBillStage('IDLE');
          const lang = languageRef.current;
          const upiMsg =
            lang === 'en'
              ? `Slice UPI QR is ready. Total ${grandTotal} rupees.`
              : lang === 'mr'
                ? `Slice UPI QR तयार आहे. एकूण ${grandTotal} रुपये.`
                : `Slice UPI QR ready hai. Total ${grandTotal} rupaye.`;
          speak(upiMsg);
        } else {
          const lang = languageRef.current;
          const emailNote = bill.emailReceiptSent && bill.customerEmail
            ? ` PDF receipt sent to ${bill.customerEmail}.`
            : '';
          const msg =
            lang === 'en'
              ? `Order ${bill.billNumber} marked as ${paymentMode === 'CASH' ? 'PAID' : 'Credit'}. Total ${grandTotal} rupees.${emailNote}`
              : lang === 'mr'
                ? `ऑर्डर ${bill.billNumber} ${paymentMode === 'CASH' ? 'PAID' : 'उधार'} म्हणून नोंदवली आहे. एकूण ${grandTotal} रुपये.${emailNote}`
                : `Bill ${bill.billNumber} ${paymentMode === 'CASH' ? 'PAID mark' : 'Khata mein add'} ho gaya hai. Total ${grandTotal} rupaye.${emailNote}`;
          setTtsReply(msg);
          speak(msg);
          setLastReceiptBill(bill);
          setBannerReceiptEmail(bill.customerEmail || '');
          setBannerEmailMsg('');
          setCart([]);
          setCustomerName('');
          setCustomerPhone('');
          setCustomerEmail('');
          setPreviousKhata(0);
          setBillStage('IDLE');
          onRefresh();
        }
      } catch {
        const errMsg = 'Checkout mein error aa gaya. Dobara try karein.';
        setTtsReply(errMsg);
        speak(errMsg);
      }
    },
    [speak, onRefresh]
  );

  handleCheckoutRef.current = handleCheckout;

  const executeCommand = useCallback(
    async (command: string) => {
      if (!command.trim()) return;

      // Fast-path when Vakya just asked for payment mode
      if (awaitingPaymentRef.current) {
        const fastMode = detectPaymentModeFromText(command);
        if (fastMode) {
          setAwaitingPaymentMode(false);
          setBillStage('IDLE');
          await handleCheckoutRef.current(fastMode);
          return;
        }
      }

      setIsProcessing(true);

      try {
        const customerStep =
          billStageRef.current === 'AWAITING_CUSTOMER_NAME'
            ? 'NAME'
            : billStageRef.current === 'AWAITING_CUSTOMER_PHONE'
              ? 'PHONE'
              : billStageRef.current === 'AWAITING_CUSTOMER_EMAIL'
                ? 'EMAIL'
                : undefined;

        const res = await fetch('/api/agent/command', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            transcript: command,
            currentCart: cartRef.current,
            customerStep,
            pendingCustomerName: customerRef.current.customerName || undefined,
            pendingCustomerPhone: customerRef.current.customerPhone || undefined,
            language: languageRef.current,
          }),
        });
        const data: AgentResponse = await res.json();

        if (data.intent === 'ASK_PAYMENT_MODE') {
          const validItems = cartRef.current.filter(i => i.qty > 0);
          if (validItems.length === 0) {
            const emptyMsg = 'Cart khaali hai. Pehle items add karein.';
            setTtsReply(emptyMsg);
            speak(emptyMsg);
          } else {
            setAwaitingPaymentMode(true);
            setBillStage('AWAITING_PAYMENT_MODE');
            const askMsg = data.ttsReply || 'Ok, bill final ho gaya hai. Payment mode batao.';
            setTtsReply(askMsg);
            speak(askMsg);
          }
          return;
        }

        setAwaitingPaymentMode(false);
        setTtsReply(data.ttsReply);
        speak(data.ttsReply);

        if (data.customerName) {
          setCustomerName(data.customerName);
          setManualBuyerName(data.customerName);
        }
        if (data.customerPhone) {
          setCustomerPhone(data.customerPhone);
          setManualBuyerPhone(data.customerPhone);
        }
        if (data.customerEmail) {
          setCustomerEmail(data.customerEmail);
          setManualBuyerEmail(data.customerEmail);
        }
        if (typeof data.previousKhata === 'number') setPreviousKhata(data.previousKhata);

        if (data.customerStepNext === 'PHONE') {
          setBillStage('AWAITING_CUSTOMER_PHONE');
          setShowManualBuyer(true);
        } else if (data.customerStepNext === 'EMAIL') {
          setBillStage('AWAITING_CUSTOMER_EMAIL');
          setShowManualBuyer(true);
        } else if (data.customerStepNext === 'DONE') {
          setBillStage('ADDING_PRODUCTS');
        } else if (data.customerName && (billStageRef.current === 'AWAITING_CUSTOMER_NAME' || billStageRef.current === 'IDLE')) {
          setBillStage('ADDING_PRODUCTS');
        }

        if (data.intent === 'CLEAR_CART') {
          setCart([]);
          setCustomerName('');
          setCustomerPhone('');
          setCustomerEmail('');
          setPreviousKhata(0);
          setBillStage('AWAITING_CUSTOMER_NAME');
        } else if (data.intent === 'REMOVE_ITEM') {
          setCart(prev => {
            if (data.removeSku) {
              return prev.filter(i => i.sku !== data.removeSku);
            }
            return prev.slice(0, -1);
          });
        } else if (data.intent === 'SWAP_SUBSTITUTE' && data.validatedCart) {
          setCart(prev => {
            const withoutOut = prev.filter(pi => pi.stockStatus !== 'OUT_OF_STOCK');
            const merged = [...withoutOut];
            for (const ni of data.validatedCart!) {
              const existingIdx = merged.findIndex(m => m.sku === ni.sku);
              if (existingIdx !== -1) {
                const newQty = merged[existingIdx].qty + ni.qty;
                merged[existingIdx] = {
                  ...merged[existingIdx],
                  qty: newQty,
                  total: newQty * merged[existingIdx].unitPrice,
                };
              } else {
                merged.push(ni);
              }
            }
            return merged;
          });
        } else if (data.intent === 'CREATE_BILL' && data.validatedCart) {
          // Incrementally merge new items into existing cart
          setCart(prev => {
            const merged = [...prev];
            for (const ni of data.validatedCart!) {
              const existingIdx = merged.findIndex(m => m.sku === ni.sku);
              if (existingIdx !== -1) {
                if (ni.stockStatus === 'OUT_OF_STOCK') {
                  merged[existingIdx] = ni;
                } else {
                  const newQty = Math.min(ni.availableQty, merged[existingIdx].qty + ni.qty);
                  merged[existingIdx] = {
                    ...ni,
                    qty: newQty,
                    total: newQty * ni.unitPrice,
                    stockStatus: newQty < merged[existingIdx].qty + ni.qty ? 'LOW_STOCK' : ni.stockStatus,
                  };
                }
              } else {
                merged.push(ni);
              }
            }
            return merged;
          });
        } else if (data.intent === 'CHECKOUT_BILL') {
          const detectedFromSpeech = detectPaymentModeFromText(command);
          const rawMode = (data.paymentMode || '').toUpperCase();
          const mode: 'UPI' | 'CASH' | 'KHATA' | null =
            detectedFromSpeech ||
            (rawMode === 'UPI' || rawMode === 'CASH' || rawMode === 'KHATA'
              ? (rawMode as 'UPI' | 'CASH' | 'KHATA')
              : null);
          if (mode) {
            await handleCheckoutRef.current(mode);
          }
        } else if (data.intent === 'LOG_EXPENSE' && data.expense) {
          await fetch('/api/expenses', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data.expense),
          });
          onRefresh();
        } else if (data.intent === 'KHATA_PAYMENT' && data.khataPayment) {
          const custRes = await fetch('/api/customers');
          const customers = await custRes.json();
          const cust = customers.find((c: any) =>
            c.name.toLowerCase().includes(data.khataPayment!.customerName.toLowerCase())
          );
          if (cust) {
            await fetch(`/api/customers/${cust.phone}/repayment`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ amount: data.khataPayment.amount }),
            });
            onRefresh();
          }
        } else if (data.intent === 'RESTOCK_ITEM' && data.restock) {
          await fetch(`/api/inventory/${data.restock.matchedSku}/restock`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ addQty: data.restock.addQty }),
          });
          onRefresh();
        }
      } catch {
        const errMsg = 'Server se connect nahi ho paya. Please check connection.';
        setTtsReply(errMsg);
        speak(errMsg);
      } finally {
        setIsProcessing(false);
      }
    },
    [speak, onRefresh]
  );

  executeCommandRef.current = executeCommand;

  const handleManualAdd = () => {
    const product = catalog.find(p => p.sku === manualSku);
    const qty = parseFloat(manualQty) || 1;
    if (!product || qty <= 0) return;

    if (product.stockQty === 0) {
      const msg = `${product.name} out of stock hai.`;
      setTtsReply(msg);
      speak(msg);
      return;
    }

    const clampedQty = Math.min(qty, product.stockQty);
    const status: BillItem['stockStatus'] = clampedQty < qty ? 'LOW_STOCK' : 'OK';

    setCart(prev => {
      const idx = prev.findIndex(i => i.sku === product.sku);
      if (idx !== -1) {
        const updatedQty = Math.min(product.stockQty, prev[idx].qty + clampedQty);
        const copy = [...prev];
        copy[idx] = {
          ...copy[idx],
          qty: updatedQty,
          total: updatedQty * product.price,
          stockStatus: updatedQty < prev[idx].qty + qty ? 'LOW_STOCK' : 'OK',
        };
        return copy;
      }
      return [
        ...prev,
        {
          sku: product.sku,
          name: product.name,
          qty: clampedQty,
          unit: product.unit,
          unitPrice: product.price,
          total: clampedQty * product.price,
          stockStatus: status,
          availableQty: product.stockQty,
        },
      ];
    });

    const msg = `${clampedQty} ${product.unit} ${product.name} manually add ho gaya.`;
    setTtsReply(msg);
    speak(msg);
  };

  const handleRemoveRow = (sku: string) => {
    setCart(prev => prev.filter(i => i.sku !== sku));
  };

  const handleSwapSubstitute = (substituteSku: string) => {
    executeCommand(`Haan ${substituteSku} add kar do`);
  };

  const handleSaveManualBuyer = async (e: React.FormEvent) => {
    e.preventDefault();
    setBuyerFormError('');
    const cleanName = manualBuyerName.trim();
    const cleanPhone = manualBuyerPhone.replace(/\D/g, '').slice(-10);
    const cleanEmail = manualBuyerEmail.trim().toLowerCase();

    if (!cleanName || cleanPhone.length < 10) {
      setBuyerFormError('Please enter buyer name and a 10-digit phone number.');
      return;
    }

    setSavingBuyer(true);
    try {
      const res = await fetch('/api/customers/upsert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          phone: cleanPhone,
          email: cleanEmail || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBuyerFormError(data.error || 'Could not save buyer details.');
        setSavingBuyer(false);
        return;
      }

      setCustomerName(data.name || cleanName);
      setCustomerPhone(data.phone || cleanPhone);
      setCustomerEmail(data.email || cleanEmail || '');
      setPreviousKhata(data.khataBalance || 0);
      setBillStage('ADDING_PRODUCTS');
      setShowManualBuyer(false);

      const confirmMsg = `Buyer ${data.name || cleanName} attached${data.email ? ` (${data.email})` : ''}.`;
      setTtsReply(confirmMsg);
      speak(confirmMsg);
      onRefresh();
    } catch {
      setBuyerFormError('Network error saving buyer details.');
    }
    setSavingBuyer(false);
  };

  const billSubtotal = cart.reduce((sum, item) => sum + item.total, 0);
  const grandTotal = billSubtotal + previousKhata;

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-8">
      <PageHeader
        eyebrow="VOICE-FIRST COLLECTIVE SELLING ENGINE"
        title="FPO Order & Market Desk"
        subtitle="Speak Hinglish or Marathi produce orders hands-free, compare mandi rates, validate FPO lots, and verify Slice UPI payments."
      />

      {dashboard && (
        <KpiStrip
          todaySales={dashboard.todaySales}
          todayExpenses={dashboard.todayExpenses}
          netProfit={dashboard.netProfit}
          pendingKhata={dashboard.pendingKhata}
        />
      )}

      {/* Live Reference Mandi Rates Banner */}
      <div className="rounded-[4px] bg-[#F3F4F4] border-2 border-[#612D53] px-3 sm:px-5 py-2.5 sm:py-3.5 mb-4 sm:mb-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 sm:gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-[#16A34A] shrink-0" />
            <span className="text-[10px] sm:text-[11px] uppercase tracking-[0.08em] text-[#64748B] font-semibold">
              {mandiSource === 'AGMARKNET_LIVE' ? 'LIVE AGMARKNET RATES' : 'REFERENCE MANDI RATES'}
            </span>
          </div>
          <div className="flex sm:hidden items-center gap-2.5">
            <button
              onClick={loadMandiRates}
              disabled={loadingMandi}
              title="Refresh mandi prices"
              className="text-[10px] uppercase tracking-[0.05em] text-[#6B7280] hover:text-[#2C2C2C] inline-flex items-center gap-1 font-medium whitespace-nowrap"
            >
              <RefreshCw size={10} className={loadingMandi ? 'animate-spin' : ''} />
              {mandiRates[0]?.arrivalDate || 'Today'}
            </button>
            {onOpenMandi && (
              <button
                onClick={onOpenMandi}
                className="text-[11px] font-semibold text-[#612D53] hover:underline whitespace-nowrap"
              >
                All Mandis →
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-1.5 sm:gap-x-4 sm:gap-y-1 text-[11px] sm:text-[13px] text-[#2C2C2C]">
          {(mandiRates.length > 0 ? mandiRates.slice(0, 3) : []).map((r, idx) => (
            <div
              key={r.id}
              className="flex items-center justify-between gap-2 py-1 border-b border-[#F3F4F6] last:border-b-0 sm:border-0 sm:py-0 sm:inline-flex"
            >
              {idx > 0 && <span className="hidden sm:inline text-[#D1D5DB] mr-2">|</span>}
              <span className="truncate">
                <strong className="font-semibold">{r.market.replace(' (Gultekdi)', '')}</strong>
                <span className="text-[#6B7280]"> • {r.commodity}</span>
              </span>
              <span className="font-mono font-semibold text-[#166534] whitespace-nowrap shrink-0">
                ₹{r.modalPricePerQuintal.toLocaleString('en-IN')}/q{' '}
                <span className="text-[10px] sm:text-[11px] font-normal text-[#6B7280]">(₹{r.modalPricePerKg}/kg)</span>
              </span>
            </div>
          ))}
        </div>

        <div className="hidden sm:flex items-center gap-3 shrink-0">
          <button
            onClick={loadMandiRates}
            disabled={loadingMandi}
            title="Refresh mandi prices"
            className="text-[11px] uppercase tracking-[0.06em] text-[#6B7280] hover:text-[#2C2C2C] inline-flex items-center gap-1 font-medium whitespace-nowrap"
          >
            <RefreshCw size={11} className={loadingMandi ? 'animate-spin' : ''} />
            {mandiRates[0]?.arrivalDate || 'Updated Today'}
          </button>
          {onOpenMandi && (
            <button
              onClick={onOpenMandi}
              className="text-[12px] font-semibold text-[#612D53] hover:underline whitespace-nowrap"
            >
              Compare All Mandis →
            </button>
          )}
        </div>
      </div>

      {/* Segmented Input Card */}
      <div className="rounded-[4px] bg-[#F3F4F4] border-2 border-[#612D53] p-3 sm:p-6 mb-4 sm:mb-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 sm:gap-3 mb-4 sm:mb-5">
          <div className="flex flex-wrap gap-1.5 sm:gap-2">
            {[
              { id: 'voice' as const, label: 'Voice Mic' },
              { id: 'quick' as const, label: 'Quick Test Scenarios' },
              { id: 'text' as const, label: 'Text Command' },
            ].map(mode => (
              <button
                key={mode.id}
                onClick={() => setInputMode(mode.id)}
                className={`px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-[3px] text-[11px] sm:text-[13px] font-semibold transition-colors ${
                  inputMode === mode.id
                    ? 'bg-[#853953] text-white'
                    : 'bg-[#F3F4F4] text-[#111827] border-2 border-[#612D53] hover:bg-[#F3F4F4]'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Multilingual Voice & Agent Selector */}
            <div className="inline-flex items-center rounded-[3px] border-2 border-[#612D53] bg-[#F3F4F4] p-0.5">
              <span className="inline-flex items-center gap-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <Languages size={12} />
              </span>
              {LANGUAGE_OPTIONS.map(opt => (
                <button
                  key={opt.id}
                  onClick={() => setLanguage(opt.id)}
                  className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-[2px] text-[11px] sm:text-[12px] font-semibold transition-colors ${
                    language === opt.id
                      ? 'bg-[#2C2C2C] text-white'
                      : 'text-[#4B5563] hover:text-[#2C2C2C]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {inputMode === 'voice' && (
              <button
                onClick={() => setHandsFree(h => !h)}
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-[3px] text-[11px] sm:text-[12px] font-semibold border transition-colors ${
                  handsFree
                    ? 'bg-[#DCFCE7] text-[#166534] border-[#BBF7D0]'
                    : 'bg-[#F3F4F4] text-[#4B5563] border-[#612D53]'
                }`}
              >
                <Radio size={13} />
                Hands-Free Auto: {handsFree ? 'ON' : 'OFF'}
              </button>
            )}
          </div>
        </div>

        {/* Voice Mode */}
        {inputMode === 'voice' && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <button
              onClick={() => {
                if (isListening) {
                  stopListening();
                } else {
                  if (billStage === 'IDLE' && !customerName && cart.length === 0) {
                    setBillStage('AWAITING_CUSTOMER_NAME');
                    const greet =
                      language === 'en'
                        ? 'Hello! Please tell me the buyer name.'
                        : language === 'mr'
                          ? 'नमस्कार! कृपया खरेदीदाराचे नाव सांगा.'
                          : 'Namaste! Buyer ka naam bataiye.';
                    setTtsReply(greet);
                    startListening();
                    speak(greet);
                  } else {
                    startListening();
                  }
                }
              }}
              className={`w-full sm:w-auto justify-center inline-flex items-center gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-[3px] text-[12px] sm:text-[13px] font-semibold transition-colors shrink-0 ${
                isListening
                  ? 'bg-[#2C2C2C] text-white'
                  : 'bg-[#853953] hover:bg-[#612D53] text-white'
              }`}
            >
              {isListening ? <MicOff size={14} /> : <Mic size={14} />}
              {isListening ? 'Stop Counter Mic' : 'Start Autonomous Mic'}
            </button>

            <div className="flex-1 min-h-[36px] sm:min-h-[42px] py-1.5 sm:py-2 bg-[#F3F4F4] border-2 border-[#2C2C2C] rounded-[3px] px-3 sm:px-3.5 flex items-center justify-between gap-2 text-[12px] sm:text-[14px]">
              <span className={transcript ? 'text-[#2C2C2C]' : 'text-[#6B7280]'}>
                {transcript ||
                  (isSpeaking
                    ? language === 'en'
                      ? 'Vakya is speaking...'
                      : language === 'mr'
                        ? 'वाक्य बोलत आहे...'
                        : 'Vakya bol raha hai...'
                    : isListening
                      ? language === 'en'
                        ? 'Listening — speak produce order in English, Hindi, or Marathi...'
                        : language === 'mr'
                          ? 'ऐकत आहे — मराठीत ऑर्डर बोला...'
                          : 'Bolna shuru karein — items apne aap add honge...'
                      : language === 'en'
                        ? 'Click "Start Autonomous Mic" once, then speak hands-free'
                        : language === 'mr'
                          ? 'एकदा "Start Autonomous Mic" दाबा आणि हात न लावता बोला'
                          : 'Ek baar "Start Autonomous Mic" dabayein, phir bina click kiye bolte rahein')}
              </span>
              {isListening && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#853953]">
                  <span className="w-2 h-2 rounded-full bg-[#853953] animate-ping" /> LIVE
                </span>
              )}
            </div>

            {!handsFree && (
              <button
                onClick={() => executeCommand(transcript)}
                disabled={!transcript || isProcessing}
                className="bg-[#853953] hover:bg-[#612D53] disabled:opacity-50 text-white font-semibold text-[13px] px-4 py-2.5 rounded-[3px] inline-flex items-center gap-1.5 transition-colors"
              >
                <Play size={14} /> Execute
              </button>
            )}
          </div>
        )}

        {/* Quick Test Mode */}
        {inputMode === 'quick' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SCENARIOS_BY_LANG[language].map((scenario, idx) => (
                <button
                  key={idx}
                  onClick={() => setSelectedScenario(idx)}
                  className={`text-left px-3.5 py-2.5 rounded-[3px] text-[13px] transition-colors ${
                    selectedScenario === idx
                      ? 'bg-[#F3F4F4] text-[#853953] border border-[#FECACA] font-semibold'
                      : 'bg-[#F3F4F4] border-2 border-[#612D53] text-[#374151] hover:bg-[#F3F4F4]'
                  }`}
                >
                  <span className="text-[11px] text-[#64748B] font-semibold">TEST {idx + 1}:</span> {scenario}
                </button>
              ))}
            </div>
            <button
              onClick={() => executeCommand(SCENARIOS_BY_LANG[language][selectedScenario])}
              disabled={isProcessing}
              className="bg-[#853953] hover:bg-[#612D53] disabled:opacity-50 text-white font-semibold text-[13px] px-4 py-2 rounded-[3px] inline-flex items-center gap-1.5 transition-colors"
            >
              <Play size={14} /> Run Scenario
            </button>
          </div>
        )}

        {/* Text Mode */}
        {inputMode === 'text' && (
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={textInput}
              onChange={e => setTextInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  executeCommand(textInput);
                  setTextInput('');
                }
              }}
              placeholder="Type Hinglish command... e.g. 'do kilo atta', 'Ramesh ke naam pe bill', 'UPI QR dikhao'"
              className="flex-1 min-h-[42px] bg-[#F3F4F4] border-2 border-[#2C2C2C] focus:border-[#2C2C2C] focus:outline-none rounded-[3px] px-3.5 py-2 text-[14px]"
            />
            <button
              onClick={() => {
                executeCommand(textInput);
                setTextInput('');
              }}
              disabled={!textInput.trim() || isProcessing}
              className="w-full sm:w-auto justify-center bg-[#853953] hover:bg-[#612D53] disabled:opacity-50 text-white font-semibold text-[13px] px-4 py-2.5 rounded-[3px] inline-flex items-center gap-1.5 transition-colors shrink-0"
            >
              <Send size={14} /> Execute Command
            </button>
          </div>
        )}

        {/* Processing Spinner */}
        {isProcessing && (
          <div className="flex items-center gap-3 mt-4 text-[13px] text-[#6B7280]">
            <div className="w-5 h-5 rounded-full border-2 border-[#612D53] border-t-[#853953] animate-spin" />
            Processing command through Vakya AI...
          </div>
        )}
      </div>

      {/* TTS Reply Banner */}
      {ttsReply && (
        <div className="rounded-[4px] bg-[#F3F4F4] border-2 border-[#612D53] p-3 sm:p-4 mb-4 sm:mb-6 flex items-center justify-between gap-2.5 sm:gap-3">
          <div>
            <p className="text-[10px] sm:text-[11px] uppercase tracking-[0.08em] text-[#853953] font-bold mb-0.5 sm:mb-1">VAKYA SAYS</p>
            <p className="text-[12px] sm:text-[14px] text-[#2C2C2C]">{ttsReply}</p>
          </div>
          <div className="flex items-center gap-2">
            {(billStage === 'AWAITING_CUSTOMER_NAME' || billStage === 'AWAITING_CUSTOMER_PHONE' || billStage === 'AWAITING_CUSTOMER_EMAIL') && (
              <button
                onClick={() => setShowManualBuyer(true)}
                className="bg-[#612D53] hover:bg-[#853953] text-white font-semibold text-[12px] px-3 py-1.5 rounded-[3px] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <UserPlus size={13} /> Type Buyer Details
              </button>
            )}
            <button
              onClick={() => speak(ttsReply)}
              className="bg-[#F3F4F4] border-2 border-[#612D53] hover:bg-[#F3F4F4] text-[#4B5563] p-2 rounded-[3px] transition-colors"
            >
              <Volume2 size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Last Receipt Banner (Cash / Khata) */}
      {lastReceiptBill && (
        <div className="rounded-[4px] bg-[#F0FDF4] border border-[#BBF7D0] px-4 py-3 mb-6 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-[13px] text-[#166534]">
              <strong>{lastReceiptBill.billNumber}</strong> ({lastReceiptBill.status})
              {lastReceiptBill.emailReceiptSent && lastReceiptBill.customerEmail
                ? ` • PDF receipt emailed to ${lastReceiptBill.customerEmail}`
                : lastReceiptBill.emailReceiptError
                  ? ` • Email failed: ${lastReceiptBill.emailReceiptError}`
                  : ''}
            </div>
            <div className="flex items-center gap-2">
              {lastReceiptBill._id && (
                <a
                  href={`/api/bills/${lastReceiptBill._id}/receipt.pdf`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-[#F3F4F4] border border-[#BBF7D0] hover:bg-[#DCFCE7] text-[#166534] font-semibold text-[12px] px-3 py-1.5 rounded-[3px] inline-flex items-center gap-1.5 transition-colors"
                >
                  <FileText size={13} /> Download PDF Receipt
                </a>
              )}
              <button
                onClick={() => setLastReceiptBill(null)}
                className="text-[12px] text-[#6B7280] hover:text-[#2C2C2C] px-2"
              >
                Dismiss
              </button>
            </div>
          </div>

          {lastReceiptBill._id && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#BBF7D0]">
              <input
                type="email"
                value={bannerReceiptEmail}
                onChange={e => setBannerReceiptEmail(e.target.value)}
                placeholder="Enter buyer Gmail to send PDF receipt..."
                className="flex-1 min-w-[200px] h-[34px] bg-white border border-[#BBF7D0] rounded-[3px] px-3 text-[12px] text-[#0A0A0A] focus:outline-none"
              />
              <button
                onClick={async () => {
                  if (!bannerReceiptEmail.trim() || !lastReceiptBill._id) return;
                  setSendingBannerEmail(true);
                  setBannerEmailMsg('');
                  try {
                    const res = await fetch(`/api/bills/${lastReceiptBill._id}/send-receipt`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ email: bannerReceiptEmail.trim() }),
                    });
                    const data = await res.json();
                    if (data.sent) {
                      setBannerEmailMsg(`PDF receipt emailed to ${bannerReceiptEmail.trim()}`);
                    } else {
                      setBannerEmailMsg(data.error || 'Could not send email.');
                    }
                  } catch {
                    setBannerEmailMsg('Failed to send PDF receipt.');
                  }
                  setSendingBannerEmail(false);
                }}
                disabled={sendingBannerEmail || !bannerReceiptEmail.trim()}
                className="bg-[#166534] hover:bg-[#15803D] disabled:opacity-50 text-white font-semibold text-[12px] px-3 h-[34px] rounded-[3px] inline-flex items-center gap-1.5 transition-colors"
              >
                <Send size={12} /> {sendingBannerEmail ? 'Sending...' : 'Email PDF'}
              </button>
              {bannerEmailMsg && <span className="text-[12px] text-[#166534] font-medium">{bannerEmailMsg}</span>}
            </div>
          )}
        </div>
      )}

      {/* Active Cart + Manual Quick-Fix Bar */}
      <div className="rounded-[4px] bg-[#F3F4F4] border-2 border-[#612D53] overflow-hidden">
        <div className="p-3 sm:p-4 border-b border-[#612D53] flex items-center justify-between flex-wrap gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <ShoppingCart size={15} className="text-[#2C2C2C]" />
            <h3 className="text-[13px] sm:text-[15px] font-semibold text-[#2C2C2C]">Active Cart</h3>
            {customerName && (
              <span className="inline-flex items-center gap-1 bg-[#F3F4F4] text-[#853953] border border-[#FECACA] text-[11px] sm:text-[12px] font-semibold px-2 sm:px-2.5 py-0.5 rounded-[3px]">
                <UserCheck size={11} /> {customerName}
                {customerPhone ? ` (${customerPhone})` : ''}
                {customerEmail ? ` • ${customerEmail}` : ''}
              </span>
            )}
            <button
              onClick={() => {
                setManualBuyerName(customerName);
                setManualBuyerPhone(customerPhone);
                setManualBuyerEmail(customerEmail);
                setBuyerFormError('');
                setShowManualBuyer(prev => !prev);
              }}
              className={`text-[11px] sm:text-[12px] font-semibold px-2 sm:px-2.5 py-1 rounded-[3px] inline-flex items-center gap-1 border transition-colors ${
                billStage === 'AWAITING_CUSTOMER_NAME' || billStage === 'AWAITING_CUSTOMER_PHONE' || billStage === 'AWAITING_CUSTOMER_EMAIL'
                  ? 'bg-[#F3F4F4] text-[#853953] border-[#FECACA]'
                  : 'bg-[#F3F4F4] text-[#374151] border-[#2C2C2C] hover:bg-[#F3F4F4]'
              }`}
            >
              <UserPlus size={11} /> {customerName ? 'Edit Buyer' : 'Add Buyer Manually'}
            </button>
          </div>

          {/* Manual Add Fallback */}
          {catalog.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
              <select
                value={manualSku}
                onChange={e => setManualSku(e.target.value)}
                className="flex-1 sm:flex-initial min-w-0 h-[30px] sm:h-[34px] bg-[#F3F4F4] border-2 border-[#2C2C2C] rounded-[3px] px-2 sm:px-2.5 text-[11px] sm:text-[12px] text-[#2C2C2C] focus:border-[#2C2C2C] focus:outline-none"
              >
                {catalog.map(p => (
                  <option key={p.sku} value={p.sku}>
                    {p.name} (₹{p.price}/{p.unit})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="0.25"
                step="0.25"
                value={manualQty}
                onChange={e => setManualQty(e.target.value)}
                className="w-14 sm:w-16 h-[30px] sm:h-[34px] bg-[#F3F4F4] border-2 border-[#2C2C2C] rounded-[3px] px-2 text-[11px] sm:text-[12px] text-[#2C2C2C] focus:border-[#2C2C2C] focus:outline-none"
              />
              <button
                onClick={handleManualAdd}
                className="bg-[#612D53] hover:bg-[#853953] text-white font-semibold text-[11px] sm:text-[12px] px-2.5 sm:px-3 h-[30px] sm:h-[34px] rounded-[3px] inline-flex items-center gap-1 transition-colors"
              >
                <Plus size={12} /> Manual Add
              </button>
            </div>
          )}
        </div>

        {/* Manual Buyer Details Form */}
        {showManualBuyer && (
          <form onSubmit={handleSaveManualBuyer} className="p-4 bg-[#F8FAFC] border-b border-[#612D53] space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-[11px] uppercase tracking-[0.08em] text-[#64748B] font-bold">
                MANUAL BUYER DETAILS (FOR ORDER & PDF GMAIL RECEIPT)
              </p>
              <button
                type="button"
                onClick={() => setShowManualBuyer(false)}
                className="text-[12px] text-[#6B7280] hover:text-[#2C2C2C]"
              >
                Close
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <input
                type="text"
                value={manualBuyerName}
                onChange={e => setManualBuyerName(e.target.value)}
                placeholder="Buyer / FPO Name *"
                className="h-[36px] bg-[#F3F4F4] border-2 border-[#2C2C2C] focus:border-[#2C2C2C] focus:outline-none rounded-[3px] px-3 text-[13px]"
              />
              <input
                type="tel"
                value={manualBuyerPhone}
                onChange={e => setManualBuyerPhone(e.target.value)}
                placeholder="10-digit Phone *"
                className="h-[36px] bg-[#F3F4F4] border-2 border-[#2C2C2C] focus:border-[#2C2C2C] focus:outline-none rounded-[3px] px-3 text-[13px]"
              />
              <input
                type="email"
                value={manualBuyerEmail}
                onChange={e => setManualBuyerEmail(e.target.value)}
                placeholder="Buyer Gmail (for PDF receipt)"
                className="h-[36px] bg-[#F3F4F4] border-2 border-[#2C2C2C] focus:border-[#2C2C2C] focus:outline-none rounded-[3px] px-3 text-[13px]"
              />
              <button
                type="submit"
                disabled={savingBuyer}
                className="bg-[#612D53] hover:bg-[#853953] disabled:opacity-50 text-white font-semibold text-[13px] h-[36px] px-4 rounded-[3px] transition-colors"
              >
                {savingBuyer ? 'Saving...' : 'Save & Attach Buyer'}
              </button>
            </div>
            {buyerFormError && <p className="text-[12px] text-[#853953]">{buyerFormError}</p>}
          </form>
        )}

        {cart.length === 0 ? (
          <div className="p-6 sm:p-10 text-center text-[12px] sm:text-[14px] text-[#6B7280]">
            Cart is empty — speak items like <span className="font-semibold text-[#2C2C2C]">"do kilo atta"</span> or{' '}
            <span className="font-semibold text-[#2C2C2C]">"Ramesh ke naam pe bill"</span>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px]">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#612D53]">
                  <th className="text-[11px] uppercase tracking-[0.05em] text-[#64748B] font-semibold text-left px-4 py-3">ITEM</th>
                  <th className="text-[11px] uppercase tracking-[0.05em] text-[#64748B] font-semibold text-left px-4 py-3">QTY</th>
                  <th className="text-[11px] uppercase tracking-[0.05em] text-[#64748B] font-semibold text-left px-4 py-3">PRICE</th>
                  <th className="text-[11px] uppercase tracking-[0.05em] text-[#64748B] font-semibold text-left px-4 py-3">TOTAL</th>
                  <th className="text-[11px] uppercase tracking-[0.05em] text-[#64748B] font-semibold text-left px-4 py-3">STATUS</th>
                  <th className="text-[11px] uppercase tracking-[0.05em] text-[#64748B] font-semibold text-right px-4 py-3">REMOVE</th>
                </tr>
              </thead>
              <tbody>
                {cart.map((item, idx) => (
                  <tr key={idx} className="border-b border-[#612D53]">
                    <td className="px-4 py-3 text-[14px] text-[#2C2C2C]">{item.name}</td>
                    <td className="px-4 py-3 text-[14px] text-[#2C2C2C]">
                      {item.qty} {item.unit}
                    </td>
                    <td className="px-4 py-3 text-[14px] text-[#2C2C2C]">₹{item.unitPrice}</td>
                    <td className="px-4 py-3 text-[14px] font-semibold text-[#2C2C2C]">₹{item.total}</td>
                    <td className="px-4 py-3">
                      {item.stockStatus === 'OK' && (
                        <span className="bg-[#DCFCE7] text-[#166534] border border-[#BBF7D0] text-[12px] px-2.5 py-1 rounded-[3px]">
                          OK
                        </span>
                      )}
                      {item.stockStatus === 'LOW_STOCK' && (
                        <span className="bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-[12px] px-2.5 py-1 rounded-[3px]">
                          LOW STOCK: {item.availableQty} LEFT
                        </span>
                      )}
                      {item.stockStatus === 'OUT_OF_STOCK' && (
                        <div className="inline-flex items-center gap-2">
                          <span className="bg-[#FEE2E2] text-[#991B1B] border border-[#FECACA] text-[12px] px-2.5 py-1 rounded-[3px]">
                            OUT OF STOCK
                          </span>
                          {item.substituteSku && (
                            <button
                              onClick={() => handleSwapSubstitute(item.substituteSku!)}
                              className="bg-[#612D53] hover:bg-[#853953] text-white text-[12px] px-2.5 py-1 rounded-[3px] inline-flex items-center gap-1 font-medium transition-colors"
                            >
                              <ArrowRightLeft size={12} /> Swap → {item.substituteName}
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => handleRemoveRow(item.sku)}
                        className="text-[#6B7280] hover:text-[#853953] p-1 rounded-[3px] transition-colors"
                        title="Remove item"
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>

            {/* Totals */}
            <div className="p-4 border-t border-[#612D53] space-y-2">
              <div className="flex justify-between text-[14px]">
                <span className="text-[#6B7280]">Subtotal</span>
                <span className="font-semibold text-[#2C2C2C]">₹{billSubtotal}</span>
              </div>
              {previousKhata > 0 && (
                <div className="flex justify-between text-[14px]">
                  <span className="text-[#92400E]">Previous Khata ({customerName})</span>
                  <span className="font-semibold text-[#92400E]">+ ₹{previousKhata}</span>
                </div>
              )}
              <div className="flex justify-between text-[16px] font-bold border-t border-[#612D53] pt-2">
                <span>Grand Total</span>
                <span>₹{grandTotal}</span>
              </div>
            </div>

            {/* Checkout Buttons */}
            <div className="p-3 sm:p-4 border-t border-[#612D53] flex flex-wrap gap-2 sm:gap-3">
              <button
                onClick={() => handleCheckout('UPI')}
                className="bg-[#853953] hover:bg-[#612D53] text-white font-semibold text-[12px] sm:text-[13px] px-3 sm:px-4 py-1.5 sm:py-2 rounded-[3px] transition-colors"
              >
                Generate Slice UPI QR
              </button>
              <button
                onClick={() => handleCheckout('CASH')}
                className="bg-[#2C2C2C] hover:bg-[#2C2C2C] text-white font-semibold text-[12px] sm:text-[13px] px-3 sm:px-4 py-1.5 sm:py-2 rounded-[3px] transition-colors"
              >
                Cash Paid
              </button>
              <button
                onClick={() => handleCheckout('KHATA')}
                className="bg-[#612D53] hover:bg-[#853953] text-white font-semibold text-[12px] sm:text-[13px] px-3 sm:px-4 py-1.5 sm:py-2 rounded-[3px] transition-colors"
              >
                Add to Khata
              </button>
            </div>
          </>
        )}
      </div>

      {/* Payment Modal */}
      <PaymentModal
        bill={currentBill}
        isOpen={showPaymentModal}
        onStatusUpdated={onRefresh}
        onClose={() => {
          setShowPaymentModal(false);
          setCurrentBill(null);
        }}
        onPaymentVerified={() => {
          setShowPaymentModal(false);
          setCurrentBill(null);
          setCart([]);
          setCustomerName('');
          setCustomerPhone('');
          setCustomerEmail('');
          setPreviousKhata(0);
          setBillStage('IDLE');
          setTtsReply('Payment verify ho gaya hai. Naya bill shuru karein.');
          onRefresh();
        }}
      />
    </div>
  );
}
