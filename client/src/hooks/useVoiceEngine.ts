import { useState, useCallback, useRef, useEffect } from 'react';

interface UseVoiceEngineOptions {
  handsFree?: boolean;
  onFinalTranscript?: (text: string) => void;
}

interface UseVoiceEngineReturn {
  isListening: boolean;
  isSpeaking: boolean;
  transcript: string;
  startListening: () => void;
  stopListening: () => void;
  speak: (text: string) => void;
}

/**
 * Formats text so hi-IN / en-IN TTS pronounces weights, volumes, and currency naturally
 * instead of spelling digits like "one zero zero g".
 */
export function formatTextForSpeech(text: string): string {
  return text
    .replace(/₹\s*(\d+(?:\.\d+)?)/g, '$1 rupaye')
    .replace(/(\d+(?:\.\d+)?)\s*(?:gm|g)\b/gi, '$1 gram')
    .replace(/(\d+(?:\.\d+)?)\s*kg\b/gi, '$1 kilo')
    .replace(/(\d+(?:\.\d+)?)\s*ml\b/gi, '$1 ml')
    .replace(/(\d+(?:\.\d+)?)\s*l\b/gi, '$1 litre')
    .replace(/\bbatayein\b/gi, 'bataiye')
    .replace(/\bkrdo\b/gi, 'kar do')
    .replace(/\bkrre\b/gi, 'karein')
    .replace(/\bhogya\b/gi, 'ho gaya')
    .replace(/\bprr\b/gi, 'par')
    .replace(/[×*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function useVoiceEngine(options: UseVoiceEngineOptions = {}): UseVoiceEngineReturn {
  const { handsFree = true, onFinalTranscript } = options;
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');

  const recognitionRef = useRef<any>(null);
  const wantListeningRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const handsFreeRef = useRef(handsFree);
  const onFinalRef = useRef(onFinalTranscript);

  useEffect(() => {
    handsFreeRef.current = handsFree;
  }, [handsFree]);

  useEffect(() => {
    onFinalRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  const safeStartRecognition = useCallback(() => {
    if (!recognitionRef.current || isSpeakingRef.current) return;
    try {
      recognitionRef.current.start();
      setIsListening(true);
    } catch {
      // Recognition may already be started
    }
  }, []);

  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.onresult = (event: any) => {
      let interim = '';
      let finalText = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) {
          finalText += res[0].transcript;
        } else {
          interim += res[0].transcript;
        }
      }

      if (finalText.trim()) {
        const cleaned = finalText.trim();
        setTranscript(cleaned);
        if (handsFreeRef.current && onFinalRef.current) {
          onFinalRef.current(cleaned);
        }
      } else if (interim) {
        setTranscript(interim);
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      // In hands-free mode, keep listening unless paused for TTS or user stopped
      if (handsFreeRef.current && wantListeningRef.current && !isSpeakingRef.current) {
        setTimeout(() => {
          if (wantListeningRef.current && !isSpeakingRef.current) {
            safeStartRecognition();
          }
        }, 250);
      }
    };

    recognition.onerror = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;

    return () => {
      wantListeningRef.current = false;
      try {
        recognition.abort();
      } catch {}
    };
  }, [safeStartRecognition]);

  const startListening = useCallback(() => {
    wantListeningRef.current = true;
    setTranscript('');
    safeStartRecognition();
  }, [safeStartRecognition]);

  const stopListening = useCallback(() => {
    wantListeningRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
    }
    setIsListening(false);
  }, []);

  const speak = useCallback(
    (text: string) => {
      if (!('speechSynthesis' in window)) return;

      const spokenText = formatTextForSpeech(text);
      window.speechSynthesis.cancel();

      // Pause mic while Vakya speaks so it doesn't hear itself
      isSpeakingRef.current = true;
      setIsSpeaking(true);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }

      const utterance = new SpeechSynthesisUtterance(spokenText);
      utterance.lang = 'hi-IN';
      utterance.rate = 1.02;
      utterance.pitch = 1;

      const voices = window.speechSynthesis.getVoices();
      const hindiVoice = voices.find(v => v.lang.startsWith('hi'));
      if (hindiVoice) utterance.voice = hindiVoice;

      const resumeMic = () => {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        if (handsFreeRef.current && wantListeningRef.current) {
          setTimeout(() => {
            if (wantListeningRef.current && !isSpeakingRef.current) {
              safeStartRecognition();
            }
          }, 300);
        }
      };

      utterance.onend = resumeMic;
      utterance.onerror = resumeMic;

      window.speechSynthesis.speak(utterance);
    },
    [safeStartRecognition]
  );

  return { isListening, isSpeaking, transcript, startListening, stopListening, speak };
}
