import React, { useMemo, useRef, useState } from 'react';
import { Mic, MicOff, Sparkles, Undo2, X } from 'lucide-react';
import type { AppLanguage } from '../store/VidyaSetuContext.tsx';
import { smartAiRouter, type ExecutionTier, type RoutedIntent } from '../services/smartAiRouter.ts';

interface SmartCommandBarProps {
  lang: AppLanguage;
  isOffline: boolean;
  onExecuteIntent: (intent: RoutedIntent) => void;
  onUndo: () => void;
}

const barCopy: Record<
  AppLanguage,
  {
    placeholder: string;
    run: string;
    listening: string;
    undo: string;
    localBadge: string;
    cloudBadge: string;
    cacheBadge: string;
  }
> = {
  en: {
    placeholder: 'Ask or command: "Class 2 Kannada stories under 100 KB", "quiz me on water"...',
    run: 'Go',
    listening: 'Listening...',
    undo: 'Undo / Clear',
    localBadge: 'Smart Local Mode',
    cloudBadge: 'Gemini AI',
    cacheBadge: 'Cached',
  },
  kn: {
    placeholder: 'ಕೇಳಿ ಅಥವಾ ಆದೇಶಿಸಿ: "ತರಗತಿ 2 ಕನ್ನಡ ಕಥೆಗಳು", "ನೀರಿನ ಕ್ವಿಜ್"...',
    run: 'ಹೋಗಿ',
    listening: 'ಕೇಳಲಾಗುತ್ತಿದೆ...',
    undo: 'ರದ್ದುಮಾಡಿ',
    localBadge: 'ಸ್ಮಾರ್ಟ್ ಲೋಕಲ್ ಮೋಡ್',
    cloudBadge: 'Gemini AI',
    cacheBadge: 'ಸಂಗ್ರಹಿತ',
  },
  hi: {
    placeholder: 'पूछें या बोलें: "कक्षा 2 हिन्दी कहानियाँ", "पानी पर क्विज़"...',
    run: 'खोजें',
    listening: 'सुन रहे हैं...',
    undo: 'पूर्ववत करें',
    localBadge: 'स्मार्ट लोकल मोड',
    cloudBadge: 'Gemini AI',
    cacheBadge: 'कैश से',
  },
};

interface SpeechRecLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export default function SmartCommandBar({
  lang,
  isOffline,
  onExecuteIntent,
  onUndo,
}: SmartCommandBarProps) {
  const t = barCopy[lang];
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [banner, setBanner] = useState<{ reply: string; tier: ExecutionTier } | null>(null);
  const recRef = useRef<SpeechRecLike | null>(null);

  const speechCtor = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const w = window as unknown as Record<string, unknown>;
    return (w.SpeechRecognition || w.webkitSpeechRecognition || null) as (new () => SpeechRecLike) | null;
  }, []);

  async function submitCommand(textOverride?: string) {
    const query = (textOverride ?? input).trim();
    if (!query || busy) return;
    setBusy(true);
    try {
      const res = await smartAiRouter.routeIntent({ query, lang, isOffline });
      onExecuteIntent(res.data);
      setBanner({ reply: res.data.friendlyReply, tier: res.tier });
    } finally {
      setBusy(false);
    }
  }

  function toggleVoice() {
    if (!speechCtor) return;
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    try {
      const rec = new speechCtor();
      rec.lang = lang === 'kn' ? 'kn-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          setInput(transcript);
          void submitCommand(transcript);
        }
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      recRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  }

  return (
    <div className="smart-command-wrap">
      <form
        className="smart-command-bar"
        onSubmit={(e) => {
          e.preventDefault();
          void submitCommand();
        }}
      >
        <Sparkles size={18} className="smart-cmd-icon" />
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={listening ? t.listening : t.placeholder}
          aria-label={t.placeholder}
        />
        {speechCtor && (
          <button
            type="button"
            className={`icon-btn smart-mic-btn ${listening ? 'listening' : ''}`}
            onClick={toggleVoice}
            aria-label="Voice command"
            title="Voice command"
          >
            {listening ? <MicOff size={17} /> : <Mic size={17} />}
          </button>
        )}
        <button type="submit" className="primary-btn smart-go-btn" disabled={busy || !input.trim()}>
          {busy ? '...' : t.run}
        </button>
      </form>

      {banner && (
        <div className="ai-callout-card smart-banner">
          <div className="ai-status-row">
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="source-badge">
                ✨{' '}
                {banner.tier === 'cloud_gemini'
                  ? t.cloudBadge
                  : banner.tier === 'cache'
                    ? t.cacheBadge
                    : t.localBadge}
              </span>
              <span>{banner.reply}</span>
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => {
                  onUndo();
                  setBanner(null);
                  setInput('');
                }}
              >
                <Undo2 size={14} /> {t.undo}
              </button>
              <button type="button" className="icon-clear-btn" onClick={() => setBanner(null)} aria-label="Dismiss">
                <X size={15} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
