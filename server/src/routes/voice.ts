import { Router, Request, Response } from 'express';
import multer from 'multer';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const LANG_CODE_MAP: Record<string, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  mr: 'mr-IN',
};

function getSarvamKey(): string | null {
  const key = process.env.SARVAM_API_KEY?.trim();
  return key ? key : null;
}

// GET /api/voice/status
router.get('/status', (_req: Request, res: Response) => {
  res.json({ sarvamEnabled: Boolean(getSarvamKey()) });
});

// POST /api/voice/stt
router.post('/stt', upload.single('audio'), async (req: Request, res: Response) => {
  const apiKey = getSarvamKey();
  if (!apiKey) {
    return res.status(503).json({ error: 'SARVAM_API_KEY is not configured' });
  }
  if (!req.file) {
    return res.status(400).json({ error: 'Audio file is required' });
  }

  const lang = String(req.body?.language || 'hi');
  const languageCode = LANG_CODE_MAP[lang] || 'hi-IN';
  const mimeType = req.file.mimetype || 'audio/webm';
  const ext = mimeType.includes('wav') ? 'wav' : mimeType.includes('mp4') ? 'm4a' : 'webm';

  const callSarvamStt = async (model: string, includeMode: boolean) => {
    const form = new FormData();
    const blob = new Blob([new Uint8Array(req.file!.buffer)], { type: mimeType });
    form.append('file', blob, `recording.${ext}`);
    form.append('model', model);
    form.append('language_code', languageCode);
    if (includeMode) {
      form.append('mode', 'codemix');
    }

    return fetch('https://api.sarvam.ai/speech-to-text', {
      method: 'POST',
      headers: { 'api-subscription-key': apiKey },
      body: form,
    });
  };

  try {
    let sarvamRes = await callSarvamStt('saaras:v3', true);
    if (sarvamRes.status === 400) {
      sarvamRes = await callSarvamStt('saaras:v3', false);
    }

    const data: any = await sarvamRes.json();
    if (!sarvamRes.ok) {
      return res.status(sarvamRes.status).json({
        error: data?.error?.message || data?.detail || 'Sarvam STT failed',
      });
    }

    return res.json({
      transcript: String(data?.transcript || '').trim(),
      language_code: data?.language_code || languageCode,
    });
  } catch (err: any) {
    console.error('Sarvam STT error:', err);
    return res.status(500).json({ error: err.message || 'Sarvam STT request failed' });
  }
});

// POST /api/voice/tts
router.post('/tts', async (req: Request, res: Response) => {
  const apiKey = getSarvamKey();
  if (!apiKey) {
    return res.status(503).json({ error: 'SARVAM_API_KEY is not configured' });
  }

  const text = String(req.body?.text || '').trim();
  if (!text) {
    return res.status(400).json({ error: 'Text is required' });
  }

  const lang = String(req.body?.language || 'hi');
  const languageCode = LANG_CODE_MAP[lang] || 'hi-IN';

  try {
    const sarvamRes = await fetch('https://api.sarvam.ai/text-to-speech', {
      method: 'POST',
      headers: {
        'api-subscription-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text: text.slice(0, 2400),
        language_code: languageCode,
        model: 'bulbul:v3',
      }),
    });

    const data: any = await sarvamRes.json();
    if (!sarvamRes.ok || !Array.isArray(data?.audios) || !data.audios[0]) {
      return res.status(sarvamRes.status || 500).json({
        error: data?.error?.message || data?.detail || 'Sarvam TTS failed',
      });
    }

    return res.json({
      audioBase64: data.audios[0],
      format: 'wav',
    });
  } catch (err: any) {
    console.error('Sarvam TTS error:', err);
    return res.status(500).json({ error: err.message || 'Sarvam TTS request failed' });
  }
});

export default router;
