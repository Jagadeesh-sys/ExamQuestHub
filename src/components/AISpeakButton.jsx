import React, { useEffect, useRef, useState } from 'react';
import { Volume2, Square, Loader2 } from 'lucide-react';
import { requestAudioExplanation } from '../services/aiEducationService.js';

export default function AISpeakButton({ text, language = 'en', className = '' }) {
  const [status, setStatus] = useState('idle'); // idle | loading | playing
  const [errorMsg, setErrorMsg] = useState('');
  const audioRef = useRef(null);
  const urlRef = useRef('');
  const abortRef = useRef(null);

  const cleanupAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = '';
    }
  };

  useEffect(() => {
    return () => {
      if (abortRef.current) abortRef.current.abort();
      cleanupAudio();
    };
  }, []);

  const handleToggleSpeak = async () => {
    if (!text) return;
    if (status === 'playing') {
      cleanupAudio();
      setStatus('idle');
      return;
    }
    if (status === 'loading') {
      if (abortRef.current) abortRef.current.abort();
      setStatus('idle');
      return;
    }

    setErrorMsg('');
    setStatus('loading');
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const data = await requestAudioExplanation({
        text,
        language,
        signal: controller.signal,
      });
      const binary = atob(data.audioBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
      cleanupAudio();
      const objectUrl = URL.createObjectURL(blob);
      urlRef.current = objectUrl;
      const audio = new Audio(objectUrl);
      audioRef.current = audio;
      audio.onended = () => {
        cleanupAudio();
        setStatus('idle');
      };
      audio.onerror = () => {
        cleanupAudio();
        setStatus('idle');
        setErrorMsg('Audio playback failed.');
      };
      await audio.play();
      setStatus('playing');
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setErrorMsg(err?.message || 'Unable to generate audio.');
      }
      setStatus('idle');
    }
  };

  return (
    <div className={`inline-flex items-center gap-1.5 ${className}`}>
      <button
        type="button"
        onClick={handleToggleSpeak}
        title={status === 'playing' ? 'Stop audio' : 'Listen to explanation (Free AI Voice)'}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          status === 'playing'
            ? 'bg-[#12345A] text-white border-[#12345A]'
            : 'bg-white hover:bg-[#EAF3FF] text-slate-700 hover:text-[#12345A] border-slate-200'
        }`}
      >
        {status === 'loading' ? (
          <Loader2 className="w-3 h-3 animate-spin text-[#2468B4]" />
        ) : status === 'playing' ? (
          <Square className="w-3 h-3 fill-current" />
        ) : (
          <Volume2 className="w-3 h-3 text-[#2468B4]" />
        )}
        <span>{status === 'loading' ? 'Loading Audio…' : status === 'playing' ? 'Stop Audio' : 'Listen'}</span>
      </button>
      {errorMsg && <span className="text-[10.5px] text-rose-600">{errorMsg}</span>}
    </div>
  );
}
