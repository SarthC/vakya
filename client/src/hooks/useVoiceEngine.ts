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

  const sarvamEnabledRef = useRef<boolean | null>(null);
  const sarvamCheckPromiseRef = useRef<Promise<boolean> | null>(null);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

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

  // Check if Sarvam AI is configured on the backend
  const ensureSarvamStatus = useCallback((): Promise<boolean> => {
    if (sarvamEnabledRef.current !== null) {
      return Promise.resolve(sarvamEnabledRef.current);
    }
    if (!sarvamCheckPromiseRef.current) {
      sarvamCheckPromiseRef.current = fetch('/api/voice/status')
        .then(r => r.json())
        .then(data => {
          const enabled = Boolean(data?.sarvamEnabled);
          sarvamEnabledRef.current = enabled;
          return enabled;
        })
        .catch(() => {
          sarvamEnabledRef.current = false;
          return false;
        });
    }
    return sarvamCheckPromiseRef.current;
  }, []);

  useEffect(() => {
    ensureSarvamStatus();
  }, [ensureSarvamStatus]);

  const cleanupMedia = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearInterval(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(t => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const safeStartBrowserRecognition = useCallback(() => {
    if (!recognitionRef.current || isSpeakingRef.current) return;
    try {
      recognitionRef.current.lang = LOCALE_MAP[languageRef.current].stt;
      recognitionRef.current.start();
      setIsListening(true);
    } catch {
      // Recognition may already be started
    }
  }, []);

  const startSarvamRecording = useCallback(async () => {
    if (isSpeakingRef.current || !wantListeningRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      safeStartBrowserRecognition();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!wantListeningRef.current || isSpeakingRef.current) {
        stream.getTracks().forEach(t => t.stop());
        return;
      }

      mediaStreamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = e => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      // Silence detection using Web Audio API so hands-free mode auto-submits after user stops speaking
      let heardSpeech = false;
      let silenceMs = 0;
      const startedAt = Date.now();
      let audioCtx: AudioContext | null = null;

      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          audioCtx = new AudioCtx();
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 512;
          source.connect(analyser);
          const dataArray = new Uint8Array(analyser.frequencyBinCount);

          silenceTimerRef.current = window.setInterval(() => {
            if (!mediaRecorderRef.current || mediaRecorderRef.current.state !== 'recording') return;
            analyser.getByteTimeDomainData(dataArray);
            let maxDev = 0;
            for (let i = 0; i < dataArray.length; i++) {
              const dev = Math.abs(dataArray[i] - 128);
              if (dev > maxDev) maxDev = dev;
            }
            if (maxDev > 8) {
              heardSpeech = true;
              silenceMs = 0;
            } else if (heardSpeech) {
              silenceMs += 150;
            }
            const elapsed = Date.now() - startedAt;
            if ((heardSpeech && silenceMs >= 1300) || elapsed >= 10000) {
              if (mediaRecorderRef.current?.state === 'recording') {
                mediaRecorderRef.current.stop();
              }
            }
          }, 150);
        }
      } catch {}

      recorder.onstop = async () => {
        if (silenceTimerRef.current !== null) {
          window.clearInterval(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }
        if (audioCtx) {
          try {
            await audioCtx.close();
          } catch {}
        }
        stream.getTracks().forEach(t => t.stop());
        if (mediaStreamRef.current === stream) {
          mediaStreamRef.current = null;
        }
        setIsListening(false);

        const blob = new Blob(chunks, { type: mimeType || 'audio/webm' });
        if (blob.size > 1500 && heardSpeech) {
          try {
            const form = new FormData();
            form.append('audio', blob, 'voice.webm');
            form.append('language', languageRef.current);
            const res = await fetch('/api/voice/stt', { method: 'POST', body: form });
            if (res.ok) {
              const data = await res.json();
              const cleaned = String(data?.transcript || '').trim();
              if (cleaned) {
                setTranscript(cleaned);
                if (handsFreeRef.current && onFinalRef.current) {
                  onFinalRef.current(cleaned);
                }
              }
            }
          } catch {}
        }

        // Continue hands-free listening if still active and not speaking
        if (handsFreeRef.current && wantListeningRef.current && !isSpeakingRef.current) {
          window.setTimeout(() => {
            if (wantListeningRef.current && !isSpeakingRef.current) {
              startSarvamRecording();
            }
          }, 300);
        }
      };

      recorder.start(250);
      setIsListening(true);
    } catch {
      setIsListening(false);
      safeStartBrowserRecognition();
    }
  }, [safeStartBrowserRecognition]);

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
      if (!sarvamEnabledRef.current && handsFreeRef.current && wantListeningRef.current && !isSpeakingRef.current) {
        setTimeout(() => {
          if (wantListeningRef.current && !isSpeakingRef.current) {
            safeStartBrowserRecognition();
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
      cleanupMedia();
      try {
        recognition.abort();
      } catch {}
    };
  }, [safeStartBrowserRecognition, cleanupMedia]);

  const startListening = useCallback(() => {
    wantListeningRef.current = true;
    setTranscript('');
    ensureSarvamStatus().then(enabled => {
      if (!wantListeningRef.current || isSpeakingRef.current) return;
      if (enabled) {
        startSarvamRecording();
      } else {
        safeStartBrowserRecognition();
      }
    });
  }, [ensureSarvamStatus, startSarvamRecording, safeStartBrowserRecognition]);

  const stopListening = useCallback(() => {
    wantListeningRef.current = false;
    cleanupMedia();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
    }
    setIsListening(false);
  }, [cleanupMedia]);

  const speakWithBrowser = useCallback(
    (spokenText: string, activeLang: AgentLanguage, resumeMic: () => void) => {
      if (!('speechSynthesis' in window)) {
        resumeMic();
        return;
      }
      window.speechSynthesis.cancel();
      const hasDevanagari = /[\u0900-\u097F]/.test(spokenText);
      const utterance = new SpeechSynthesisUtterance(spokenText);
      // Browser hi-IN voices spell out Romanized Hinglish letter-by-letter; use en-IN for ASCII text
      utterance.lang = hasDevanagari ? LOCALE_MAP[activeLang].tts : 'en-IN';
      utterance.rate = 1.02;
      utterance.pitch = 1;

      const voices = window.speechSynthesis.getVoices();
      const matchedVoice = !hasDevanagari
        ? voices.find(v => v.lang === 'en-IN') || voices.find(v => v.lang.startsWith('en'))
        : activeLang === 'mr'
          ? voices.find(v => v.lang.startsWith('mr')) || voices.find(v => v.lang.startsWith('hi'))
          : voices.find(v => v.lang.startsWith('hi'));
      if (matchedVoice) utterance.voice = matchedVoice;

      utterance.onend = resumeMic;
      utterance.onerror = resumeMic;
      window.speechSynthesis.speak(utterance);
    },
    []
  );

  const speak = useCallback(
    (text: string) => {
      const activeLang = languageRef.current;
      const spokenText = formatTextForSpeech(text, activeLang);

      // Stop any ongoing audio/mic so Vakya doesn't hear itself
      isSpeakingRef.current = true;
      setIsSpeaking(true);
      cleanupMedia();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
        audioPlayerRef.current = null;
      }

      const resumeMic = () => {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        if (handsFreeRef.current && wantListeningRef.current) {
          setTimeout(() => {
            if (wantListeningRef.current && !isSpeakingRef.current) {
              if (sarvamEnabledRef.current) {
                startSarvamRecording();
              } else {
                safeStartBrowserRecognition();
              }
            }
          }, 300);
        }
      };

      ensureSarvamStatus().then(enabled => {
        if (!enabled) {
          speakWithBrowser(spokenText, activeLang, resumeMic);
          return;
        }
        fetch('/api/voice/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: spokenText, language: activeLang }),
        })
          .then(res => (res.ok ? res.json() : Promise.reject(new Error('Sarvam TTS failed'))))
          .then(data => {
            if (!data?.audioBase64) throw new Error('No audio returned');
            const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
            audioPlayerRef.current = audio;
            audio.onended = resumeMic;
            audio.onerror = () => speakWithBrowser(spokenText, activeLang, resumeMic);
            audio.play().catch(() => speakWithBrowser(spokenText, activeLang, resumeMic));
          })
          .catch(() => {
            speakWithBrowser(spokenText, activeLang, resumeMic);
          });
      });
    },
    [cleanupMedia, ensureSarvamStatus, safeStartBrowserRecognition, speakWithBrowser, startSarvamRecording]
  );

  return { isListening, isSpeaking, transcript, startListening, stopListening, speak };
}
