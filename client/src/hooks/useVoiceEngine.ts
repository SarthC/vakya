import { useState, useCallback, useRef, useEffect } from 'react';
import type { AgentLanguage } from '../types/vakya';

interface UseVoiceEngineOptions {
  handsFree?: boolean;
  language?: AgentLanguage;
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

const LOCALE_MAP: Record<AgentLanguage, { stt: string; tts: string }> = {
  en: { stt: 'en-IN', tts: 'en-IN' },
  hi: { stt: 'hi-IN', tts: 'hi-IN' },
  mr: { stt: 'mr-IN', tts: 'mr-IN' },
};

/**
 * Formats text so en-IN / hi-IN / mr-IN TTS pronounces weights, volumes, and currency naturally
 * instead of spelling digits like "one zero zero g".
 */
export function formatTextForSpeech(text: string, language: AgentLanguage = 'hi'): string {
  const currencyWord = language === 'en' ? 'rupees' : language === 'mr' ? 'रुपये' : 'rupaye';
  const kgWord = language === 'en' ? 'kilogram' : language === 'mr' ? 'किलो' : 'kilo';
  const gramWord = language === 'mr' ? 'ग्रॅम' : 'gram';
  const litreWord = language === 'mr' ? 'लिटर' : 'litre';

  return text
    .replace(/₹\s*(\d+(?:\.\d+)?)/g, `$1 ${currencyWord}`)
    .replace(/(\d+(?:\.\d+)?)\s*(?:gm|g)\b/gi, `$1 ${gramWord}`)
    .replace(/(\d+(?:\.\d+)?)\s*kg\b/gi, `$1 ${kgWord}`)
    .replace(/(\d+(?:\.\d+)?)\s*ml\b/gi, '$1 ml')
    .replace(/(\d+(?:\.\d+)?)\s*l\b/gi, `$1 ${litreWord}`)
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
  const { handsFree = true, language = 'hi', onFinalTranscript } = options;
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');

  const recognitionRef = useRef<any>(null);
  const wantListeningRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const handsFreeRef = useRef(handsFree);
  const languageRef = useRef<AgentLanguage>(language);
  const onFinalRef = useRef(onFinalTranscript);

  useEffect(() => {
    handsFreeRef.current = handsFree;
  }, [handsFree]);

  useEffect(() => {
    languageRef.current = language;
    if (recognitionRef.current) {
      recognitionRef.current.lang = LOCALE_MAP[language].stt;
    }
  }, [language]);

  useEffect(() => {
    onFinalRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  const safeStartRecognition = useCallback(() => {
    if (!recognitionRef.current || isSpeakingRef.current) return;
    try {
      recognitionRef.current.lang = LOCALE_MAP[languageRef.current].stt;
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

      const activeLang = languageRef.current;
      const spokenText = formatTextForSpeech(text, activeLang);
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
      utterance.lang = LOCALE_MAP[activeLang].tts;
      utterance.rate = 1.02;
      utterance.pitch = 1;

      const voices = window.speechSynthesis.getVoices();
      const matchedVoice =
        activeLang === 'en'
          ? voices.find(v => v.lang === 'en-IN') || voices.find(v => v.lang.startsWith('en'))
          : activeLang === 'mr'
            ? voices.find(v => v.lang.startsWith('mr')) || voices.find(v => v.lang.startsWith('hi'))
            : voices.find(v => v.lang.startsWith('hi'));
      if (matchedVoice) utterance.voice = matchedVoice;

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
