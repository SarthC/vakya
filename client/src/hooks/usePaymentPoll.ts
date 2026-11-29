import { useState, useEffect, useRef } from 'react';

interface UsePaymentPollReturn {
  status: string;
  utrNumber: string | null;
  isPolling: boolean;
}

export function usePaymentPoll(billId: string | null): UsePaymentPollReturn {
  const [status, setStatus] = useState('PENDING_PAYMENT');
  const [utrNumber, setUtrNumber] = useState<string | null>(null);
  const [isPolling, setIsPolling] = useState(false);
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    if (!billId) return;

    setIsPolling(true);
    setStatus('PENDING_PAYMENT');
    setUtrNumber(null);

    const poll = async () => {
      try {
        const res = await fetch(`/api/bills/${billId}/status`);
        if (res.ok) {
          const data = await res.json();
          setStatus(data.status);
          if (data.utrNumber) setUtrNumber(data.utrNumber);
          if (data.status === 'PAID') {
            setIsPolling(false);
            if (intervalRef.current) {
              clearInterval(intervalRef.current);
              intervalRef.current = null;
            }
          }
        }
      } catch {}
    };

    poll();
    intervalRef.current = window.setInterval(poll, 3000);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      setIsPolling(false);
    };
  }, [billId]);

  return { status, utrNumber, isPolling };
}
