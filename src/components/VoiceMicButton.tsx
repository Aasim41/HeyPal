'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import toast from 'react-hot-toast';

interface VoiceMicButtonProps {
  onFinalText: (text: string) => void;
  onInterimText?: (text: string) => void;
  accentColor?: string;
  compact?: boolean;
  label?: string;
  className?: string;
}

type SpeechRecognitionCtor = new () => {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: any) => void) | null;
  onerror: ((ev: any) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function getSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;
}

/**
 * Built-in on-device speech-to-text button (Android WebView & modern browsers).
 * Zero API keys, zero external servers, clean solid indicator when listening.
 */
export function VoiceMicButton({
  onFinalText,
  onInterimText,
  accentColor = '#7A543B',
  compact = true,
  label = 'Speak',
  className = '',
}: VoiceMicButtonProps) {
  const [listening, setListening] = useState(false);
  const recRef = useRef<InstanceType<SpeechRecognitionCtor> | null>(null);

  useEffect(() => {
    return () => {
      try {
        recRef.current?.stop();
      } catch {}
    };
  }, []);

  const toggle = () => {
    if (listening) {
      try {
        recRef.current?.stop();
      } catch {}
      setListening(false);
      return;
    }

    const Ctor = getSpeechCtor();
    if (!Ctor) {
      toast('Voice typing is not supported in this browser. Try Chrome or your Android keyboard mic.');
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en-US';
      rec.continuous = false;
      rec.interimResults = true;

      rec.onresult = (ev: any) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const phrase = ev.results[i][0]?.transcript || '';
          if (ev.results[i].isFinal) finalChunk += phrase;
          else interimChunk += phrase;
        }
        if (interimChunk && onInterimText) onInterimText(interimChunk.trim());
        if (finalChunk.trim()) {
          onFinalText(finalChunk.trim());
          if (onInterimText) onInterimText('');
        }
      };

      rec.onerror = (ev: any) => {
        setListening(false);
        if (ev?.error === 'not-allowed' || ev?.error === 'service-not-allowed') {
          toast.error('Allow microphone access to use voice typing.');
        } else if (ev?.error !== 'aborted' && ev?.error !== 'no-speech') {
          toast('Could not hear clearly. Try speaking closer to the mic.');
        }
      };

      rec.onend = () => {
        setListening(false);
        if (onInterimText) onInterimText('');
      };

      recRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
      toast('Could not start voice typing on this device.');
    }
  };

  if (!compact) {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-label={listening ? 'Stop voice typing' : label}
        className={`px-3 py-1.5 rounded-full text-[11px] font-bold border flex items-center gap-1.5 active:scale-95 transition-colors ${className}`}
        style={{
          backgroundColor: listening ? '#B24C5C' : '#FFFFFF',
          borderColor: listening ? '#B24C5C' : '#D8CEE6',
          color: listening ? '#FFFFFF' : accentColor,
        }}
      >
        {listening ? <Square className="w-3 h-3 fill-current" /> : <Mic className="w-3.5 h-3.5" />}
        <span>{listening ? 'Listening...' : label}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={listening ? 'Stop listening' : 'Speak your message'}
      title={listening ? 'Stop listening' : 'Voice typing'}
      className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 active:scale-95 transition-colors ${className}`}
      style={{
        backgroundColor: listening ? '#B24C5C' : '#FFFFFF',
        borderColor: listening ? '#B24C5C' : '#DFCEBC',
        color: listening ? '#FFFFFF' : accentColor,
      }}
    >
      {listening ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-4 h-4" />}
    </button>
  );
}
